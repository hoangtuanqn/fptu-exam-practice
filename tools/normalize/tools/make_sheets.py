"""Contact sheets of the content crops of one exam, for the cheap reading step (rules/MODELS.md).
usage: python -I tools/make_sheets.py <threadId> [per_sheet=4]  -> work/sheets/<threadId>/S01.png ... + work/sheets/<threadId>/index.json
Each block = the question's content (left panel text, right panel picture when there is one), 1.6x, labelled with the file name. Only reads the practice repo."""
import json, re, sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from classify import ROOT, SRC  # noqa: E402
from reframe_red import crop_ink, ink_box  # noqa: E402

K = 1.6
ONLY = None
FONT = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 22)


def blocks(path):
    a = np.asarray(Image.open(path).convert("RGB")).astype(int)
    h, w, _ = a.shape
    red = (a[:, :, 0] - np.maximum(a[:, :, 1], a[:, :, 2])) > 70
    cols = np.where(red.mean(axis=0) > 0.4)[0]
    if not len(cols):
        # blue-header page: everything under the header band, source logo corner cleaned, then the ink box
        body = a[36:, :].copy()
        corner = body[-200:, -360:]
        left = body[-200:, :320]  # FUOVERFLOW box (grey filled box bottom-left): erase it when no dark text is there
        if not (left.min(axis=2) < 60).any():
            left[:] = 255
        corner[corner.min(axis=2) >= 150] = 255
        body[body.min(axis=2) >= 235] = 255
        b = ink_box(body)
        return [crop_ink(body, b)] if b is not None else None
    cx = int(cols[-1]); rows = np.where(red[:, cols[0]])[0]
    y0, y1 = int(rows[0]) + 1, int(rows[-1]) - 6
    border = [x for x in range(100, 160) if (a[y0:y1, x].min(axis=1) < 150).mean() > 0.6]
    x0 = (border[-1] + 3) if border else 10
    left = a[y0:y1 - 50, x0:cx - 18].copy(); left[left.min(axis=2) >= 200] = 255
    right = a[y0:y1, cx + 8:w - 12].copy(); right[right.min(axis=2) >= 225] = 255
    parts = [crop_ink(x, b) for x in (left, right) if (b := ink_box(x)) is not None]
    return parts


def main():
    global K
    thread = sys.argv[1]; per = int(sys.argv[2]) if len(sys.argv) > 2 else 4
    only = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None  # e.g. Q3.webp,Q5.webp: re-read only these, 2x (strong-model pass)
    if only: K = 2.0
    files = sorted((SRC / thread / "images").glob("Q*.webp"), key=lambda p: int(re.match(r"Q(\d+)", p.stem).group(1)))
    if only: files = [f for f in files if f.name in only]
    out = ROOT / "work" / "sheets" / (thread + ("_rejects" if only else "")); out.mkdir(parents=True, exist_ok=True)
    items = []
    for f in files:
        parts = blocks(f)
        if parts is None:
            items.append((f.name, None)); continue
        kk = K if sum(p.width for p in parts) < 900 else min(K, 1.25)  # wide crops are already large enough to read
        ims = [p.resize((round(p.width * kk), round(p.height * kk)), Image.LANCZOS) for p in parts]
        W = sum(i.width for i in ims) + 20 * (len(ims) - 1); H = max(i.height for i in ims) + 34
        blk = Image.new("RGB", (W, H), "white"); ImageDraw.Draw(blk).text((2, 4), f.name, font=FONT, fill=(200, 0, 0))
        x = 0
        for i in ims: blk.paste(i, (x, 34)); x += i.width + 20
        items.append((f.name, blk))
    index, sheets = {}, []
    cur, curn = [], []
    for name, blk in items:
        if blk is None: index[name] = "no-red-line"; continue
        cur.append(blk); curn.append(name)
        if len(cur) == per: sheets.append((cur, curn)); cur, curn = [], []
    if cur: sheets.append((cur, curn))
    for i, (bl, nm) in enumerate(sheets, 1):
        S = Image.new("RGB", (max(b.width for b in bl) + 10, sum(b.height for b in bl) + 14 * len(bl)), "white")
        y = 0
        for b in bl:
            S.paste(b, (0, y)); y += b.height + 14
            ImageDraw.Draw(S).line((0, y - 7, S.width, y - 7), fill=(150, 150, 150))
        S.save(out / f"S{i:02d}.png"); index[f"S{i:02d}.png"] = nm
    json.dump(index, open(out / "index.json", "w"), indent=1)
    print(len(files), "questions ->", len(sheets), "sheets in", out)


if __name__ == "__main__":
    main()
