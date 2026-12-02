"""Japanese / Chinese exams already drawn on the 1920 px FEPass page but with the SOURCE header (light blue band, blue bar, blue label).
User 2026-12-01: change the header to the gold FEPass header, keep everything else. The label text is not re-read: its pixels are recoloured
(ink weight = how dark the pixel is against the blue band -> blended between the gold band and the label colour).
usage: python -I tools/recolor_header.py <thread> ...   -> out_v2/<thread>/images/<same name>
Pages whose header is not that blue band are listed and copied unchanged. The practice repo is only read."""
import os, shutil, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_frames as bf  # noqa: E402
import wm  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parents[1] / "backend" / "storage" / "exams"
BLUE_BG = np.array([238, 246, 255])
BLUE_INK = np.array([54, 90, 130])  # darkest label pixels of the source header
MARKED = {"6278", "6329", "6973", "6975", "7206", "7444"}  # every page carries the watermark (a table border can pull its match score down)


def luma(a):
    return a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114


def one(args):
    src, dst = args
    im = Image.open(src).convert("RGB")
    a = np.asarray(im).astype(float)
    h, w, _ = a.shape
    if w != 1920 or np.abs(a[10, 600] - BLUE_BG).max() > 8:
        shutil.copyfile(src, dst)
        return src, "copied (header is not the blue band)"
    hh = bf.HDR_H  # 34 band rows (0..33), line on row 34
    band = a[:hh + 1].copy()
    w_ink = np.clip((luma(BLUE_BG) - luma(band)) / (luma(BLUE_BG) - luma(BLUE_INK)), 0, 1)[..., None]
    w_ink[hh - 1:] = 0  # the old bottom line of the band is not ink
    new = np.array(bf.HDR_BG, float) * (1 - w_ink) + np.array(bf.LABEL, float) * w_ink
    new[hh] = bf.HDR_LINE  # gold line (row 34); the first body rows start below it
    new[:hh, :6] = bf.ACCENT  # orange bar
    a[:hh + 1] = new
    out, marked = wm.replace(Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8)), 0.3 if Path(src).parent.parent.name in MARKED else wm.THRESHOLD)  # source watermark -> FEPass logo
    out.save(dst, "WEBP", quality=92, method=4)
    return src, "recoloured+logo" if marked else "recoloured"


def main():
    for t in sys.argv[1:]:
        out = ROOT / "out_v2" / t / "images"
        out.mkdir(parents=True, exist_ok=True)
        jobs = [(str(f), str(out / f.name)) for f in sorted((SRC / t / "images").glob("*.webp"))]
        with ProcessPoolExecutor(6) as ex:
            res = list(ex.map(one, jobs, chunksize=4))
        copied = [Path(s).name for s, r in res if r.startswith("copied")]
        print(t, len(res), "frames,", len(res) - len(copied), "recoloured", "| watermark replaced:", sum(r.endswith("+logo") for _, r in res), "| copied unchanged:", copied)


if __name__ == "__main__":
    main()
