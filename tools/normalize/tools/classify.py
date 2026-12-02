"""Read-only layout census of the practice repo's question images.
usage: python -I tools/classify.py [--sample N]      -> work/layouts.csv (path,width,height,kind) and a summary
kinds: FEPASS (already the common frame), RED (red divider, instruction left / question right), TOPBAND<colour> (coloured title band), PLAIN."""
import csv, glob, random, sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parents[1] / "backend" / "storage" / "exams"  # READ ONLY
BLUE = "TOPBAND(np.int64(224), np.int64(224), np.int64(224))"  # blue-header pages (light blue band)
HDR = np.array([255, 243, 207])  # FEPass header colour (tool-convert-paper-fepass/tools/build_frames.py)
ACCENT = np.array([245, 176, 20])


def kind(path):
    try:
        im = Image.open(path).convert("RGB")
        a = np.asarray(im).astype(int)
        w, h = im.size
        top = a[:34]
        if abs(top[5:30, 200:1800].reshape(-1, 3).mean(axis=0) - HDR).max() < 6 and abs(a[10, 2] - ACCENT).max() < 20:
            return path, w, h, "FEPASS"
        red = (a[:, :, 0] - np.maximum(a[:, :, 1], a[:, :, 2])) > 70  # compression dulls the line: compare channels
        if (red.mean(axis=0) > 0.4).any():
            return path, w, h, "RED"
        ink = top[top.min(axis=2) < 245]
        if len(ink) > 200:
            return path, w, h, "TOPBAND" + str(tuple((np.median(ink, axis=0) // 32 * 32).astype(int)))
        return path, w, h, "PLAIN"
    except Exception as e:
        return path, 0, 0, "ERR " + str(e)[:30]


def main():
    files = sorted(glob.glob(str(SRC / "*" / "images" / "*.webp")))
    if "--sample" in sys.argv:
        random.seed(1)
        files = random.sample(files, int(sys.argv[sys.argv.index("--sample") + 1]))
    with ProcessPoolExecutor() as ex:
        rows = list(ex.map(kind, files, chunksize=64))
    (ROOT / "work").mkdir(exist_ok=True)
    with open(ROOT / "work" / "layouts.csv", "w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows([("path", "width", "height", "kind"), *((str(Path(p).relative_to(SRC)), w, h, k) for p, w, h, k in rows)])
    for (k, w), n in Counter((r[3], "w1920" if r[1] == 1920 else "other") for r in rows).most_common(15):
        print(f"{n:6d}  {k}  {w}")
    print(len(rows), "images -> work/layouts.csv")


if __name__ == "__main__":
    main()
