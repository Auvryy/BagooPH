#!/usr/bin/env python3
"""
Procedurally sculpts, shades, UV-maps, and exports the 4 stylized architectural
3D assets for the BagooPH Seller Landing Page using Blender 5.3.1.

Exports into public/models/seller-landing/:
  - bagoo-truck.glb
  - bagoo-courier.glb
  - bagoo-parcel.glb
  - neighborhood-world.glb
  - scene_manifest.json (exact attachment points and heights in glTF Y-up space)
"""

import json
import math
import os
import bpy
import bmesh
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
TEX_DIR = os.path.join(SCRIPT_DIR, "textures")
OUT_DIR = os.path.join(REPO_ROOT, "public", "models", "seller-landing")
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Color & Material Helpers (Blender 5.3.1 safe)
# ---------------------------------------------------------------------------

def hex_to_linear(hex_str: str, alpha: float = 1.0):
    h = hex_str.lstrip("#")
    vals = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        vals.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (vals[0], vals[1], vals[2], alpha)


def set_bsdf_input(bsdf, name: str, value):
    if name in bsdf.inputs:
        bsdf.inputs[name].default_value = value


def make_pbr_mat(
    name: str,
    color_hex: str,
    roughness: float = 0.45,
    metallic: float = 0.0,
    coat: float = 0.0,
    coat_roughness: float = 0.08,
    subsurface: float = 0.0,
    emission_hex: str | None = None,
    emission_strength: float = 0.0,
    specular: float = 0.5,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, "Base Color", hex_to_linear(color_hex))
    set_bsdf_input(bsdf, "Roughness", roughness)
    set_bsdf_input(bsdf, "Metallic", metallic)
    set_bsdf_input(bsdf, "Specular IOR Level", specular)
    set_bsdf_input(bsdf, "Coat Weight", coat)
    set_bsdf_input(bsdf, "Coat Roughness", coat_roughness)
    if subsurface > 0.0:
        set_bsdf_input(bsdf, "Subsurface Weight", subsurface)
        set_bsdf_input(bsdf, "Subsurface Scale", 0.025)
    if emission_hex and emission_strength > 0.0:
        set_bsdf_input(bsdf, "Emission Color", hex_to_linear(emission_hex))
        set_bsdf_input(bsdf, "Emission Strength", emission_strength)
    return mat


def make_tex_mat(
    name: str,
    filename: str,
    roughness: float = 0.55,
    metallic: float = 0.0,
    coat: float = 0.0,
    extension: str = "CLIP",
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    img_path = os.path.join(TEX_DIR, filename)
    img = bpy.data.images.load(img_path, check_existing=True)
    img.pack()
    tex_node.image = img
    tex_node.extension = extension
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    set_bsdf_input(bsdf, "Roughness", roughness)
    set_bsdf_input(bsdf, "Metallic", metallic)
    set_bsdf_input(bsdf, "Coat Weight", coat)
    return mat


# ---------------------------------------------------------------------------
# Scene & Mesh Utilities (zero subsurf-pinch capsule sculpting!)
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def smooth_obj(obj):
    if obj.type != "MESH" or not obj.data.polygons:
        return
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    obj.data.update()


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_bevel(obj, width: float = 0.04, segments: int = 2, angle_limit_deg: float = 30.0):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle_limit_deg)
    mod.harden_normals = False
    return mod


