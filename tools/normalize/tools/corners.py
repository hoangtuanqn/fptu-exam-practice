"""Where do source logos sit on blue-header pages? usage: python -I tools/corners.py [N]  (N random blue pages, default 1200)
Per corner: logo-only (light non-white pixels, no dark ink), empty, content (dark ink present), few."""
import csv, random, sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from classify import ROOT, SRC  # noqa: E402

BLUE = "TOPBAND(np.int64(224), np.int64(224), np.int64(224))"


def corners(path):
    a = np.asarray(Image.open(SRC / path.replace("\\", "/")).convert("RGB")).astype(int)
    h, w, _ = a.shape
    out = []
    for name, reg in (("BR", a[h - 190:, w - 300:]), ("BL", a[h - 190:, :350]), ("TR", a[35:200, w - 300:])):
        m = reg.min(axis=2)
        nz, dark = int((m < 235).sum()), int((m < 110).sum())
        out.append((name, "content" if dark else "logo-only" if nz > 1500 else "empty" if nz <= 50 else "few"))
    return out


if __name__ == "__main__":
    rows = [r["path"] for r in csv.DictReader(open(ROOT / "work" / "layouts.csv", encoding="utf-8")) if r["kind"].startswith(BLUE) and r["width"] == "1920"]
    random.seed(3)
    rows = random.sample(rows, min(int(sys.argv[1]) if len(sys.argv) > 1 else 1200, len(rows)))
    with ProcessPoolExecutor() as ex:
        res = list(ex.map(corners, rows, chunksize=16))
    for k, v in sorted(Counter(c for r in res for c in r).items()):
        print(k, v)
