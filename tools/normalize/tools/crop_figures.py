"""Crop the picture block of a blue-header page ("(See picture)" / figure on the right, text on the left) for the frame's right column.
usage: python -I tools/crop_figures.py <threadId> Q30.webp [Q31.webp ...]  -> work/assets/<threadId>/Qn.png (watermark whitened, trimmed)
The picture is the ink block to the right of the widest empty vertical gap (>= 120 px). Look at the result before building (rules/LAYOUT.md)."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from classify import ROOT, SRC  # noqa: E402


FORCE_V = '--v' in sys.argv  # picture is stacked between text rows, not at the right


def crop(thread, name):
    a = np.asarray(Image.open(SRC / thread / "images" / name).convert("RGB")).astype(int)
    full_red = (a[:, :, 0] > 140) & (a[:, :, 1] < 90) & (a[:, :, 2] < 90)
    top0 = 6 if (full_red.sum(axis=0) > 300).any() else 36  # red-divider pages have no blue header band: the table / picture can start right at the top
    body = a[top0:, :].copy()
    corner = body[-200:, -360:]; corner[corner.min(axis=2) >= 150] = 255  # source logo
    left = body[-200:, :320]  # FUOVERFLOW box bottom-left
    if not (left.min(axis=2) < 60).any():
        left[:] = 255
    body[body.min(axis=2) >= 235] = 255
    red = (body[:, :, 0] > 140) & (body[:, :, 1] < 90) & (body[:, :, 2] < 90)  # red-divider pages: the vertical divider line is not part of the picture
    for x in np.where(red.sum(axis=0) > 300)[0]:
        body[:, max(x - 2, 0):x + 3] = 255
    cols = np.where((body.min(axis=2) < 200).any(axis=0))[0]
    gaps = [(cols[i + 1] - cols[i], cols[i], cols[i + 1]) for i in range(len(cols) - 1) if cols[i + 1] - cols[i] >= 120]
    if FORCE_V:
        gaps = []
    if not gaps and not FORCE_V:  # tight layouts: the picture starts less than 120 px after the text column
        gaps = [(cols[i + 1] - cols[i], cols[i], cols[i + 1]) for i in range(len(cols) - 1) if cols[i + 1] - cols[i] >= 60]
    if not gaps:  # vertical layout (stem, options, picture, question line stacked): the picture is the tallest full-width row band
        rows = np.where((body.min(axis=2) < 200).any(axis=1))[0]
        bands, st, pv = [], rows[0], rows[0]
        for r in rows[1:]:
            if r - pv > 14:
                bands.append((st, pv)); st = r
            pv = r
        bands.append((st, pv))
        top, bot = max(bands, key=lambda b: b[1] - b[0])
        if bot - top < 120:
            return None, "no gap: no separate picture block"
        part = body[top:bot + 1]
        ys, xs = np.where(part.min(axis=2) < 200)
        pad = 10
        img = Image.fromarray(part[max(ys.min() - pad, 0):ys.max() + pad, max(xs.min() - pad, 0):xs.max() + pad].astype("uint8"))
        out = ROOT / "work" / "assets" / thread; out.mkdir(parents=True, exist_ok=True)
        img.save(out / (Path(name).stem + ".png"))
        return img.size, "vertical layout"
    _, _, x0 = max(gaps)
    part = body[:, x0:]
    ink = (part.min(axis=2) < 200).any(axis=1)
    rows = np.where(ink)[0]
    bands, st, pv = [], rows[0], rows[0]  # row bands separated by >= 14 empty rows; a caption under a picture is its own band
    for r in rows[1:]:
        if r - pv > 14:
            bands.append((st, pv)); st = r
        pv = r
    bands.append((st, pv))
    top, bot = max(bands, key=lambda b: b[1] - b[0])  # the picture / table is the tallest band, the caption text stays in the frame text
    part = part[top:bot + 1]
    ys, xs = np.where(part.min(axis=2) < 200)
    pad = 10
    box = (max(xs.min() - pad, 0), max(ys.min() - pad, 0), xs.max() + pad, ys.max() + pad)
    img = Image.fromarray(part[box[1]:box[3], box[0]:box[2]].astype("uint8"))
    out = ROOT / "work" / "assets" / thread; out.mkdir(parents=True, exist_ok=True)
    img.save(out / (Path(name).stem + ".png"))
    return img.size, f"x from {x0}"


if __name__ == "__main__":
    for n in [a for a in sys.argv[2:] if a != '--v']:
        print(n, *crop(sys.argv[1], n))