def make_box(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float] = (0, 0, 0),
    rot: tuple[float, float, float] = (0, 0, 0),
    mat=None,
    bevel: float = 0.0,
    bevel_segs: int = 2,
    parent=None,
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if bevel > 0.0:
        add_bevel(obj, width=bevel, segments=bevel_segs)
    smooth_obj(obj)
    if mat:
        assign_mat(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def make_cylinder(
    name: str,
    radius: float,
    depth: float,
    loc: tuple[float, float, float] = (0, 0, 0),
    rot: tuple[float, float, float] = (0, 0, 0),
    vertices: int = 24,
    mat=None,
    bevel: float = 0.0,
    parent=None,
):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=vertices,
        radius1=radius,
        radius2=radius,
        depth=depth,
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    if bevel > 0.0:
        add_bevel(obj, width=bevel, segments=2)
    smooth_obj(obj)
    if mat:
        assign_mat(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def make_half_arch(
    name: str,
    outer_r: float,
    inner_r: float,
    depth: float,
    loc: tuple[float, float, float],
    mat,
    parent,
    segments: int = 16,
):
    """Proper upper semicircular fender arch (stays strictly above z = loc.z — NEVER clips ground!)."""
    bm = bmesh.new()
    hy = depth * 0.5
    rings_front = []
    rings_back = []
    for i in range(segments + 1):
        ang = math.radians(180.0 * (i / segments))
        cx = math.cos(ang)
        cz = math.sin(ang)
        vo_f = bm.verts.new((cx * outer_r, -hy, cz * outer_r))
        vi_f = bm.verts.new((cx * inner_r, -hy, cz * inner_r))
        vo_b = bm.verts.new((cx * outer_r, hy, cz * outer_r))
        vi_b = bm.verts.new((cx * inner_r, hy, cz * inner_r))
        rings_front.append((vo_f, vi_f))
        rings_back.append((vo_b, vi_b))

    for i in range(segments):
        of0, if0 = rings_front[i]
        of1, if1 = rings_front[i + 1]
        ob0, ib0 = rings_back[i]
        ob1, ib1 = rings_back[i + 1]
        bm.faces.new([of0, of1, if1, if0])
        bm.faces.new([ob1, ob0, ib0, ib1])
        bm.faces.new([of0, ob0, ob1, of1])
        bm.faces.new([if1, ib1, ib0, if0])
    # Cap both flat ends at wheel axle level
    bm.faces.new([rings_front[0][0], rings_front[0][1], rings_back[0][1], rings_back[0][0]])
    bm.faces.new([rings_front[-1][1], rings_front[-1][0], rings_back[-1][0], rings_back[-1][1]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    smooth_obj(obj)
    assign_mat(obj, mat)
    obj.parent = parent
    return obj


def make_sphere(
    name: str,
    radius: float = 0.5,
    scale: tuple[float, float, float] = (1, 1, 1),
    loc: tuple[float, float, float] = (0, 0, 0),
    rot: tuple[float, float, float] = (0, 0, 0),
    segments: int = 20,
    rings: int = 14,
    mat=None,
    parent=None,
):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.collection.objects.link(obj)
    smooth_obj(obj)
    if mat:
        assign_mat(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def make_smooth_capsule(
    name: str,
    p1: Vector,
    p2: Vector,
    r1: float,
    r2: float,
    mat=None,
    parent=None,
    segments: int = 20,
    hemi_rings: int = 6,
):
    """
    Build a mathematically seamless, uniform-thickness tapered capsule with hemispherical
    end caps and ZERO subsurf waist pinching!
    """
    diff = p2 - p1
    length = diff.length
    if length < 1e-4:
        return make_sphere(name, radius=max(r1, r2), loc=tuple(p1), segments=segments, rings=10, mat=mat, parent=parent)

    bm = bmesh.new()
    rings = []

    # Bottom hemisphere (-Z from p1)
    for k in range(hemi_rings, 0, -1):
        phi = math.radians(90.0 * k / hemi_rings)
        rr = r1 * math.cos(phi)
        zz = -length * 0.5 - r1 * math.sin(phi)
        ring = [bm.verts.new((rr * math.cos(2 * math.pi * i / segments), rr * math.sin(2 * math.pi * i / segments), zz)) for i in range(segments)]
        rings.append(ring)

    # Straight smoothly tapered shaft rings (4 subdivisions keep shading silky!)
    for s in range(5):
        t = s / 4.0
        rr = r1 + (r2 - r1) * t
        zz = -length * 0.5 + length * t
        ring = [bm.verts.new((rr * math.cos(2 * math.pi * i / segments), rr * math.sin(2 * math.pi * i / segments), zz)) for i in range(segments)]
        rings.append(ring)

    # Top hemisphere (+Z from p2)
    for k in range(1, hemi_rings + 1):
        phi = math.radians(90.0 * k / hemi_rings)
        rr = r2 * math.cos(phi)
        zz = length * 0.5 + r2 * math.sin(phi)
        ring = [bm.verts.new((rr * math.cos(2 * math.pi * i / segments), rr * math.sin(2 * math.pi * i / segments), zz)) for i in range(segments)]
        rings.append(ring)

    for j in range(len(rings) - 1):
        ra = rings[j]
        rb = rings[j + 1]
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new([ra[i], ra[ni], rb[ni], rb[i]])

    # Cap pole rings cleanly
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = (p1 + p2) * 0.5
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    bpy.context.collection.objects.link(obj)
    smooth_obj(obj)
    if mat:
        assign_mat(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def make_uv_quad(
    name: str,
    corners: list[tuple[float, float, float]],
    mat,
    uvs=None,
    parent=None,
):
    if uvs is None:
        uvs = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    verts = [bm.verts.new(c) for c in corners]
    face = bm.faces.new(verts)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    assign_mat(obj, mat)
    if parent:
        obj.parent = parent
    return obj


def make_empty(name: str, loc=(0, 0, 0), parent=None):
    empty = bpy.data.objects.new(name, None)
    empty.location = loc
    bpy.context.collection.objects.link(empty)
    if parent:
        empty.parent = parent
    return empty


def make_uv_parcel_mesh(name: str, sx: float, sy: float, sz: float, side_mat, top_mat):
    """Crisp beveled parcel box resting on z = 0..sz with clean UV borders (no corner tape bleed)."""
    hx, hy = sx * 0.5, sy * 0.5
    bm = bmesh.new()
    v000 = bm.verts.new((-hx, -hy, 0.0))
    v100 = bm.verts.new((hx, -hy, 0.0))
    v110 = bm.verts.new((hx, hy, 0.0))
    v010 = bm.verts.new((-hx, hy, 0.0))
    v001 = bm.verts.new((-hx, -hy, sz))
    v101 = bm.verts.new((hx, -hy, sz))
    v111 = bm.verts.new((hx, hy, sz))
    v011 = bm.verts.new((-hx, hy, sz))

    face_defs = [
        ([v000, v100, v101, v001], 0),
        ([v110, v010, v011, v111], 0),
        ([v100, v110, v111, v101], 0),
        ([v010, v000, v001, v011], 0),
        ([v001, v101, v111, v011], 1),
        ([v010, v110, v100, v000], 1),
    ]
    uv_layer = bm.loops.layers.uv.new("UVMap")
    # Inset UV by 0.008 so beveled corners never grab opposite-edge crimson tape pixels!
    eps = 0.008
    std_uv = [(eps, eps), (1.0 - eps, eps), (1.0 - eps, 1.0 - eps), (eps, 1.0 - eps)]
    for fverts, mat_idx in face_defs:
        f = bm.faces.new(fverts)
        f.material_index = mat_idx
        for loop, uv in zip(f.loops, std_uv):
            loop[uv_layer].uv = uv

    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=0.007,
        segments=2,
        affect="EDGES",
        clamp_overlap=True,
    )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(side_mat)
    obj.data.materials.append(top_mat)
    smooth_obj(obj)
    return obj


def export_glb(filename: str):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_draco_mesh_compression_enable=False,
    )
    size_kb = os.path.getsize(path) / 1024.0
    print(f"Exported {filename}: {size_kb:.1f} KB")
    return size_kb


# ---------------------------------------------------------------------------
# ASSET 1: Stylized Urban BagooPH Box Delivery Truck (bagoo-truck.glb)
# Front faces +X, rear open cargo bay faces -X, viewer side is -Y (glTF +Z)
# ---------------------------------------------------------------------------

def build_truck():
    clear_scene()
    root = make_empty("BagooTruckRoot")

    m_crimson = make_pbr_mat("TruckCrimson", "#DC0B3E", roughness=0.20, coat=0.80, coat_roughness=0.05)
    m_crimson_dark = make_pbr_mat("TruckCrimsonDark", "#9E062D", roughness=0.30, coat=0.45)
    m_white = make_pbr_mat("TruckBodyWhite", "#F7F8FA", roughness=0.28, coat=0.42, coat_roughness=0.14)
    m_trim = make_pbr_mat("TruckAluminumTrim", "#CFD5DE", roughness=0.26, metallic=0.82)
    m_chassis = make_pbr_mat("TruckChassis", "#202630", roughness=0.66, metallic=0.22)
    m_rubber = make_pbr_mat("TruckTireRubber", "#1A1E26", roughness=0.86)
    m_rim = make_pbr_mat("TruckWheelRim", "#3D4655", roughness=0.32, metallic=0.78)
    m_hub = make_pbr_mat("TruckWheelHub", "#ECEFF4", roughness=0.22, metallic=0.88)
    m_glass = make_pbr_mat("TruckCabGlass", "#1B2E46", roughness=0.05, metallic=0.26, coat=0.95, coat_roughness=0.02)
    m_wood = make_pbr_mat("TruckCargoFloor", "#9C7A58", roughness=0.78)
    m_headlight = make_pbr_mat("TruckHeadlight", "#FFF9EA", roughness=0.10, emission_hex="#FFF3D4", emission_strength=2.6)
    m_taillight = make_pbr_mat("TruckTaillight", "#E00D42", roughness=0.15, emission_hex="#FF2454", emission_strength=2.2)
    m_interior_led = make_pbr_mat("TruckCargoLED", "#FFF5E0", roughness=0.15, emission_hex="#FFEBD0", emission_strength=2.4)
    m_amber = make_pbr_mat("TruckAmber", "#F59E0B", roughness=0.20, emission_hex="#FFA822", emission_strength=1.4)
    m_logo = make_tex_mat("TruckSideLogo", "bagoo_logo_panel.png", roughness=0.28, coat=0.40, extension="CLIP")
    m_parcel_side = make_tex_mat("CargoParcelSide", "bagoo_parcel_side.jpg", roughness=0.82, extension="CLIP")
    m_parcel_top = make_tex_mat("CargoParcelTop", "bagoo_parcel_top.jpg", roughness=0.78, extension="CLIP")

    # -- Chassis frame & underbody --
    make_box("ChassisBeam", (4.85, 1.56, 0.22), loc=(0.25, 0.0, 0.56), mat=m_chassis, bevel=0.03, parent=root)
    make_box("SkirtLeft", (2.30, 0.08, 0.28), loc=(-0.20, 0.96, 0.56), mat=m_chassis, bevel=0.02, parent=root)
    make_box("SkirtRight", (2.30, 0.08, 0.28), loc=(-0.20, -0.96, 0.56), mat=m_chassis, bevel=0.02, parent=root)
    make_box("RearStepBumper", (0.28, 2.08, 0.14), loc=(-2.30, 0.0, 0.56), mat=m_chassis, bevel=0.025, parent=root)
    make_box("RearStepGrip", (0.18, 1.40, 0.04), loc=(-2.38, 0.0, 0.64), mat=m_trim, bevel=0.01, parent=root)
    make_box("TaillightPosY", (0.06, 0.28, 0.10), loc=(-2.26, 0.80, 0.72), mat=m_taillight, bevel=0.015, parent=root)
    make_box("TaillightNegY", (0.06, 0.28, 0.10), loc=(-2.26, -0.80, 0.72), mat=m_taillight, bevel=0.015, parent=root)

    # -- Hollow Cargo Box (floor top at z = 0.86) --
    make_box("CargoFloorBase", (3.60, 2.14, 0.10), loc=(-0.45, 0.0, 0.77), mat=m_chassis, bevel=0.015, parent=root)
    make_box("CargoFloorWood", (3.52, 1.98, 0.04), loc=(-0.45, 0.0, 0.84), mat=m_wood, bevel=0.008, parent=root)
    make_box("CargoRoof", (3.62, 2.16, 0.14), loc=(-0.45, 0.0, 2.79), mat=m_white, bevel=0.04, parent=root)
    make_box("CargoWallPosY", (3.60, 0.10, 1.98), loc=(-0.45, 1.02, 1.81), mat=m_white, bevel=0.025, parent=root)
    make_box("CargoWallNegY", (3.60, 0.10, 1.98), loc=(-0.45, -1.02, 1.81), mat=m_white, bevel=0.025, parent=root)
    make_box("CargoFrontWall", (0.12, 2.14, 2.02), loc=(1.31, 0.0, 1.81), mat=m_white, bevel=0.03, parent=root)
    for z_rail in (1.35, 1.95):
        make_box(f"TieRailPosY_{z_rail}", (3.20, 0.03, 0.05), loc=(-0.42, 0.96, z_rail), mat=m_trim, parent=root)
        make_box(f"TieRailNegY_{z_rail}", (3.20, 0.03, 0.05), loc=(-0.42, -0.96, z_rail), mat=m_trim, parent=root)
    make_box("CargoInteriorLED", (2.20, 0.18, 0.04), loc=(-0.65, 0.0, 2.70), mat=m_interior_led, parent=root)

    for sy in (-1.07, 1.07):
        make_box(f"CargoTopTrim_{sy}", (3.62, 0.06, 0.08), loc=(-0.45, sy, 2.81), mat=m_trim, bevel=0.015, parent=root)
        make_box(f"CargoBotStripe_{sy}", (3.58, 0.04, 0.16), loc=(-0.45, sy * 1.005, 0.89), mat=m_crimson, bevel=0.01, parent=root)
        make_box(f"CargoRearPillar_{sy}", (0.09, 0.11, 2.08), loc=(-2.22, sy * 0.955, 1.82), mat=m_trim, bevel=0.018, parent=root)
    make_box("CargoRearHeader", (0.10, 2.16, 0.10), loc=(-2.22, 0.0, 2.79), mat=m_trim, bevel=0.018, parent=root)

    # Flush aerodynamic roof wind deflector fairing (stays strictly forward of x = 1.36 cargo wall!)
    make_box("AeroFairing", (0.64, 1.86, 0.50), loc=(1.74, 0.0, 2.40), rot=(0, math.radians(24), 0), mat=m_crimson, bevel=0.12, bevel_segs=3, parent=root)

    # Crisp Seamless Side Logo Panels (background matches #F7F8FA exactly!)
    make_uv_quad(
        "SideLogoRight",
        [(-1.28, -1.073, 1.06), (0.38, -1.073, 1.06), (0.38, -1.073, 2.72), (-1.28, -1.073, 2.72)],
        mat=m_logo,
        parent=root,
    )
    make_uv_quad(
        "SideLogoLeft",
        [(0.38, 1.073, 1.06), (-1.28, 1.073, 1.06), (-1.28, 1.073, 2.72), (0.38, 1.073, 2.72)],
        mat=m_logo,
        parent=root,
    )

    # -- Articulated Rear Doors (pivoted cleanly at outer rear hinges, stripes proud of panel for zero z-fighting!) --
    door_pos = make_empty("RearDoorPosY", loc=(-2.26, 0.98, 1.80), parent=root)
    make_box("RearDoorPosYPanel", (0.07, 0.96, 1.86), loc=(0.0, -0.49, 0.0), mat=m_white, bevel=0.018, parent=door_pos)
    make_box("RearDoorPosYStripe", (0.018, 0.90, 0.13), loc=(-0.044, -0.49, -0.78), mat=m_crimson, parent=door_pos)
    make_box("RearDoorPosYLatch", (0.04, 0.04, 1.40), loc=(-0.052, -0.82, 0.0), mat=m_trim, parent=door_pos)
    make_box("RearDoorPosYHandle", (0.05, 0.18, 0.05), loc=(-0.068, -0.76, -0.14), mat=m_chassis, bevel=0.01, parent=door_pos)

    door_neg = make_empty("RearDoorNegY", loc=(-2.26, -0.98, 1.80), parent=root)
    make_box("RearDoorNegYPanel", (0.07, 0.96, 1.86), loc=(0.0, 0.49, 0.0), mat=m_white, bevel=0.018, parent=door_neg)
    make_box("RearDoorNegYStripe", (0.018, 0.90, 0.13), loc=(-0.044, 0.49, -0.78), mat=m_crimson, parent=door_neg)
    make_box("RearDoorNegYLatch", (0.04, 0.04, 1.40), loc=(-0.052, 0.82, 0.0), mat=m_trim, parent=door_neg)
    make_box("RearDoorNegYHandle", (0.05, 0.18, 0.05), loc=(-0.068, 0.76, -0.14), mat=m_chassis, bevel=0.01, parent=door_neg)

    # -- Modern Rounded-Bevel Bagoo Crimson Cab --
    make_box("CabMain", (1.42, 1.98, 1.62), loc=(2.08, 0.0, 1.54), mat=m_crimson, bevel=0.14, bevel_segs=3, parent=root)
    make_box("CabHoodSlope", (0.68, 1.92, 0.82), loc=(2.58, 0.0, 1.12), rot=(0, math.radians(8), 0), mat=m_crimson, bevel=0.10, bevel_segs=3, parent=root)
    # Recessed dark smoked-glass windshield & side windows (flush!)
    make_box("CabWindshield", (0.09, 1.68, 0.62), loc=(2.755, 0.0, 1.85), rot=(0, math.radians(-8), 0), mat=m_glass, bevel=0.025, parent=root)
    make_box("CabSideWinPosY", (0.86, 0.08, 0.56), loc=(2.18, 0.975, 1.86), mat=m_glass, bevel=0.025, parent=root)
    make_box("CabSideWinNegY", (0.86, 0.08, 0.56), loc=(2.18, -0.975, 1.86), mat=m_glass, bevel=0.025, parent=root)
    # Front bumper, grille, LED headlights, amber markers
    make_box("FrontBumper", (0.30, 2.04, 0.28), loc=(2.88, 0.0, 0.64), mat=m_chassis, bevel=0.05, parent=root)
    make_box("FrontGrille", (0.08, 1.16, 0.28), loc=(2.93, 0.0, 1.02), mat=m_chassis, bevel=0.02, parent=root)
    make_box("FrontGrilleAccent", (0.06, 0.92, 0.045), loc=(2.96, 0.0, 1.06), mat=m_trim, parent=root)
    for sy in (-0.70, 0.70):
        make_box(f"Headlight_{sy}", (0.10, 0.32, 0.16), loc=(2.90, sy, 1.02), mat=m_headlight, bevel=0.025, parent=root)
        make_box(f"Amber_{sy}", (0.08, 0.14, 0.08), loc=(2.88, sy * 1.18, 0.86), mat=m_amber, bevel=0.015, parent=root)
        # Side mirrors positioned neatly on the cab A-pillar outside the side glass!
        sign = 1.0 if sy > 0 else -1.0
        make_box(f"MirrorArm_{sy}", (0.05, 0.20, 0.04), loc=(2.58, sign * 1.07, 1.72), mat=m_chassis, parent=root)
        make_box(f"MirrorHead_{sy}", (0.09, 0.12, 0.28), loc=(2.58, sign * 1.18, 1.78), mat=m_crimson_dark, bevel=0.022, parent=root)
        make_box(f"DoorHandle_{sy}", (0.16, 0.04, 0.04), loc=(1.86, sign * 1.01, 1.38), mat=m_chassis, bevel=0.01, parent=root)

    # Proper semicircular upper wheel arches (STAY ABOVE z = 0.42 — zero floor clipping!)
    for wx in (-1.18, 2.02):
        for wy in (-0.98, 0.98):
            make_half_arch(
                f"WheelArch_{wx}_{wy}",
                outer_r=0.54,
                inner_r=0.45,
                depth=0.14,
                loc=(wx, wy, 0.42),
                mat=m_chassis,
                parent=root,
                segments=16,
            )

    # -- Articulated Wheels (axles at z = 0.42, tire outer radius = 0.42 -> exact ground Y=0!) --
    wheel_specs = [
        ("WheelFL", 2.02, 0.92),
        ("WheelFR", 2.02, -0.92),
        ("WheelRL", -1.18, 0.92),
        ("WheelRR", -1.18, -0.92),
    ]
    for wname, wx, wy in wheel_specs:
        w_pivot = make_empty(wname, loc=(wx, wy, 0.42), parent=root)
        sign = 1.0 if wy > 0 else -1.0
        make_cylinder(f"{wname}_Tire", 0.42, 0.26, rot=(math.radians(90), 0, 0), vertices=28, mat=m_rubber, bevel=0.04, parent=w_pivot)
        make_cylinder(f"{wname}_Rim", 0.24, 0.275, rot=(math.radians(90), 0, 0), vertices=20, mat=m_rim, bevel=0.018, parent=w_pivot)
        make_cylinder(f"{wname}_Hub", 0.11, 0.04, loc=(0, sign * 0.14, 0), rot=(math.radians(90), 0, 0), vertices=18, mat=m_hub, bevel=0.01, parent=w_pivot)
        make_cylinder(f"{wname}_Cap", 0.045, 0.05, loc=(0, sign * 0.15, 0), rot=(math.radians(90), 0, 0), vertices=14, mat=m_crimson, bevel=0.006, parent=w_pivot)
        for k in range(5):
            ang = k * (2.0 * math.pi / 5.0)
            make_box(
                f"{wname}_Spoke_{k}",
                (0.16, 0.03, 0.04),
                loc=(math.cos(ang) * 0.135, sign * 0.14, math.sin(ang) * 0.135),
                rot=(0, -ang, 0),
                mat=m_hub,
                parent=w_pivot,
            )

    # -- Interior Cargo Stack --
    cargo_specs = [
        ("CargoBox_1", (0.58, 0.56, 0.46), (-0.42, 0.56, 0.86), 0.04),
        ("CargoBox_2", (0.54, 0.50, 0.42), (-0.38, 0.56, 1.32), -0.06),
        ("CargoBox_3", (0.56, 0.54, 0.48), (-1.12, 0.60, 0.86), -0.05),
        ("CargoBox_4", (0.52, 0.48, 0.40), (-1.10, 0.58, 1.34), 0.08),
        ("CargoBox_5", (0.62, 0.58, 0.52), (0.35, 0.42, 0.86), 0.02),
        ("CargoBox_6", (0.56, 0.52, 0.46), (0.38, -0.35, 0.86), -0.09),
        ("CargoBox_7", (0.50, 0.48, 0.40), (0.36, -0.32, 1.32), 0.05),
    ]
    for bname, bsize, bloc, brot in cargo_specs:
        b = make_uv_parcel_mesh(bname, bsize[0], bsize[1], bsize[2], m_parcel_side, m_parcel_top)
        b.location = bloc
        b.rotation_euler = (0, 0, brot)
        b.parent = root

    return export_glb("bagoo-truck.glb")


# ---------------------------------------------------------------------------
# ASSET 2: Studio Vinyl-Toy Bagoo Courier (bagoo-courier.glb)
# Seamless capsule limbs, clean shoulders, sculpted curved cap visor,
# soft cheerful smile, unmistakable chunky vinyl-toy THUMBS-UP hand!
# ---------------------------------------------------------------------------

def build_courier():
    clear_scene()
    root = make_empty("BagooCourierRoot")

    m_skin = make_pbr_mat("CourierSkin", "#D59C76", roughness=0.48, subsurface=0.20, specular=0.38)
    m_cheek = make_pbr_mat("CourierCheek", "#DC8E7C", roughness=0.58, subsurface=0.14)
    m_hair = make_pbr_mat("CourierHair", "#1E1918", roughness=0.60)
    m_eye = make_pbr_mat("CourierEye", "#121216", roughness=0.04, coat=0.95, coat_roughness=0.02)
    m_white = make_pbr_mat("CourierWhite", "#F8FAFC", roughness=0.42)
    m_mouth = make_pbr_mat("CourierMouth", "#6E2428", roughness=0.56)
    m_crimson = make_pbr_mat("CourierCrimson", "#DC0B3E", roughness=0.72, specular=0.25)
    m_crimson_cap = make_pbr_mat("CourierCapCrimson", "#DC0B3E", roughness=0.48, coat=0.22)
    m_pants = make_pbr_mat("CourierPants", "#263142", roughness=0.82)
    m_belt = make_pbr_mat("CourierBelt", "#1E222A", roughness=0.46)
    m_brass = make_pbr_mat("CourierBuckle", "#D8B36A", roughness=0.26, metallic=0.84)
    m_shoe_sole = make_pbr_mat("CourierSole", "#F4F5F7", roughness=0.60)

    # -- Sneakers (z = 0.0 .. 0.14) --
    for label, sy in (("R", -0.112), ("L", 0.112)):
        make_box(f"ShoeSole_{label}", (0.27, 0.14, 0.052), loc=(-0.03, sy, 0.026), mat=m_shoe_sole, bevel=0.022, bevel_segs=2, parent=root)
        make_sphere(f"ShoeUpper_{label}", 0.098, scale=(1.32, 0.68, 0.72), loc=(-0.02, sy, 0.086), segments=18, rings=12, mat=m_crimson, parent=root)
        make_sphere(f"ShoeToe_{label}", 0.072, scale=(1.05, 0.84, 0.60), loc=(-0.105, sy, 0.076), segments=16, rings=10, mat=m_white, parent=root)

    # -- Clean Seamless Trousers & Pelvis --
    make_smooth_capsule("Leg_R", Vector((0.0, -0.108, 0.12)), Vector((0.0, -0.102, 0.56)), 0.078, 0.092, mat=m_pants, parent=root)
    make_smooth_capsule("Leg_L", Vector((0.0, 0.108, 0.12)), Vector((0.0, 0.102, 0.56)), 0.078, 0.092, mat=m_pants, parent=root)
    make_cylinder("Cuff_R", 0.086, 0.048, loc=(0.0, -0.108, 0.14), vertices=20, mat=m_pants, bevel=0.012, parent=root)
    make_cylinder("Cuff_L", 0.086, 0.048, loc=(0.0, 0.108, 0.14), vertices=20, mat=m_pants, bevel=0.012, parent=root)
    make_sphere("Pelvis", 0.20, scale=(0.82, 1.04, 0.66), loc=(0.0, 0.0, 0.59), segments=22, rings=14, mat=m_pants, parent=root)
    make_cylinder("Belt", 0.194, 0.052, loc=(0.0, 0.0, 0.675), vertices=24, mat=m_belt, bevel=0.01, parent=root)
    make_box("BeltBuckle", (0.036, 0.074, 0.056), loc=(-0.188, 0.0, 0.675), mat=m_brass, bevel=0.008, parent=root)

    # -- Smooth Tailored Bagoo Crimson Polo Torso (integrated shoulders!) --
    torso = make_smooth_capsule("Torso", Vector((0.0, 0.0, 0.72)), Vector((0.0, 0.0, 0.99)), 0.205, 0.228, mat=m_crimson, parent=root, segments=28, hemi_rings=8)
    torso.scale = (0.76, 1.08, 1.0)
    # Crisp white collar, placket, mini rounded pill logo patch
    make_cylinder("CollarBase", 0.118, 0.056, loc=(-0.005, 0.0, 1.11), vertices=22, mat=m_white, bevel=0.018, parent=root)
    make_box("Placket", (0.032, 0.048, 0.15), loc=(-0.165, 0.0, 1.005), mat=m_white, bevel=0.009, parent=root)
    make_sphere("Btn1", 0.010, loc=(-0.182, 0.0, 1.035), segments=10, rings=8, mat=m_crimson, parent=root)
    make_sphere("Btn2", 0.010, loc=(-0.182, 0.0, 0.975), segments=10, rings=8, mat=m_crimson, parent=root)
    make_box("ChestBadge", (0.022, 0.054, 0.054), loc=(-0.162, 0.098, 0.998), mat=m_white, bevel=0.012, parent=root)
    make_box("ChestBadgeDot", (0.016, 0.028, 0.028), loc=(-0.172, 0.098, 0.998), mat=m_crimson, bevel=0.007, parent=root)

    # -- Neck & Charming Vinyl-Toy Head --
    make_smooth_capsule("Neck", Vector((0.0, 0.0, 1.08)), Vector((0.0, 0.0, 1.19)), 0.068, 0.064, mat=m_skin, parent=root, segments=20, hemi_rings=4)
    make_sphere("Head", 0.222, scale=(0.95, 0.95, 1.02), loc=(-0.01, 0.0, 1.34), segments=28, rings=20, mat=m_skin, parent=root)
    make_sphere("Ear_R", 0.046, scale=(0.62, 0.45, 0.92), loc=(0.01, -0.21, 1.325), segments=14, rings=10, mat=m_skin, parent=root)
    make_sphere("Ear_L", 0.046, scale=(0.62, 0.45, 0.92), loc=(0.01, 0.21, 1.325), segments=14, rings=10, mat=m_skin, parent=root)
    # Soft button nose
    make_sphere("Nose", 0.032, scale=(1.02, 0.88, 0.82), loc=(-0.215, 0.0, 1.305), segments=16, rings=12, mat=m_skin, parent=root)
    # Soft blended warm cheeks (flush with skin curvature)
    make_sphere("Cheek_R", 0.040, scale=(0.24, 1.02, 0.66), loc=(-0.180, -0.114, 1.275), segments=14, rings=10, mat=m_cheek, parent=root)
    make_sphere("Cheek_L", 0.040, scale=(0.24, 1.02, 0.66), loc=(-0.180, 0.114, 1.275), segments=14, rings=10, mat=m_cheek, parent=root)
    # Expressive glossy dark eyes + crisp white catchlight specks
    for label, sy in (("R", -0.074), ("L", 0.074)):
        make_sphere(f"Eye_{label}", 0.033, scale=(0.60, 0.84, 1.08), loc=(-0.197, sy, 1.356), segments=18, rings=14, mat=m_eye, parent=root)
        make_sphere(f"EyeGlint_{label}", 0.010, loc=(-0.216, sy - 0.008, 1.372), segments=10, rings=8, mat=m_white, parent=root)
        tilt = -0.18 if sy < 0 else 0.18
        make_box(f"Brow_{label}", (0.018, 0.064, 0.018), loc=(-0.194, sy, 1.416), rot=(tilt, 0.0, 0.0), mat=m_hair, bevel=0.007, parent=root)
    # Clean warm smiling mouth (flush curved grin with subtle upper tooth band)
    make_sphere("SmileMouth", 0.056, scale=(0.24, 1.08, 0.50), loc=(-0.202, 0.0, 1.242), rot=(0, math.radians(-8), 0), segments=18, rings=12, mat=m_mouth, parent=root)
    make_box("SmileTeeth", (0.012, 0.078, 0.015), loc=(-0.211, 0.0, 1.258), mat=m_white, bevel=0.005, parent=root)

    # Sculpted dark hair peeking cleanly under the cap sides & back
    make_sphere("HairBack", 0.220, scale=(0.94, 0.96, 0.78), loc=(0.042, 0.0, 1.368), segments=22, rings=14, mat=m_hair, parent=root)
    make_sphere("HairSide_R", 0.075, scale=(0.90, 0.48, 1.05), loc=(0.032, -0.174, 1.362), segments=14, rings=10, mat=m_hair, parent=root)
    make_sphere("HairSide_L", 0.075, scale=(0.90, 0.48, 1.05), loc=(0.032, 0.174, 1.362), segments=14, rings=10, mat=m_hair, parent=root)

    # -- Signature Bagoo Crimson Cap with Proper Sculpted Forward Curved Visor --
    make_sphere("CapCrown", 0.230, scale=(1.02, 0.98, 0.72), loc=(0.005, 0.0, 1.434), segments=24, rings=16, mat=m_crimson_cap, parent=root)
    make_sphere("CapButton", 0.022, scale=(1.0, 1.0, 0.52), loc=(0.015, 0.0, 1.594), segments=12, rings=8, mat=m_white, parent=root)
    # Build proper curved crescent forward visor projecting straight along -X
    bm_v = bmesh.new()
    u_steps, v_steps = 16, 4
    grid_top = []
    grid_bot = []
    for iu in range(u_steps + 1):
        # Angle across forehead (-64 deg to +64 deg)
        ang = math.radians(-64.0 + 128.0 * (iu / u_steps))
        row_t = []
        row_b = []
        for iv in range(v_steps + 1):
            t = iv / v_steps  # 0 at crown edge, 1 at visor tip
            rx = 0.18 + 0.16 * t * (0.65 + 0.35 * math.cos(ang))
            ry = 0.225 * (1.0 - 0.18 * t)
            vx = -rx * math.cos(ang)
            vy = ry * math.sin(ang)
            vz = 1.425 - 0.026 * t - 0.032 * (math.sin(ang) ** 2) * t
            row_t.append(bm_v.verts.new((vx, vy, vz + 0.011)))
            row_b.append(bm_v.verts.new((vx, vy, vz - 0.011)))
        grid_top.append(row_t)
        grid_bot.append(row_b)
    for iu in range(u_steps):
        for iv in range(v_steps):
            bm_v.faces.new([grid_top[iu][iv], grid_top[iu + 1][iv], grid_top[iu + 1][iv + 1], grid_top[iu][iv + 1]])
            bm_v.faces.new([grid_bot[iu][iv + 1], grid_bot[iu + 1][iv + 1], grid_bot[iu + 1][iv], grid_bot[iu][iv]])
        # Outer front rim
        bm_v.faces.new([grid_top[iu][-1], grid_top[iu + 1][-1], grid_bot[iu + 1][-1], grid_bot[iu][-1]])
    for iv in range(v_steps):
        bm_v.faces.new([grid_top[0][iv], grid_top[0][iv + 1], grid_bot[0][iv + 1], grid_bot[0][iv]])
        bm_v.faces.new([grid_top[-1][iv + 1], grid_top[-1][iv], grid_bot[-1][iv], grid_bot[-1][iv + 1]])
    bmesh.ops.recalc_face_normals(bm_v, faces=bm_v.faces)
    mv = bpy.data.meshes.new("CapVisor")
    bm_v.to_mesh(mv)
    bm_v.free()
    visor = bpy.data.objects.new("CapVisor", mv)
    bpy.context.collection.objects.link(visor)
    smooth_obj(visor)
    assign_mat(visor, m_crimson_cap)
    visor.parent = root

    # Clean white mini-badge on cap crown
    make_box("CapBadge", (0.024, 0.072, 0.056), loc=(-0.214, 0.0, 1.495), rot=(0.0, math.radians(-18), 0.0), mat=m_white, bevel=0.012, parent=root)
    make_box("CapBadgeInner", (0.016, 0.036, 0.026), loc=(-0.224, 0.0, 1.495), rot=(0.0, math.radians(-18), 0.0), mat=m_crimson, bevel=0.006, parent=root)

    # -- Relaxed Left Arm (+Y side) — smooth continuous capsule --
    l_sh = Vector((0.0, 0.195, 1.00))
    l_slv = Vector((0.015, 0.255, 0.87))
    l_el = Vector((0.025, 0.275, 0.77))
    l_wr = Vector((-0.035, 0.268, 0.60))
    make_smooth_capsule("LeftSleeve", l_sh, l_slv, 0.088, 0.074, mat=m_crimson, parent=root)
    make_cylinder("LeftCuff", 0.076, 0.034, loc=tuple(l_slv), rot=(math.radians(22), 0, 0), vertices=18, mat=m_white, bevel=0.008, parent=root)
    make_smooth_capsule("LeftUpperArm", l_slv, l_el, 0.058, 0.053, mat=m_skin, parent=root)
    make_smooth_capsule("LeftForearm", l_el, l_wr, 0.052, 0.046, mat=m_skin, parent=root)
    make_sphere("LeftHand", 0.056, scale=(0.86, 0.74, 1.08), loc=(-0.045, 0.268, 0.562), segments=16, rings=12, mat=m_skin, parent=root)

    # -- HERO THUMBS-UP RIGHT ARM (pivoted at shoulder!) --
    r_pivot = make_empty("CourierRightArm", loc=(0.0, -0.195, 1.00), parent=root)
    sh = Vector((0.0, 0.0, 0.0))
    sleeve_end = Vector((-0.06, -0.11, -0.04))
    elbow = Vector((-0.14, -0.18, -0.07))
    wrist = Vector((-0.26, -0.19, 0.16))

    make_smooth_capsule("RightSleeve", sh, sleeve_end, 0.088, 0.074, mat=m_crimson, parent=r_pivot)
    make_cylinder("RightCuff", 0.076, 0.032, loc=tuple(sleeve_end), rot=(math.radians(52), math.radians(-26), 0), vertices=18, mat=m_white, bevel=0.008, parent=r_pivot)
    make_smooth_capsule("RightUpperArm", sleeve_end, elbow, 0.058, 0.053, mat=m_skin, parent=r_pivot)
    make_smooth_capsule("RightForearm", elbow, wrist, 0.052, 0.048, mat=m_skin, parent=r_pivot)

    # Chunky, unmistakable vinyl-toy THUMBS-UP hand facing viewer (-X) with horizontal curled fingers!
    hc = wrist + Vector((-0.02, -0.01, 0.055))
    make_sphere("ThumbsUpPalm", 0.074, scale=(0.76, 1.04, 0.96), loc=tuple(hc), segments=18, rings=14, mat=m_skin, parent=r_pivot)
    # 4 horizontal stacked curled fingers across the viewer-facing side so it reads clearly as a closed fist!
    for idx, dz in enumerate((0.042, 0.014, -0.014, -0.042)):
        make_smooth_capsule(
            f"FingerCurl_{idx}",
            hc + Vector((-0.036, -0.038, dz)),
            hc + Vector((-0.038, 0.042, dz)),
            0.020,
            0.019,
            mat=m_skin,
            parent=r_pivot,
            segments=14,
            hemi_rings=5,
        )
    # Unmistakable hearty raised THUMB angled slightly outward for iconic silhouette!
    make_smooth_capsule(
        "ThumbUp",
        hc + Vector((-0.012, -0.024, 0.052)),
        hc + Vector((-0.014, -0.066, 0.138)),
        0.032,
        0.028,
        mat=m_skin,
        parent=r_pivot,
        segments=18,
        hemi_rings=6,
    )

    return export_glb("bagoo-courier.glb")


# ---------------------------------------------------------------------------
# ASSET 3: Hero Branded BagooPH Parcel Box (bagoo-parcel.glb)
# ---------------------------------------------------------------------------

def build_parcel():
    clear_scene()
    m_side = make_tex_mat("HeroParcelSide", "bagoo_parcel_side.jpg", roughness=0.80, extension="CLIP")
    m_top = make_tex_mat("HeroParcelTop", "bagoo_parcel_top.jpg", roughness=0.76, extension="CLIP")
    make_uv_parcel_mesh("BagooHeroParcel", 0.64, 0.56, 0.52, m_side, m_top)
    return export_glb("bagoo-parcel.glb")


# ---------------------------------------------------------------------------
# ASSET 4: Sunlit Minimalist Neighborhood World (neighborhood-world.glb)
# ---------------------------------------------------------------------------

def road_center_y(x: float) -> float:
    return 1.9 * math.sin((x + 2.0) * 0.14) - 0.5


def build_curved_road(mat_asphalt, mat_curb, parent):
    x_min, x_max = -22.0, 22.0
    steps = 56
    half_w = 2.35
    curb_w = 0.28
    z_road = 0.08
    z_curb = 0.19

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    prev_verts = None
    arc_len = 0.0
    prev_pt = None

    for i in range(steps + 1):
        t = i / steps
        x = x_min + (x_max - x_min) * t
        y = road_center_y(x)
        dy = (road_center_y(x + 0.05) - road_center_y(x - 0.05)) / 0.10
        tangent = Vector((1.0, dy, 0.0)).normalized()
        normal = Vector((-tangent.y, tangent.x, 0.0))

        pt = Vector((x, y, z_road))
        seg_len = (pt - prev_pt).length if prev_pt is not None else 0.0
        arc_len += seg_len
        prev_pt = pt

        v_l = bm.verts.new(pt + normal * half_w)
        v_r = bm.verts.new(pt - normal * half_w)
        if prev_verts is not None:
            v0, v1 = prev_verts
            f = bm.faces.new([v0, v1, v_r, v_l])
            vc0 = (arc_len - seg_len) / 5.2
            vc1 = arc_len / 5.2
            for loop, uv in zip(f.loops, [(0.0, vc0), (1.0, vc0), (1.0, vc1), (0.0, vc1)]):
                loop[uv_layer].uv = uv
        prev_verts = (v_l, v_r)

    mesh = bpy.data.meshes.new("HeroRoad")
    bm.to_mesh(mesh)
    bm.free()
    road_obj = bpy.data.objects.new("HeroRoad", mesh)
    bpy.context.collection.objects.link(road_obj)
    assign_mat(road_obj, mat_asphalt)
    road_obj.parent = parent

    for side_sign, label in ((1.0, "North"), (-1.0, "South")):
        bm_c = bmesh.new()
        prev_ring = None
        for i in range(steps + 1):
            t = i / steps
            x = x_min + (x_max - x_min) * t
            y = road_center_y(x)
            dy = (road_center_y(x + 0.05) - road_center_y(x - 0.05)) / 0.10
            tangent = Vector((1.0, dy, 0.0)).normalized()
            normal = Vector((-tangent.y, tangent.x, 0.0))
            inner = Vector((x, y, 0.0)) + normal * (side_sign * half_w)
            outer = Vector((x, y, 0.0)) + normal * (side_sign * (half_w + curb_w))
            r = [
                bm_c.verts.new((inner.x, inner.y, 0.0)),
                bm_c.verts.new((inner.x, inner.y, z_curb)),
                bm_c.verts.new((outer.x, outer.y, z_curb)),
                bm_c.verts.new((outer.x, outer.y, 0.0)),
            ]
            if prev_ring is not None:
                for k in range(4):
                    nk = (k + 1) % 4
                    bm_c.faces.new([prev_ring[k], prev_ring[nk], r[nk], r[k]])
            prev_ring = r
        mc = bpy.data.meshes.new(f"RoadCurb_{label}")
        bm_c.to_mesh(mc)
        bm_c.free()
        co = bpy.data.objects.new(f"RoadCurb_{label}", mc)
        bpy.context.collection.objects.link(co)
        assign_mat(co, mat_curb)
        co.parent = parent


def build_tree(name: str, loc, scale: float, mat_trunk, mat_leaf, parent):
    grp = make_empty(name, loc=loc, parent=parent)
    make_cylinder(f"{name}_Trunk", 0.15 * scale, 1.85 * scale, loc=(0, 0, 0.92 * scale), vertices=10, mat=mat_trunk, parent=grp)
    make_sphere(f"{name}_Crown1", 0.92 * scale, scale=(1.0, 0.96, 0.92), loc=(0, 0, 2.35 * scale), segments=14, rings=10, mat=mat_leaf, parent=grp)
    make_sphere(f"{name}_Crown2", 0.68 * scale, scale=(1.0, 1.0, 0.88), loc=(0.50 * scale, 0.25 * scale, 2.02 * scale), segments=12, rings=8, mat=mat_leaf, parent=grp)
    make_sphere(f"{name}_Crown3", 0.62 * scale, scale=(1.0, 0.94, 0.90), loc=(-0.44 * scale, -0.22 * scale, 2.15 * scale), segments=12, rings=8, mat=mat_leaf, parent=grp)


def build_gabled_roof(name: str, width: float, depth: float, peak_h: float, z_base: float, overhang: float, mat_roof, mat_eave, parent):
    """Exact crisp gabled pitched roof — zero floating seams or dipping fascia bars!"""
    hx = width * 0.5 + overhang
    hy = depth * 0.5 + overhang
    thick = 0.20

    # Front (-Y) and Back (+Y) roof slopes computed cleanly from exact ridge (y=0, z=z_base+peak_h) to eaves (y=±hy, z=z_base)
    slope_len = math.hypot(hy, peak_h) + 0.08
    angle = math.atan2(peak_h, hy)

    for sign, label in ((-1.0, "Front"), (1.0, "Back")):
        # Normal points outward-up from slope; rotate around X so slope drops from ridge toward ±Y
        rot_x = sign * angle  # When sign=-1 (front), rotate -angle around X lifts +Y toward ridge -> wait: verify!
        # Point (0, y, 0) rotated by rot_x around X -> (0, y*cos(rot_x), y*sin(rot_x))
        # For Front slope (sign=-1): as y goes from 0 (ridge) toward -hy (front eave), z must DECREASE (sin(rot_x) > 0)!
        # So y = -t -> z = -t * sin(rot_x) < 0 when rot_x = +angle!
        make_box(
            f"{name}_Slope{label}",
            (hx * 2.0, slope_len, thick),
            loc=(0.0, sign * hy * 0.5, z_base + peak_h * 0.5 + thick * 0.35),
            rot=(-sign * angle, 0.0, 0.0),
            mat=mat_roof,
            bevel=0.025,
            parent=parent,
        )

    # Solid triangular gable wall inside exact roof slopes
    bm = bmesh.new()
    v0 = bm.verts.new((-width * 0.5, -depth * 0.5, z_base))
    v1 = bm.verts.new((-width * 0.5, depth * 0.5, z_base))
    v2 = bm.verts.new((-width * 0.5, 0.0, z_base + peak_h))
    v3 = bm.verts.new((width * 0.5, -depth * 0.5, z_base))
    v4 = bm.verts.new((width * 0.5, depth * 0.5, z_base))
    v5 = bm.verts.new((width * 0.5, 0.0, z_base + peak_h))
    bm.faces.new([v0, v2, v1])
    bm.faces.new([v3, v4, v5])
    bm.faces.new([v0, v3, v5, v2])
    bm.faces.new([v1, v2, v5, v4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f"{name}_GableCore")
    bm.to_mesh(mesh)
    bm.free()
    gable = bpy.data.objects.new(f"{name}_GableCore", mesh)
    bpy.context.collection.objects.link(gable)
    assign_mat(gable, mat_eave)
    gable.parent = parent

    make_box(f"{name}_Ridge", (hx * 2.04, 0.24, 0.16), loc=(0.0, 0.0, z_base + peak_h + 0.14), mat=mat_roof, bevel=0.03, parent=parent)


def build_townhouse(name: str, loc, size, wall_mat, roof_mat, glass_mat, frame_mat, awning_mat=None, parent=None):
    grp = make_empty(name, loc=loc, parent=parent)
    w, d, h = size
    make_box(f"{name}_Body", (w, d, h), loc=(0, 0, h * 0.5), mat=wall_mat, bevel=0.07, parent=grp)
    if awning_mat is not None:
        make_box(f"{name}_Parapet", (w + 0.28, d + 0.28, 0.36), loc=(0, 0, h + 0.12), mat=roof_mat, bevel=0.04, parent=grp)
        awning = make_box(
            f"{name}_Awning",
            (w * 0.86, 1.35, 0.10),
            loc=(0, -d * 0.5 - 0.56, 2.58),
            rot=(math.radians(24), 0, 0),
            mat=awning_mat,
            bevel=0.015,
            parent=grp,
        )
        bm = bmesh.new()
        bm.from_mesh(awning.data)
        uv_layer = bm.loops.layers.uv.new("UVMap")
        aw = w * 0.86
        for f in bm.faces:
            for l in f.loops:
                l[uv_layer].uv = ((l.vert.co.x + aw * 0.5) / aw, (l.vert.co.y + 0.675) / 1.35)
        bm.to_mesh(awning.data)
        bm.free()
        make_box(f"{name}_ShopGlass", (w * 0.72, 0.12, 1.85), loc=(0, -d * 0.5 - 0.02, 1.25), mat=glass_mat, bevel=0.015, parent=grp)
        make_box(f"{name}_ShopFrame", (w * 0.76, 0.14, 0.12), loc=(0, -d * 0.5 - 0.04, 2.20), mat=frame_mat, parent=grp)
    else:
        build_gabled_roof(f"{name}_Roof", w, d, 1.55, h, 0.28, roof_mat, wall_mat, grp)

    rows = 2 if h >= 5.2 else 1
    for r in range(rows):
        if awning_mat is not None and r == 0:
            continue
        wz = 1.65 if r == 0 else (h - 1.55)
        for sx in (-w * 0.26, w * 0.26):
            make_box(f"{name}_WinFrame_{r}_{sx}", (1.18, 0.14, 1.32), loc=(sx, -d * 0.5 - 0.03, wz), mat=frame_mat, bevel=0.02, parent=grp)
            make_box(f"{name}_WinGlass_{r}_{sx}", (0.98, 0.12, 1.12), loc=(sx, -d * 0.5 - 0.06, wz), mat=glass_mat, parent=grp)


def build_cloud(name: str, loc, scale: float, mat_cloud, parent):
    grp = make_empty(name, loc=loc, parent=parent)
    lobes = [
        ((0.0, 0.0, 0.0), 1.65, (1.28, 0.76, 0.72)),
        ((-1.45, 0.10, -0.22), 1.18, (1.12, 0.74, 0.68)),
        ((1.55, -0.08, -0.18), 1.24, (1.18, 0.72, 0.66)),
        ((-0.55, -0.12, 0.52), 1.05, (1.06, 0.72, 0.70)),
        ((0.68, 0.06, 0.44), 0.96, (1.04, 0.70, 0.68)),
    ]
    for i, (offset, rad, sc) in enumerate(lobes):
        make_sphere(
            f"{name}_Lobe_{i}",
            radius=rad * scale,
            scale=sc,
            loc=(offset[0] * scale, offset[1] * scale, offset[2] * scale),
            segments=14,
            rings=10,
            mat=mat_cloud,
            parent=grp,
        )


def build_neighborhood_world():
    clear_scene()
    root = make_empty("NeighborhoodWorldRoot")

    m_ground = make_pbr_mat("WorldGround", "#ECECE7", roughness=0.92)
    m_lawn = make_pbr_mat("WorldLawn", "#C8DAC2", roughness=0.94)
    m_asphalt = make_tex_mat("WorldRoadAsphalt", "road_asphalt.jpg", roughness=0.82, extension="REPEAT")
    m_curb = make_pbr_mat("WorldCurb", "#F3F4F6", roughness=0.68)
    m_ivory = make_pbr_mat("HouseIvory", "#F8F5EE", roughness=0.82)
    m_sand = make_pbr_mat("HouseSand", "#EDE6DA", roughness=0.84)
    m_mist = make_pbr_mat("HouseMist", "#E5ECF2", roughness=0.80)
    m_slate_roof = make_pbr_mat("HouseSlateRoof", "#2C3645", roughness=0.60)
    m_warm_roof = make_pbr_mat("HouseTerracotta", "#B8493A", roughness=0.66)
    m_door_navy = make_pbr_mat("DoorCoastalNavy", "#223246", roughness=0.42, coat=0.25)
    m_white = make_pbr_mat("ArchTrimWhite", "#FFFFFF", roughness=0.48)
    m_stone = make_pbr_mat("PorchStone", "#E2DFD7", roughness=0.78)
    m_mat_doormat = make_pbr_mat("DoormatCoir", "#8F6E50", roughness=0.95)
    m_brass = make_pbr_mat("BrushedBrass", "#D6AE60", roughness=0.24, metallic=0.88)
    m_sconce = make_pbr_mat("PorchSconceGlow", "#FFF2D2", roughness=0.15, emission_hex="#FFE7B3", emission_strength=2.2)
    m_glass = make_pbr_mat("ArchWindowGlass", "#335B82", roughness=0.04, metallic=0.32, coat=0.96, coat_roughness=0.02)
    m_pot = make_pbr_mat("TerracottaPot", "#BE6A48", roughness=0.72)
    m_trunk = make_pbr_mat("TreeTrunk", "#785C47", roughness=0.88)
    m_leaf_a = make_pbr_mat("TreeLeafA", "#56886C", roughness=0.84)
    m_leaf_b = make_pbr_mat("TreeLeafB", "#6B9E7E", roughness=0.84)
    m_pole = make_pbr_mat("StreetLampPole", "#333D4B", roughness=0.42, metallic=0.65)
    m_awning = make_tex_mat("ShopAwningStripes", "shop_awning.png", roughness=0.82, extension="REPEAT")
    m_cloud = make_pbr_mat("CloudSoftWhite", "#FBFDFE", roughness=0.95, emission_hex="#FFFFFF", emission_strength=0.18)

    make_box("GroundSlab", (140.0, 120.0, 0.2), loc=(10.0, 8.0, -0.10), mat=m_ground, parent=root)
    # Keep lawn pads strictly below the asphalt road surface (z_top = 0.025 < z_road = 0.08!)
    make_cylinder("LawnPadTown", 14.5, 0.04, loc=(0.0, 12.2, 0.005), vertices=32, mat=m_lawn, parent=root)
    make_cylinder("LawnPadHouse", 9.6, 0.04, loc=(28.0, 4.5, 0.005), vertices=32, mat=m_lawn, parent=root)

    build_curved_road(m_asphalt, m_curb, root)
    make_box("HouseWalkway", (1.95, 5.2, 0.08), loc=(28.0, -1.35, 0.045), mat=m_stone, parent=root)

    build_townhouse("Townhouse_West", (-8.8, 9.2, 0.0), (5.0, 4.4, 5.2), m_sand, m_slate_roof, m_glass, m_white, parent=root)
    build_townhouse("Townhouse_MidWest", (-2.6, 9.8, 0.0), (4.6, 4.2, 6.2), m_mist, m_slate_roof, m_glass, m_white, parent=root)
    build_townhouse("CornerShop_Hero", (4.6, 8.2, 0.0), (5.6, 4.6, 5.8), m_ivory, m_slate_roof, m_glass, m_white, awning_mat=m_awning, parent=root)
    build_townhouse("Townhouse_East", (11.2, 9.6, 0.0), (4.8, 4.4, 5.0), m_sand, m_warm_roof, m_glass, m_white, parent=root)
    build_townhouse("Townhouse_FarEast", (17.2, 10.2, 0.0), (4.6, 4.2, 6.0), m_ivory, m_slate_roof, m_glass, m_white, parent=root)

    tree_specs = [
        ("Tree_1", (-12.5, 5.6, 0.0), 1.05, m_leaf_a),
        ("Tree_2", (-5.8, 6.0, 0.0), 0.85, m_leaf_b),
        ("Tree_3", (1.0, 6.8, 0.0), 0.92, m_leaf_a),
        ("Tree_4", (8.2, 6.6, 0.0), 1.02, m_leaf_b),
        ("Tree_5", (14.4, 6.4, 0.0), 0.95, m_leaf_a),
        ("Tree_6", (22.4, 3.6, 0.0), 1.12, m_leaf_b),
        ("Tree_7", (33.8, 4.2, 0.0), 1.18, m_leaf_a),
        ("Tree_8", (22.2, 8.4, 0.0), 0.90, m_leaf_a),
    ]
    for tname, tloc, tscale, tleat in tree_specs:
        build_tree(tname, tloc, tscale, m_trunk, tleat, root)

    for lx in (-7.0, 1.5, 10.5):
        ly = road_center_y(lx) + 2.85
        make_cylinder(f"LampPole_{lx}", 0.06, 3.4, loc=(lx, ly, 1.70), vertices=10, mat=m_pole, parent=root)
        make_box(f"LampArm_{lx}", (0.12, 0.62, 0.08), loc=(lx, ly - 0.24, 3.35), mat=m_pole, parent=root)
        make_box(f"LampGlow_{lx}", (0.18, 0.24, 0.06), loc=(lx, ly - 0.44, 3.29), mat=m_sconce, parent=root)

    # HERO CUSTOMER HOUSE at (28.0, 4.4, 0.0), front facade facing straight -Y (glTF +Z)
    house = make_empty("CustomerHouse", loc=(28.0, 4.4, 0.0), parent=root)
    hw, hd, hh = 7.6, 5.6, 6.1

    make_box("HouseMainBody", (hw, hd, hh), loc=(0.0, 0.0, hh * 0.5), mat=m_ivory, bevel=0.07, parent=house)
    make_box("HouseFloorBand", (hw + 0.16, hd + 0.16, 0.18), loc=(0.0, 0.0, 3.12), mat=m_white, bevel=0.025, parent=house)

    # Stepped Limestone Porch (upper landing top surface at EXACT z = 0.36!)
    make_box("PorchLowerStep", (3.60, 2.25, 0.18), loc=(0.0, -hd * 0.5 - 1.05, 0.09), mat=m_stone, bevel=0.02, parent=house)
    make_box("PorchUpperStep", (3.30, 1.65, 0.18), loc=(0.0, -hd * 0.5 - 0.78, 0.27), mat=m_stone, bevel=0.02, parent=house)
    make_box("PorchDoormat", (1.35, 0.72, 0.032), loc=(0.0, -hd * 0.5 - 0.42, 0.376), mat=m_mat_doormat, bevel=0.008, parent=house)

    make_box("PorchCanopy", (3.40, 1.38, 0.14), loc=(0.0, -hd * 0.5 - 0.62, 2.86), mat=m_slate_roof, bevel=0.025, parent=house)
    make_box("PorchCanopyTrim", (3.44, 1.42, 0.06), loc=(0.0, -hd * 0.5 - 0.62, 2.78), mat=m_white, parent=house)

    # Sculpted Front Door
    make_box("DoorFrame", (1.42, 0.18, 2.38), loc=(0.0, -hd * 0.5 - 0.02, 1.54), mat=m_white, bevel=0.02, parent=house)
    make_box("DoorLeaf", (1.16, 0.12, 2.22), loc=(0.0, -hd * 0.5 - 0.06, 1.48), mat=m_door_navy, bevel=0.015, parent=house)
    for pz, ph in ((0.88, 0.68), (1.88, 0.78)):
        for px in (-0.26, 0.26):
            make_box(f"DoorPanel_{pz}_{px}", (0.36, 0.05, ph), loc=(px, -hd * 0.5 - 0.12, pz), mat=m_door_navy, bevel=0.01, parent=house)
    make_box("DoorKnobPlate", (0.07, 0.04, 0.22), loc=(0.42, -hd * 0.5 - 0.13, 1.34), mat=m_brass, parent=house)
    make_sphere("DoorKnob", 0.045, loc=(0.42, -hd * 0.5 - 0.185, 1.34), segments=14, rings=10, mat=m_brass, parent=house)
    make_box("SconceMount", (0.14, 0.14, 0.24), loc=(-0.98, -hd * 0.5 - 0.08, 1.98), mat=m_pole, parent=house)
    make_sphere("SconceBulb", 0.08, loc=(-0.98, -hd * 0.5 - 0.15, 2.02), segments=12, rings=10, mat=m_sconce, parent=house)

    # Terracotta planter with layered architectural olive leaves on dark stem
    make_cylinder("PorchPot", 0.24, 0.42, loc=(1.18, -hd * 0.5 - 0.46, 0.57), vertices=16, mat=m_pot, bevel=0.02, parent=house)
    make_cylinder("PotRim", 0.27, 0.07, loc=(1.18, -hd * 0.5 - 0.46, 0.77), vertices=16, mat=m_pot, bevel=0.015, parent=house)
    make_cylinder("PotStem", 0.035, 0.55, loc=(1.18, -hd * 0.5 - 0.46, 0.98), vertices=8, mat=m_trunk, parent=house)
    for idx, (ox, oy, oz, rad, mat_l) in enumerate([
        (0.0, 0.0, 1.28, 0.24, m_leaf_a),
        (-0.18, -0.06, 1.18, 0.17, m_leaf_b),
        (0.18, 0.05, 1.16, 0.18, m_leaf_a),
        (0.04, -0.14, 1.38, 0.14, m_leaf_b),
    ]):
        make_sphere(f"PotFoliage_{idx}", rad, scale=(1.05, 0.92, 0.85), loc=(1.18 + ox, -hd * 0.5 - 0.46 + oy, oz), segments=12, rings=8, mat=mat_l, parent=house)

    for sx in (-2.45, 2.45):
        make_box(f"LowWinFrame_{sx}", (1.32, 0.16, 1.48), loc=(sx, -hd * 0.5 - 0.02, 1.66), mat=m_white, bevel=0.02, parent=house)
        make_box(f"LowWinGlass_{sx}", (1.08, 0.14, 1.24), loc=(sx, -hd * 0.5 - 0.06, 1.66), mat=m_glass, parent=house)
        make_box(f"LowWinMullion_{sx}", (0.06, 0.16, 1.24), loc=(sx, -hd * 0.5 - 0.07, 1.66), mat=m_white, parent=house)

    # Upper Story Center Hero Window (HouseWindow)
    make_box("HouseWindowFrame", (1.96, 0.18, 1.72), loc=(0.0, -hd * 0.5 - 0.02, 4.48), mat=m_white, bevel=0.025, parent=house)
    make_box("HouseWindowSill", (2.18, 0.28, 0.14), loc=(0.0, -hd * 0.5 - 0.09, 3.60), mat=m_white, bevel=0.02, parent=house)
    make_box("HouseWindowGlass", (1.68, 0.14, 1.46), loc=(0.0, -hd * 0.5 - 0.07, 4.48), mat=m_glass, parent=house)
    make_box("HouseWindowMullionV", (0.07, 0.18, 1.46), loc=(0.0, -hd * 0.5 - 0.09, 4.48), mat=m_white, parent=house)
    make_box("HouseWindowMullionH", (1.68, 0.18, 0.07), loc=(0.0, -hd * 0.5 - 0.09, 4.48), mat=m_white, parent=house)
    for sx in (-2.45, 2.45):
        make_box(f"UpWinFrame_{sx}", (1.18, 0.16, 1.44), loc=(sx, -hd * 0.5 - 0.02, 4.50), mat=m_white, bevel=0.02, parent=house)
        make_box(f"UpWinGlass_{sx}", (0.94, 0.14, 1.20), loc=(sx, -hd * 0.5 - 0.06, 4.50), mat=m_glass, parent=house)

    build_gabled_roof("HouseRoof", hw, hd, 2.38, hh - 0.05, 0.56, m_slate_roof, m_ivory, house)
    make_box("HouseChimney", (0.72, 0.72, 1.65), loc=(2.45, 0.65, hh + 1.85), mat=m_ivory, bevel=0.03, parent=house)
    make_box("HouseChimneyCap", (0.86, 0.86, 0.16), loc=(2.45, 0.65, hh + 2.70), mat=m_slate_roof, bevel=0.025, parent=house)

    # Soft Sculpted 3D Clouds
    cloud_specs = [
        ("Cloud_1", (21.5, 16.0, 14.2), 1.05),
        ("Cloud_2", (30.5, 20.0, 16.8), 1.32),
        ("Cloud_3", (38.0, 14.5, 13.6), 0.96),
        ("Cloud_4", (12.0, 22.0, 15.8), 1.15),
        ("Cloud_5", (26.0, 24.0, 19.2), 1.45),
        ("Cloud_6", (44.0, 22.0, 17.5), 1.18),
    ]
    for cname, cloc, cscale in cloud_specs:
        build_cloud(cname, cloc, cscale, m_cloud, root)

    return export_glb("neighborhood-world.glb")


def write_manifest():
    def to_gltf(bx, by, bz):
        return [round(bx, 4), round(bz, 4), round(-by, 4)]

    manifest = {
        "truck": {
            "cargoFloorY": 0.86,
            "rearOpeningX": -2.26,
            "courierLocalPos": [-1.42, 0.86, 0.16],
            "heroParcelInTruckLocalPos": [-1.52, 0.86, -0.44],
            "rearDoorPosYName": "RearDoorPosY",
            "rearDoorNegYName": "RearDoorNegY",
            "wheelNames": ["WheelFL", "WheelFR", "WheelRL", "WheelRR"],
        },
        "house": {
            "center": to_gltf(28.0, 4.4, 0.0),
            "frontDoorCenter": to_gltf(28.0, 4.4 - 2.8 - 0.06, 1.48),
            "porchParcelSpot": to_gltf(27.58, 4.4 - 2.8 - 0.92, 0.36),
            "windowCenter": to_gltf(28.0, 4.4 - 2.8 - 0.06, 4.48),
            "roofPeak": to_gltf(28.0, 4.4, 8.43),
            "roofFrontEave": to_gltf(28.0, 4.4 - 3.36, 6.05),
        },
        "road": {
            "heroTruckPos": to_gltf(2.6, road_center_y(2.6), 0.08),
            "heroTruckYaw": round(math.atan2(
                (road_center_y(2.65) - road_center_y(2.55)) / 0.10,
                1.0,
            ), 4),
            "curveAmplitude": 1.9,
            "curveFreq": 0.14,
            "curvePhase": 2.0,
            "curveOffset": -0.5,
            "roadSurfaceY": 0.08,
        },
    }
    mpath = os.path.join(OUT_DIR, "scene_manifest.json")
    with open(mpath, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"Wrote {mpath}")


def main():
    sizes = {
        "bagoo-truck.glb": build_truck(),
        "bagoo-courier.glb": build_courier(),
        "bagoo-parcel.glb": build_parcel(),
        "neighborhood-world.glb": build_neighborhood_world(),
    }
    write_manifest()
    total = sum(sizes.values())
    print(f"TOTAL GLB SIZE: {total:.1f} KB ({total / 1024:.2f} MB)")


if __name__ == "__main__":
    main()
