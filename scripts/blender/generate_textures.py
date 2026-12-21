#!/usr/bin/env python3
"""Generate crisp brand, parcel, road, and architectural textures for BagooPH 3D landing assets."""

import os
import subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(os.path.dirname(__file__), "textures")
LOGO_SVG = os.path.join(REPO_ROOT, "public", "bagoo.svg")

BRAND_RED = (224, 13, 66)        # #E00D42
BRAND_DARK = (194, 8, 54)        # #C20836
WHITE_SATIN = (249, 249, 251)    # #F9F9FB
KRAFT_BASE = (212, 165, 121)     # #D4A579
CHARCOAL = (24, 28, 36)          # #181C24
SLATE_ROAD = (56, 65, 82)        # #384152


def load_font(size: int, bold: bool = True):
    candidates = (
        [
            "/usr/share/fonts/liberation/LiberationSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
            "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/noto/NotoSans-Bold.ttf",
        ]
        if bold
        else [
            "/usr/share/fonts/liberation/LiberationSans-Regular.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
            "/usr/share/fonts/TTF/DejaVuSans.ttf",
            "/usr/share/fonts/noto/NotoSans-Regular.ttf",
        ]
    )
    for path in candidates:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def rasterize_logo(size_px: int) -> Image.Image:
    tmp_path = os.path.join(OUT_DIR, f"_bagoo_mark_{size_px}.png")
    subprocess.run(
        [
            "magick",
            "-background",
            "none",
            "-density",
            "512",
            LOGO_SVG,
            "-resize",
            f"{size_px}x{size_px}",
            tmp_path,
        ],
        check=True,
    )
    img = Image.open(tmp_path).convert("RGBA")
    os.remove(tmp_path)
    return img


