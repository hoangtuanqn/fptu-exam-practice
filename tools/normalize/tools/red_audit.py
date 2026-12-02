"""How many pixels did the light-grey whitening (>=200) change inside the right panel of each type-A red-divider page?
Ghost watermarks change a few thousand; a photo or tinted figure changes far more. usage: python -I tools/red_audit.py -> work/red_audit.csv (path, changed px) high first"""
import csv, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from classify import ROOT, SRC  # noqa: E402


def changed(p):
    a = np.asarray(Image.open(SRC / p.replace("\\", "/")).convert("RGB")).astype(int)
    h, w, _ = a.shape
    red = (a[:, :, 0] - np.maximum(a[:, :, 1], a[:, :, 2])) > 70
    cols = np.where(red.mean(axis=0) > 0.4)[0]
    cx = int(cols[-1])
    rows = np.where(red[:, cols[0]])[0]
    m = a[int(rows[0]) + 6:int(rows[-1]) - 6, cx + 8:w - 12].min(axis=2)
    return p, int(((m >= 200) & (m < 250)).sum()), int((m < 200).sum())


if __name__ == "__main__":
    rows = [r["path"] for r in csv.DictReader(open(ROOT / "work" / "reframe_red_report.csv", encoding="utf-8")) if r["status"].startswith("A")]
    with ProcessPoolExecutor() as ex:
        res = sorted(ex.map(changed, rows, chunksize=32), key=lambda x: -x[1])
    csv.writer(open(ROOT / "work" / "red_audit.csv", "w", newline="", encoding="utf-8")).writerows([("path", "light_changed", "dark_px"), *res])
    import collections
    print(collections.Counter(min(v // 10000 * 10000, 100000) for _, v, _ in res))
