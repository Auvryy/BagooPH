#!/usr/bin/env python3
"""
Render 5 studio EEVEE preview PNGs from the exported GLBs to visually audit
every hero asset (truck, open bay + courier, courier close-up, parcel, house + roof).
"""

import math
import os
import bpy
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
MODEL_DIR = os.path.join(REPO_ROOT, "public", "models", "seller-landing")
PREVIEW_DIR = "/home/andy/.gemini/antigravity-cli/brain/16309b2f-1128-46b5-9305-ff8d43c57143/scratch/blender-preview"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.76, 0.87, 0.96, 1.0)
        bg.inputs["Strength"].default_value = 0.95

    # Warm Sun Key
    sun_data = bpy.data.lights.new("SunKey", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.96, 0.90)
    sun = bpy.data.objects.new("SunKey", sun_data)
    sun.rotation_euler = (math.radians(48), math.radians(15), math.radians(32))
    bpy.context.collection.objects.link(sun)

    # Cool Soft Fill
    fill_data = bpy.data.lights.new("Fill", type="AREA")
    fill_data.energy = 120.0
    fill_data.size = 6.0
    fill_data.color = (0.85, 0.93, 1.0)
    fill = bpy.data.objects.new("Fill", fill_data)
    fill.location = (-6.0, -7.0, 5.0)
    look_at(fill, Vector((0, 0, 1.4)))
    bpy.context.collection.objects.link(fill)


def look_at(obj, target: Vector):
    direction = target - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def set_camera(loc, target, lens=38.0):
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = lens
    cam = bpy.data.objects.new("Cam", cam_data)
    cam.location = Vector(loc)
    look_at(cam, Vector(target))
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    return cam


def import_glb(name):
    path = os.path.join(MODEL_DIR, name)
    bpy.ops.import_scene.gltf(filepath=path)
    return list(bpy.context.selected_objects)


def add_floor(z=0.0):
    bpy.ops.mesh.primitive_plane_add(size=40.0, location=(0, 0, z))
    plane = bpy.context.active_object
    mat = bpy.data.materials.new("PreviewFloor")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.93, 0.94, 0.96, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.85
    plane.data.materials.append(mat)


def render(filename):
    bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, filename)
    bpy.ops.render.render(write_still=True)
    print(f"Rendered {filename}")


def main():
    # 1. Truck 3/4 view (showing side logo, cab, wheels)
    reset_scene()
    add_floor(0.0)
    import_glb("bagoo-truck.glb")
    set_camera((4.2, -7.2, 2.5), (0.1, 0.0, 1.45), lens=38)
    render("truck_3quarter.png")

    # 2. Truck open rear doors + courier thumbs up + hero parcel inside
    reset_scene()
    add_floor(0.0)
    import_glb("bagoo-truck.glb")
    for obj in bpy.data.objects:
        if obj.name == "RearDoorPosY":
            obj.rotation_mode = "XYZ"
            obj.rotation_euler.z = math.radians(-115)
        elif obj.name == "RearDoorNegY":
            obj.rotation_mode = "XYZ"
            obj.rotation_euler.z = math.radians(115)
    courier_objs = import_glb("bagoo-courier.glb")
    for o in courier_objs:
        if o.parent is None:
            o.location = Vector((-1.42, -0.16, 0.86))
    parcel_objs = import_glb("bagoo-parcel.glb")
    for o in parcel_objs:
        if o.parent is None:
            o.location = Vector((-1.52, 0.44, 0.86))
            o.rotation_euler.z = math.radians(-14)
    # Cargo interior light
    pl = bpy.data.lights.new("BayLight", type="POINT")
    pl.energy = 65.0
    pl.color = (1.0, 0.92, 0.80)
    plo = bpy.data.objects.new("BayLight", pl)
    plo.location = (-1.65, -0.15, 2.38)
    bpy.context.collection.objects.link(plo)
    set_camera((-5.6, -1.1, 1.95), (-1.45, -0.05, 1.62), lens=44)
    render("truck_open_courier.png")

    # 3. Courier close-up (face, cap, thumbs-up hand!)
    reset_scene()
    add_floor(0.0)
    import_glb("bagoo-courier.glb")
    set_camera((-2.25, -0.58, 1.32), (-0.08, -0.12, 1.22), lens=50)
    render("courier_closeup.png")

    # 4. Hero parcel close-up
    reset_scene()
    add_floor(0.0)
    import_glb("bagoo-parcel.glb")
    set_camera((0.88, -1.32, 0.80), (0.0, 0.0, 0.28), lens=48)
    render("parcel_closeup.png")

    # 5. Neighborhood + Customer House doorstep, window, gabled roof & clouds
    reset_scene()
    import_glb("neighborhood-world.glb")
    parcel_objs = import_glb("bagoo-parcel.glb")
    for o in parcel_objs:
        if o.parent is None:
            o.location = Vector((27.58, 0.68, 0.36))
            o.rotation_mode = "XYZ"
            o.rotation_euler.z = math.radians(16)
    set_camera((24.6, -7.8, 3.0), (28.0, 4.4, 3.3), lens=28)
    render("house_doorstep_and_roof.png")

    # 6. Hero neighborhood & winding road with striped-awning corner shop + truck
    reset_scene()
    import_glb("neighborhood-world.glb")
    truck_objs = import_glb("bagoo-truck.glb")
    for o in truck_objs:
        if o.parent is None:
            o.location = Vector((2.6, 0.64, 0.08))
            o.rotation_mode = "XYZ"
            o.rotation_euler.z = math.radians(12)
    set_camera((-2.2, -13.5, 4.2), (3.8, 4.0, 1.8), lens=30)
    render("hero_neighborhood.png")


if __name__ == "__main__":
    main()
