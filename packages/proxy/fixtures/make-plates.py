#!/usr/bin/env python3
"""Synthetic nameplates for the OCR probe (execution plan Sprint 6.1).

    python3 packages/proxy/fixtures/make-plates.py <outdir>

Writes ten JPEGs plus the `expected.json` that `pnpm ocr:eval` reads. Every code is a
**legal code of a curated family**, so each read is scored through that family's real
grammar — a plate is only worth reading if "correct" means what the resolver means by it.

What this set is for, and what it is not for:

  - It is a *contract probe*. Ground truth is exact by construction, and each plate isolates
    one variable (glare, occlusion, low contrast, an ambiguous glyph pair, a busy plate), so
    a failure names its own cause. That makes it a regression fixture the repo can re-run.
  - It is **not** the Sprint 6.1 read rate. These are rendered glyphs, not a photograph of
    stamped metal under a shop light: no depth, no specular metal, no lens, no focus falloff,
    and my idea of "hard" is not the bench's. A rate measured here will read high and must
    never be quoted as the exit number. Ten real photographs still stand.

Degradations are applied to a clean render, so `expected.json` cannot drift from the image.
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

W, H = 1500, 760
MONO_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
SANS_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

font = lambda path, size: ImageFont.truetype(path, size)


def base_plate(mfr, code, lines, *, engraved=False, seed=0):
    """A plate on a component body: dark background, metal plate, screws, stamped text."""
    rnd = random.Random(seed)
    img = Image.new("RGB", (W, H), (38, 40, 44))
    d = ImageDraw.Draw(img)

    # The component body behind the plate: banded casting, slightly uneven.
    for y in range(0, H, 4):
        v = 44 + int(14 * math.sin(y / 37.0)) + rnd.randint(-3, 3)
        d.rectangle([0, y, W, y + 4], fill=(v, v + 2, v + 5))

    px0, py0, px1, py1 = 110, 110, W - 110, H - 110
    plate_bg = (196, 198, 201) if not engraved else (150, 152, 156)
    d.rounded_rectangle([px0, py0, px1, py1], radius=18, fill=plate_bg, outline=(96, 98, 102), width=4)

    # Brushed-metal streaks, then a light gradient across the plate.
    for _ in range(900):
        x = rnd.randint(px0, px1)
        y = rnd.randint(py0, py1)
        ln = rnd.randint(20, 90)
        sh = rnd.randint(-10, 10)
        d.line([x, y, x + ln, y], fill=tuple(max(0, min(255, c + sh)) for c in plate_bg), width=1)
    grad = Image.new("L", (W, H))
    gd = ImageDraw.Draw(grad)
    for x in range(px0, px1):
        gd.line([x, py0, x, py1], fill=int(120 + 70 * (x - px0) / (px1 - px0)))
    img = Image.composite(ImageEnhance.Brightness(img).enhance(1.12), img, grad.point(lambda v: v // 2))
    d = ImageDraw.Draw(img)

    for cx, cy in [(px0 + 40, py0 + 40), (px1 - 40, py0 + 40), (px0 + 40, py1 - 40), (px1 - 40, py1 - 40)]:
        d.ellipse([cx - 17, cy - 17, cx + 17, cy + 17], fill=(120, 122, 126), outline=(70, 72, 76), width=3)
        d.line([cx - 10, cy, cx + 10, cy], fill=(70, 72, 76), width=4)

    ink = (28, 30, 34) if not engraved else (118, 120, 124)
    d.text((px0 + 90, py0 + 42), mfr, font=font(SANS_BOLD, 46), fill=ink)
    d.line([px0 + 90, py0 + 104, px1 - 90, py0 + 104], fill=ink, width=3)

    d.text((px0 + 90, py0 + 132), "MODEL", font=font(SANS, 30), fill=ink)
    d.text((px0 + 230, py0 + 122), code, font=font(MONO_BOLD, 54), fill=ink)

    y = py0 + 216
    for label, value in lines:
        d.text((px0 + 90, y), label, font=font(SANS, 27), fill=ink)
        d.text((px0 + 230, y), value, font=font(MONO, 30), fill=ink)
        y += 52
    return img


def glare(img, cx, cy, rx, ry, strength=190):
    """A specular band, as a phone flash on a polished plate."""
    layer = Image.new("L", img.size, 0)
    ImageDraw.Draw(layer).ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=strength)
    layer = layer.filter(ImageFilter.GaussianBlur(58))
    return Image.composite(Image.new("RGB", img.size, (255, 255, 255)), img, layer)


def smear(img, boxes, colour=(58, 44, 30), blur=4, halo=26):
    """Oil, grease, or paint across part of the code.

    The core is fully opaque: a smear you can still read through tests nothing, because the
    right answer for an occluded character is "?" and a legible one has no reason to produce
    it. Only the halo is translucent, which is what gives the edge its wiped look.
    """
    out = img.convert("RGBA")
    spread = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(spread)
    for x0, y0, x1, y1 in boxes:
        sd.ellipse([x0 - halo, y0 - halo, x1 + halo, y1 + halo], fill=colour + (150,))
    out.alpha_composite(spread.filter(ImageFilter.GaussianBlur(halo)))

    core = Image.new("RGBA", img.size, (0, 0, 0, 0))
    cd = ImageDraw.Draw(core)
    for box in boxes:
        cd.ellipse(box, fill=colour + (255,))
    out.alpha_composite(core.filter(ImageFilter.GaussianBlur(blur)))
    return out.convert("RGB")


def oblique(img, lean=0.16, tilt=0.05):
    """Photographed from the side, as anyone kneeling by a machine would."""
    w, h = img.size
    dx, dy = int(w * lean), int(h * tilt)
    quad = (dx, dy, 0, h - dy, w, h, w - dx, 0)  # nw, sw, se, ne in the source
    return img.transform((w, h), Image.QUAD, quad, resample=Image.BICUBIC)


def noisy(img, sigma=26, blur=0.0, brightness=1.0):
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    if brightness != 1.0:
        img = ImageEnhance.Brightness(img).enhance(brightness)
    return ImageChops.add(img, Image.effect_noise(img.size, sigma).convert("RGB"), scale=1.6, offset=-24)


def worn(img, code, seed=7, bites=900):
    """Corrosion on the stamping itself: strokes lose pixels and shapes converge.

    Bites are confined to the code's own bounding box — pitting a clear patch of plate beside
    the text would be a tell, and would degrade nothing that has to be read.
    """
    rnd = random.Random(seed)
    d = ImageDraw.Draw(img)
    x0, y0 = 110 + 230, 110 + 122
    box = d.textbbox((x0, y0), code, font=font(MONO_BOLD, 54))
    for _ in range(bites):
        x = rnd.randint(box[0] - 6, box[2] + 6)
        y = rnd.randint(box[1] - 6, box[3] + 6)
        r = rnd.choice([2, 2, 3, 4])
        d.ellipse([x, y, x + r, y + r], fill=(178, 180, 184))
    return img.filter(ImageFilter.GaussianBlur(0.7))


# Every code below is legal in the family named beside it (verified with `pnpm decode`).
PLATES = []


def add(name, familyId, code, note, img):
    PLATES.append({"file": name, "familyId": familyId, "code": code, "note": note, "img": img})


def build():
    # 1 — the ceiling. Straight on, clean, sharp.
    add("01-clean.jpg", "rexroth-a10vso-31", "A10VSO45DFR/31R-VSA12N00", "clean render, straight on — the ceiling",
        base_plate("BOSCH REXROTH", "A10VSO45DFR/31R-VSA12N00",
                   [("S/N", "8412 0077 31"), ("MAT.", "R910909921"), ("MFD", "2019-04")], seed=1))

    # 2 — angle only.
    add("02-oblique.jpg", "rexroth-a10vso-31", "A10VSO100DFR1/31R-VSA12KB4", "photographed from ~25° off axis",
        oblique(base_plate("BOSCH REXROTH", "A10VSO100DFR1/31R-VSA12KB4",
                           [("S/N", "9330 1184 02"), ("MAT.", "R910945231")], seed=2)))

    # 3 — engraved, not inked: the commonest hard plate.
    add("03-lowcontrast.jpg", "danfoss-charlynn-2000-005", "104-1001-005", "engraved, no ink — very low contrast",
        noisy(base_plate("EATON CHAR-LYNN", "104-1001-005",
                         [("SERIAL", "K2244 0918"), ("DISP", "9.6 CU IN/R")], engraved=True, seed=3), sigma=14))

    # 4 — a flash band straight across the code.
    add("04-glare.jpg", "vickers-vq-20", "25VQ21A1A20", "phone flash across the middle of the code",
        glare(base_plate("VICKERS", "25VQ21A1A20",
                         [("S/N", "R 4471 2"), ("DESIGN", "20")], seed=4), 760, 268, 400, 92))

    # 5 — grease over two characters. The read must hole them, not guess them.
    add("05-grease.jpg", "vickers-vq-20", "26VQ14C11B20L", "grease over two characters — must come back as ?",
        smear(base_plate("VICKERS", "26VQ14C11B20L",
                         [("S/N", "R 5518 9"), ("DESIGN", "20")], seed=5),
              [(566, 216, 668, 318), (608, 198, 700, 300)]))

    # 6 — paint overspray hiding a whole group.
    add("06-paint.jpg", "rexroth-4we-6x", "4WE 6 D6X/EG24N9K4", "paint overspray across the tail of the code",
        smear(base_plate("BOSCH REXROTH", "4WE 6 D6X/EG24N9K4",
                         [("S/N", "0811 4402"), ("MAT.", "R900561270")], seed=6),
              [(700, 208, 940, 318)], colour=(206, 176, 92), blur=3, halo=14))

    # 7 — corrosion on a code full of 0/O, 1/I, 5/S, 8/B decisions.
    add("07-worn.jpg", "danfoss-charlynn-2000-005", "104-1044-005", "corroded stamping; 0/O and 1/I decisions",
        worn(base_plate("EATON CHAR-LYNN", "104-1044-005",
                        [("SERIAL", "B8005 1108"), ("DISP", "19.2 CU IN/R")], engraved=True, seed=7), "104-1044-005"))

    # 8 — a busy plate: the serial must not be folded into the code.
    add("08-busy.jpg", "vickers-vq-20", "F3-30VQ17B1C20", "busy plate — serial, date, pressure must stay out of the code",
        base_plate("VICKERS  ·  DANFOSS POWER SOLUTIONS", "F3-30VQ17B1C20",
                   [("SERIAL NO.", "J1899 0455 B"), ("DATE", "07/21"), ("MAX PRESS.", "3000 PSI"), ("PATENT", "US 4,247,269")], seed=8))

    # 9 — the plate is mounted sideways on the housing.
    add("09-rotated.jpg", "rexroth-4we-6x", "4WE 6 E6X/EG24N9K4/62", "plate mounted sideways; photographed upright",
        base_plate("BOSCH REXROTH", "4WE 6 E6X/EG24N9K4/62",
                   [("S/N", "0811 9931"), ("MAT.", "R900915095")], seed=9).rotate(90, expand=True))

    # 10 — under the machine: dark, hand-held, out of focus.
    add("10-lowlight.jpg", "rexroth-a10vso-31", "A10VSO45DFR/31R-VSA12N00", "dark, hand-held, slightly out of focus",
        noisy(oblique(base_plate("BOSCH REXROTH", "A10VSO45DFR/31R-VSA12N00",
                                 [("S/N", "8412 0077 31"), ("MAT.", "R910909921")], seed=10), lean=0.10, tilt=0.03),
              sigma=34, blur=2.4, brightness=0.42))


def main(outdir):
    out = Path(outdir)
    out.mkdir(parents=True, exist_ok=True)
    build()
    for p in PLATES:
        p["img"].convert("RGB").save(out / p["file"], "JPEG", quality=78)
        print(f"  {p['file']}  {p['code']}")
    (out / "expected.json").write_text(
        json.dumps({"photos": [{k: p[k] for k in ("file", "familyId", "code", "note")} for p in PLATES]}, indent=2) + "\n"
    )
    print(f"\n{len(PLATES)} plates + expected.json → {out}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(2)
    main(sys.argv[1])
