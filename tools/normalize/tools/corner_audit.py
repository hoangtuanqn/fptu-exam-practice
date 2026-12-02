"""Which 'ok' reskinned pages had MORE than a logo in the bottom-right corner (so the corner wipe could have erased real light content)?
usage: python -I tools/corner_audit.py -> work/corner_audit.csv (path, nonwhite px) sorted high first; a logo alone is about 5-7k px."""
import csv, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from classify import ROOT, SRC  # noqa: E402


def count(p):
    a = np.asarray(Image.open(SRC / p.replace("\\", "/")).convert("RGB")).astype(int)
    h, w, _ = a.shape
    return p, int((a[h - 190:, w - 300:].min(axis=2) < 235).sum())


if __name__ == "__main__":
    rows = [r["path"] for r in csv.DictReader(open(ROOT / "work" / "reskin_report.csv", encoding="utf-8")) if r["status"] == "ok"]
    with ProcessPoolExecutor() as ex:
        res = sorted(ex.map(count, rows, chunksize=32), key=lambda x: -x[1])
    csv.writer(open(ROOT / "work" / "corner_audit.csv", "w", newline="", encoding="utf-8")).writerows([("path", "nonwhite"), *res])
    import collections
    print(collections.Counter(min(v // 2000 * 2000, 14000) for _, v in res))