def round_corners_mask(size: tuple[int, int], radius: int) -> Image.Image:
    mask = Image.new("L", size, 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return mask


def make_kraft_canvas(w: int, h: int, seed: int = 42) -> Image.Image:
    rng = np.random.default_rng(seed)
    base = np.zeros((h, w, 3), dtype=np.float32)
    base[:, :, 0] = KRAFT_BASE[0]
    base[:, :, 1] = KRAFT_BASE[1]
    base[:, :, 2] = KRAFT_BASE[2]

    # Subtle horizontal corrugation flutes
    y = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    flutes = np.sin(y * np.pi * 120.0) * 2.2

    # Fine tactile paper grain
    noise = rng.normal(0.0, 5.2, (h, w, 1)).astype(np.float32)
    # Soft fiber streaks
    fibers = rng.normal(0.0, 1.0, (h, w // 8)).astype(np.float32)
    fibers_img = Image.fromarray(np.clip(fibers * 20 + 128, 0, 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)
    fibers_arr = (np.asarray(fibers_img, dtype=np.float32) - 128.0)[:, :, None] * 0.22

    # Gentle edge shading for sculptural box warmth
    x = np.linspace(-1, 1, w, dtype=np.float32)[None, :]
    yn = np.linspace(-1, 1, h, dtype=np.float32)[:, None]
    vig = -((x ** 2 + yn ** 2) * 8.0)[:, :, None]

    arr = np.clip(base + flutes[:, :, None] + noise + fibers_arr + vig, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB")


def build_logo_panel():
    w, h = 1024, 1024
    # Match exact truck cargo white (#F7F8FA) with zero outer hairline border so logo sits painted seamlessly
    img = Image.new("RGB", (w, h), (247, 248, 250))

    # Crisp centered BagooPH rounded square logo mark
    mark_size = 420
    mark = rasterize_logo(mark_size)
    mask = round_corners_mask((mark_size, mark_size), radius=76)
    mx = (w - mark_size) // 2
    my = (h - mark_size) // 2 - 42

    # Subtle soft drop shadow under the red mark so it pops cleanly in 3D
    shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    s_draw = ImageDraw.Draw(shadow)
    s_draw.rounded_rectangle([mx + 8, my + 16, mx + mark_size + 8, my + mark_size + 16], radius=76, fill=(224, 13, 66, 38))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    img = Image.alpha_composite(img.convert("RGBA"), shadow)

    img.paste(mark, (mx, my), mask)

    # Clean typographic wordmark beneath emblem
    draw = ImageDraw.Draw(img)
    f_word = load_font(86, bold=True)
    text_b = "BAGOO"
    text_p = "PH"
    bw = draw.textbbox((0, 0), text_b, font=f_word)[2]
    pw = draw.textbbox((0, 0), text_p, font=f_word)[2]
    total_w = bw + pw
    tx = (w - total_w) // 2
    ty = my + mark_size + 44
    draw.text((tx, ty), text_b, fill=CHARCOAL, font=f_word)
    draw.text((tx + bw, ty), text_p, fill=BRAND_RED, font=f_word)

    # Minimal hairline subtitle
    f_sub = load_font(28, bold=False)
    sub = "SELLER LOGISTICS"
    sw = draw.textbbox((0, 0), sub, font=f_sub)[2]
    draw.text(((w - sw) // 2, ty + 104), sub, fill=(108, 114, 128), font=f_sub)

    img.convert("RGB").save(os.path.join(OUT_DIR, "bagoo_logo_panel.png"), optimize=True)


def build_parcel_side():
    w, h = 1024, 1024
    img = make_kraft_canvas(w, h, seed=101)
    draw = ImageDraw.Draw(img)

    # Top Bagoo Crimson sealing tape wrapping onto the side
    tape_h = 92
    draw.rectangle([0, 0, w, tape_h], fill=BRAND_RED)
    draw.rectangle([0, tape_h - 8, w, tape_h], fill=BRAND_DARK)
    # Minimal white chevron/dashes on tape
    f_tape = load_font(28, bold=True)
    tape_text = "BAGOOPH  •  HANDLE WITH CARE  •  BAGOOPH  •  VERIFIED CUSTODY"
    draw.text((34, 30), tape_text, fill=(255, 244, 246), font=f_tape)

    # Subtle bottom crease shadow
    draw.rectangle([0, h - 18, w, h], fill=(170, 124, 84))

    # Crisp centered BagooPH emblem stamp (slightly inset rounded mark)
    mark_size = 240
    mark = rasterize_logo(mark_size)
    mask = round_corners_mask((mark_size, mark_size), radius=42)
    img_rgba = img.convert("RGBA")
    mx = 92
    my = 220
    img_rgba.paste(mark, (mx, my), mask)

    draw = ImageDraw.Draw(img_rgba)
    f_big = load_font(92, bold=True)
    draw.text((mx + mark_size + 38, my + 24), "BAGOO", fill=(62, 34, 22), font=f_big)
    draw.text((mx + mark_size + 38, my + 122), "PH", fill=BRAND_RED, font=f_big)

    # Minimal crisp ink line divider
    draw.rectangle([mx, my + mark_size + 52, w - 92, my + mark_size + 56], fill=(95, 58, 36, 110))

    # Authentic white thermal A6-style waybill sticker decal in bottom half
    wx0, wy0, wx1, wy1 = 440, 560, 932, 916
    # Sticker shadow
    draw.rounded_rectangle([wx0 + 4, wy0 + 8, wx1 + 4, wy1 + 8], radius=16, fill=(85, 54, 30, 65))
    draw.rounded_rectangle([wx0, wy0, wx1, wy1], radius=16, fill=(252, 252, 253), outline=(218, 222, 230), width=3)

    # Waybill top header bar
    draw.rounded_rectangle([wx0 + 18, wy0 + 18, wx1 - 18, wy0 + 68], radius=8, fill=CHARCOAL)
    f_wb_h = load_font(26, bold=True)
    draw.text((wx0 + 34, wy0 + 28), "BAGOOPH WAYBILL", fill=(255, 255, 255), font=f_wb_h)
    draw.text((wx1 - 134, wy0 + 28), "BGO-PH", fill=(255, 112, 146), font=f_wb_h)

    # Waybill meta lines
    f_wb_s = load_font(20, bold=False)
    f_wb_b = load_font(24, bold=True)
    draw.text((wx0 + 24, wy0 + 86), "ROUTE", fill=(100, 116, 139), font=f_wb_s)
    draw.text((wx0 + 24, wy0 + 112), "BAYAN HUB  ->  DOORSTEP", fill=CHARCOAL, font=f_wb_b)
    draw.line([(wx0 + 20, wy0 + 152), (wx1 - 20, wy0 + 152)], fill=(220, 224, 230), width=2)

    draw.text((wx0 + 24, wy0 + 166), "PARCEL CUSTODY", fill=(100, 116, 139), font=f_wb_s)
    draw.text((wx1 - 166, wy0 + 166), "VERIFIED SCAN", fill=BRAND_RED, font=load_font(18, bold=True))

    # Crisp CODE-128 style barcode bars
    rng = np.random.default_rng(77)
    bx = wx0 + 28
    by0, by1 = wy0 + 208, wy1 - 50
    while bx < wx1 - 36:
        bar_w = int(rng.choice([3, 5, 7, 10]))
        gap_w = int(rng.choice([3, 5, 6]))
        if bx + bar_w < wx1 - 32:
            draw.rectangle([bx, by0, bx + bar_w, by1], fill=CHARCOAL)
        bx += bar_w + gap_w

    f_code = load_font(20, bold=True)
    draw.text((wx0 + 118, wy1 - 38), "BGO - 2026 - 0942 - PH", fill=(51, 65, 85), font=f_code)

    # Subtle handling badges on bottom left (clean geometric icons, zero emojis)
    ix = 96
    iy = 684
    for label in ("THIS SIDE UP", "KEEP DRY"):
        draw.rounded_rectangle([ix, iy, ix + 132, iy + 132], radius=12, outline=(74, 42, 24), width=6)
        if label == "THIS SIDE UP":
            # Two crisp upward arrows
            for ax in (ix + 42, ix + 90):
                draw.line([(ax, iy + 92), (ax, iy + 36)], fill=(74, 42, 24), width=7)
                draw.polygon([(ax, iy + 26), (ax - 13, iy + 48), (ax + 13, iy + 48)], fill=(74, 42, 24))
            draw.line([(ix + 24, iy + 104), (ix + 108, iy + 104)], fill=(74, 42, 24), width=7)
        else:
            # Minimal umbrella arc
            draw.pieslice([ix + 28, iy + 28, ix + 104, iy + 104], 180, 360, fill=(74, 42, 24))
            draw.line([(ix + 66, iy + 64), (ix + 66, iy + 100)], fill=(74, 42, 24), width=7)
            draw.arc([ix + 48, iy + 86, ix + 68, iy + 108], 0, 180, fill=(74, 42, 24), width=6)
        ix += 156

    img_rgba.convert("RGB").save(os.path.join(OUT_DIR, "bagoo_parcel_side.jpg"), format="JPEG", quality=88, optimize=True)


def build_parcel_top():
    w, h = 1024, 1024
    img = make_kraft_canvas(w, h, seed=202)
    draw = ImageDraw.Draw(img)

    # Subtle flap center seam
    draw.line([(0, h // 2), (w, h // 2)], fill=(140, 96, 62), width=6)

    # Crisp Bagoo Crimson packing tape across center seam
    th = 160
    y0 = (h - th) // 2
    draw.rectangle([0, y0, w, y0 + th], fill=BRAND_RED)
    draw.rectangle([0, y0, w, y0 + 6], fill=BRAND_DARK)
    draw.rectangle([0, y0 + th - 6, w, y0 + th], fill=BRAND_DARK)

    f_t = load_font(44, bold=True)
    text = "BAGOOPH  •  BAGOOPH"
    tw = draw.textbbox((0, 0), text, font=f_t)[2]
    draw.text(((w - tw) // 2, (h - 48) // 2), text, fill=(255, 246, 248), font=f_t)

    # Side flap border trim
    draw.rectangle([0, 0, w - 1, h - 1], outline=(168, 122, 82), width=10)
    img.save(os.path.join(OUT_DIR, "bagoo_parcel_top.jpg"), format="JPEG", quality=88, optimize=True)


def build_road_asphalt():
    w, h = 1024, 1024
    rng = np.random.default_rng(303)
    base = np.zeros((h, w, 3), dtype=np.float32)
    base[:, :, 0] = SLATE_ROAD[0]
    base[:, :, 1] = SLATE_ROAD[1]
    base[:, :, 2] = SLATE_ROAD[2]

    grain = rng.normal(0.0, 5.5, (h, w, 1)).astype(np.float32)
    speck = rng.choice([0.0, 1.0], size=(h, w, 1), p=[0.96, 0.04]) * rng.uniform(-14, 14, size=(h, w, 1))
    arr = np.clip(base + grain + speck, 0, 255).astype(np.uint8)
    img = Image.fromarray(arr, mode="RGB")
    draw = ImageDraw.Draw(img)

    # U runs across road width (0..w), V runs along road length (0..h, tiled)
    # Outer white lane shoulders
    draw.rectangle([48, 0, 76, h], fill=(238, 242, 246))
    draw.rectangle([w - 76, 0, w - 48, h], fill=(238, 242, 246))

    # Subtle Bagoo Crimson route guide pinstripe just inside shoulders
    draw.rectangle([88, 0, 106, h], fill=BRAND_RED)
    draw.rectangle([w - 106, 0, w - 88, h], fill=BRAND_RED)

    # Crisp dashed white center line (seamless repeat across V=0..h)
    dash_count = 4
    step = h // dash_count
    dash_len = int(step * 0.54)
    for i in range(dash_count):
        y0 = i * step + 24
        draw.rounded_rectangle([w // 2 - 14, y0, w // 2 + 14, y0 + dash_len], radius=6, fill=(246, 248, 252))

    img.save(os.path.join(OUT_DIR, "road_asphalt.jpg"), format="JPEG", quality=84, optimize=True)


def build_shop_awning():
    w, h = 512, 512
    img = Image.new("RGB", (w, h), (248, 246, 242))
    draw = ImageDraw.Draw(img)
    stripes = 8
    sw = w // stripes
    for i in range(stripes):
        color = BRAND_RED if i % 2 == 0 else (250, 248, 244)
        draw.rectangle([i * sw, 0, (i + 1) * sw, h], fill=color)
    # Subtle woven bottom trim
    draw.rectangle([0, h - 22, w, h], fill=(168, 12, 50))
    img.save(os.path.join(OUT_DIR, "shop_awning.png"), optimize=True)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    build_logo_panel()
    build_parcel_side()
    build_parcel_top()
    build_road_asphalt()
    build_shop_awning()
    for fn in sorted(os.listdir(OUT_DIR)):
        p = os.path.join(OUT_DIR, fn)
        print(f"Generated {fn}: {os.path.getsize(p):,} bytes")


if __name__ == "__main__":
    main()
