"""Contact sheets for screenshot-type pages (Kizspy / fuoverflow window shots, bare text pages): the text area is cut out and enlarged 2x.
usage: python -I tools/make_sheets_shot.py <thread> <kind> [per_sheet=3]
kind: kizspy (white panel at x>=85, y>=60, chrome around), cyan (same panel in a cyan window), bare (plain text page, logo bottom-right), java (fuoverflow quiz shot)
-> work/sheets/<thread>/S01.png ... + index.json ; the crops also go to work/crops/<thread>/Qn.png (used again to compare)."""
import json, re, sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parents[1] / "backend" / "storage" / "exams"
FONT = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 24)
MAXH = 420
BOX = {"kizspy": (86, 66, 1850, 700), "cyan": (92, 80, 1840, 700), "bare": (0, 0, None, -130), "java": (0, 0, None, None)}


def crop_text(path, kind):
    a = np.asarray(Image.open(path).convert("RGB")).astype(int)
    h, w, _ = a.shape
    x0, y0, x1, y1 = BOX[kind]
    x1 = w if x1 is None else min(x1, w)
    y1 = h if y1 is None else (h + y1 if y1 < 0 else min(y1, h))
    sub = a[y0:y1, x0:x1]
    luma = sub[..., 0] * 0.299 + sub[..., 1] * 0.587 + sub[..., 2] * 0.114
    sat = sub.max(axis=2) - sub.min(axis=2)
    ink = (luma < 150) & ((sat < 70) | (luma < 70))  # dark grey / black text; cyan, yellow, pale blue chrome are not ink
    ink[:, ink.mean(axis=0) > 0.25] = False  # window borders
    ink[ink.mean(axis=1) > 0.25, :] = False
    rows = np.where(ink.sum(axis=1) >= 2)[0]
    if not len(rows):
        return Image.fromarray(sub.astype(np.uint8))
    ink[rows[0] + MAXH:] = False  # only the question block under the first text line
    ys, xs = np.where(ink)
    b = (max(xs.min() - 8, 0), max(ys.min() - 8, 0), xs.max() + 10, ys.max() + 10)
    im = Image.fromarray(sub[b[1]:b[3], b[0]:b[2]].astype(np.uint8))
    k = min(2.0, 1880 / im.width)
    return im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)


def main():
    t, kind = sys.argv[1], sys.argv[2]
    per = int(sys.argv[3]) if len(sys.argv) > 3 else 3
    files = sorted((SRC / t / "images").glob("Q*.webp"), key=lambda p: int(re.match(r"Q(\d+)", p.stem).group(1)))
    out = ROOT / "work" / "sheets" / t
    cr = ROOT / "work" / "crops" / t
    out.mkdir(parents=True, exist_ok=True)
    cr.mkdir(parents=True, exist_ok=True)
    blocks = []
    for f in files:
        im = crop_text(f, kind)
        im.save(cr / (f.stem + ".png"))
        blk = Image.new("RGB", (im.width, im.height + 34), "white")
        ImageDraw.Draw(blk).text((2, 4), f.name, font=FONT, fill=(200, 0, 0))
        blk.paste(im, (0, 34))
        blocks.append((f.name, blk))
    index, n = {}, 0
    page, names, h = [], [], 0
    for name, blk in blocks + [(None, None)]:
        if blk is None or len(page) == per or (page and h + blk.height > 2400):
            if page:
                n += 1
                S = Image.new("RGB", (max(b.width for b in page) + 10, h + 14 * len(page)), "white")
                y = 0
                for b in page:
                    S.paste(b, (0, y)); y += b.height + 14
                    ImageDraw.Draw(S).line((0, y - 7, S.width, y - 7), fill=(150, 150, 150))
                S.save(out / f"S{n:02d}.png"); index[f"S{n:02d}.png"] = names
            page, names, h = [], [], 0
        if blk is not None:
            page.append(blk); names.append(name); h += blk.height
    json.dump(index, open(out / "index.json", "w"), indent=1)
    print(t, len(files), "questions ->", n, "sheets")


if __name__ == "__main__":
    main()
