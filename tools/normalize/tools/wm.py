"""Source watermark "MST SOFTWARE.VN" (bottom right): find it (template work/mst_tpl.png, made by work/mstscan.py), erase it and keep the
straight table borders that cross it; paste the FEPass logo exactly like build_frames does."""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_frames as bf  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
THRESHOLD = 0.57  # real hits score 0.59-0.99; pages with only a FEPass logo stay below 0.56


def find(img, threshold=THRESHOLD):
    """-> (x, y, w, h) of the watermark or None"""
    tpl = cv2.imread(str(ROOT / "work" / "mst_tpl.png"), 0)
    g = np.asarray(img.convert("L"))
    h, w = g.shape
    y0, x0 = max(h - 620, 0), max(w - 640, 0)
    reg = g[y0:, x0:]
    best = None
    for k in (1.0, 0.85, 0.7, 1.2, 0.55, 0.45) + ((0.38, 0.34, 0.3, 0.27, 0.24, 0.2) if w < 900 else ()):  # narrow pages carry a smaller stamp
        t = tpl if k == 1.0 else cv2.resize(tpl, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        if reg.shape[0] < t.shape[0] or reg.shape[1] < t.shape[1]:
            continue
        _, mx, _, loc = cv2.minMaxLoc(cv2.matchTemplate(reg, t, cv2.TM_CCOEFF_NORMED))
        if best is None or mx > best[0]:
            best = (float(mx), loc[0] + x0, loc[1] + y0, t.shape[1], t.shape[0])
        if mx > 0.9:
            break
    return best[1:] if best and best[0] >= threshold else None


def erase(img, box):
    """white out the watermark; black text stays; a line that runs into the box from the left or from above is redrawn up to the crossing"""
    a = np.asarray(img.convert("RGB")).copy()
    H, W, _ = a.shape
    x, y, w, h = box
    x0, y0, x1, y1 = max(x - 14, 0), max(y - 14, 0), min(x + w + 16, W), min(y + h + 14, H)
    luma = a.astype(float) @ np.array([0.299, 0.587, 0.114])
    rows = [r for r in range(y0, y1) if (luma[r, max(x0 - 160, 0):x0 - 4] < 190).mean() > 0.9] if x0 > 30 else []
    cols = [c for c in range(x0, x1) if (luma[max(y0 - 120, 0):y0 - 4, c] < 190).mean() > 0.9] if y0 > 30 else []
    rcol = {r: a[r, max(x0 - 160, 0):x0 - 4].mean(axis=0) for r in rows}
    ccol = {c: a[max(y0 - 120, 0):y0 - 4, c].mean(axis=0) for c in cols}
    sub = a[y0:y1, x0:x1]
    sub[luma[y0:y1, x0:x1] >= 70] = 255
    right = max(cols) + 1 if cols else x1
    bottom = max(rows) + 1 if rows else y1
    for r, colour in rcol.items():
        a[r, x0:right] = colour
    for c, colour in ccol.items():
        a[y0:bottom, c] = colour
    return Image.fromarray(a)


def logo(img, height=None):
    W, H = img.size
    k = W / 1920
    lg = Image.open(bf.LOGO).convert("RGBA")
    hh = height or max(round(90 * k), 14)
    lg = lg.resize((int(hh * lg.width / lg.height), hh), Image.LANCZOS)
    lg.putalpha(lg.getchannel("A").point(lambda v: v * 30 // 100))
    out = img.copy()
    out.paste(lg, (W - round(40 * k) - lg.width, H - round(20 * k) - lg.height), lg)
    return out


def replace(img, threshold=THRESHOLD):
    """-> (image, True) with the watermark replaced by the FEPass logo, or (image, False)"""
    box = find(img, threshold)
    if not box:
        return img, False
    return logo(erase(img, box)), True
