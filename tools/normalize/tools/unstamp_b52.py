"""Removes the repeated B52 plane stamp from the tall practical-exam pages (one stamp every 1173 px), reading the source page and writing out_files.
The stamp is identical everywhere (work/b52_full.png = the stamp over white paper, cut from a source page by work/fullscan.py).
  white paper: the half-transparent stamp lies over text and table lines -> the content is un-blended from observed and stamp values;
               pixels no darker than the stamp itself become white.
  dark screenshot under the stamp (one place): the faint stamp over it is flattened to the screenshot's background, bright text is kept.
usage: python -I tools/unstamp_b52.py   (after tools/build_files.py; safe to run again)"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parents[1] / "backend" / "storage" / "exams"
SEGOE = "C:/Windows/Fonts/segoeui.ttf"
EXAMS = ("m241da0139a59", "m24a28d39ae64", "m8860c7fd6875", "mbd4a4fb2da4c")
X0, Y0, STEP = 1285, 896, 1173
# the one dark screenshot under a stamp (m24a28d39ae64, first stamp): its label is half hidden, so it is typed again over a clean box
DARK_LABEL = ("Python file", (1228, 981, 1346, 1013))
C = 70  # fitted grey of the stamp ink: it lies OVER the page with varying opacity, white paper under it gives work/b52_full.png


def dark_rect(part, clear):
    """-> boolean mask of a dark screenshot reaching under the stamp from the top-left, judged on pixels the stamp does not touch"""
    dark = (part < 80) & clear
    out = np.zeros_like(clear)
    cols = np.where(dark.sum(axis=0) > 0.3 * np.maximum(clear.sum(axis=0), 1))[0]
    if len(cols) > 30:
        span = slice(cols.min(), cols.max() + 1)
        rows = np.where(dark[:, span].sum(axis=1) > 0.5 * np.maximum(clear[:, span].sum(axis=1), 1))[0]
        if len(rows) > 30:
            out[rows.min():rows.max() + 1, span] = True
    return out


def relabel(img, source):
    """type the label again where it stood: same left edge, baseline and width, grey taken from its clear letters"""
    text, (x0, y0, x1, y1) = DARK_LABEL
    clear = source[y0:y1, x0:x0 + 60]  # "Pytho", left of the stamp
    ys, xs = np.where(clear > 120)
    left, grey = x0 + int(xs.min()), int(np.percentile(clear[clear > 120], 75))
    top_p = y0 + int(ys.min())
    size = next(n for n in range(30, 8, -1) if left + ImageFont.truetype(SEGOE, n).getlength(text) <= x1 - 8)
    font = ImageFont.truetype(SEGOE, size)
    d = ImageDraw.Draw(img)
    d.rectangle((x0, y0, x1, y1), fill=img.getpixel((x0 - 4, y0 + 2)))
    d.text((left, top_p - font.getbbox("P")[1]), text, font=font, fill=(grey, grey, grey))


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    stamp = np.asarray(Image.open(ROOT / "work" / "b52_full.png").convert("L")).astype(float)
    h, w = stamp.shape
    mask = cv2.dilate((stamp < 250).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    near = cv2.erode(stamp.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(float)  # darkest stamp value next to each pixel
    total = 0
    for t in EXAMS:
        for src in sorted((SRC / t / "files").rglob("*.webp")):
            a = np.asarray(Image.open(src).convert("RGB")).copy()
            g = np.asarray(Image.fromarray(a).convert("L"))
            n, dark_pages = 0, []
            for y in range(Y0, g.shape[0] - h + 8, STEP):
                y1, x1 = max(y - 8, 0), X0 - 8
                win = g[y1:y1 + h + 16, x1:x1 + w + 16]
                _, score, _, loc = cv2.minMaxLoc(cv2.matchTemplate(win, stamp.astype(np.uint8), cv2.TM_CCOEFF_NORMED))
                yy, xx = (y1 + loc[1], x1 + loc[0]) if score >= 0.7 else (y, X0)
                part = g[yy:yy + h, xx:xx + w].astype(float)
                dark = dark_rect(part, ~mask)
                assert score >= 0.7 or dark.any(), (t, src.name, y, score)
                content = np.clip((part * (255 - C) - (255 - stamp) * C) / np.maximum(stamp - C, 12), 0, 255)
                content[(part >= near - 14) | (content > 205)] = 255
                paper = mask & ~dark
                ink = np.where(paper, content, part) < 205  # drop leftover specks: tiny dark groups made only of rebuilt pixels
                count, label, stats, _ = cv2.connectedComponentsWithStats(ink.astype(np.uint8), connectivity=8)
                touches = np.zeros(count, bool)
                touches[np.unique(label[~paper & ink])] = True
                content[paper & ~touches[label] & (stats[label, cv2.CC_STAT_AREA] <= 4)] = 255
                box = a[yy:yy + h, xx:xx + w]
                box[paper] = content[paper][:, None].astype(np.uint8)
                if dark.any():
                    bg = np.median(box[dark & ~mask & (part < 80)], axis=0)
                    box[mask & dark & (part < 150)] = bg.astype(np.uint8)  # the screenshot text is much brighter than the stamp
                    dark_pages.append(y)
                n += 1
            total += n
            dst = ROOT / "out_files" / t / src.relative_to(SRC / t)
            img = Image.fromarray(a)
            if dark_pages:
                relabel(img, np.asarray(Image.open(src).convert("L")))
            img.save(dst, "WEBP", quality=92, method=4)
            print(t, src.name[-18:], g.shape[0], "stamps removed", n, "| over a dark screenshot", dark_pages)
    print("total", total)


if __name__ == "__main__":
    main()
