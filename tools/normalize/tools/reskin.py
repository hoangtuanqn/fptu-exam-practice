"""Blue-header page -> FEPass frame, body pixels untouched (no OCR, no text errors).
usage: python -I tools/reskin.py <threadId> [<threadId> ...]   or   python -I tools/reskin.py --all
-> out/<threadId>/images/Q*.webp (the practice repo is only read); --all = every blue-header 1920 page of work/layouts.csv, report in work/reskin_report.csv
Changes: header band blue -> gold (label text kept, recoloured), gold line + accent bar, bottom-right source logo replaced by the FEPass logo.
Skips an image that is not the blue-header layout. Corner logos: the third-party MST logo (light saturated blue) is whitened out (dark ink stays); a page that already carries the FEPass logo, or a picture, keeps its corner untouched;
an empty corner gets the FEPass logo."""
import io, sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from classify import SRC, ROOT, kind  # noqa: E402

W_HDR = 34
BG_BLUE, TEXT_R = 238, 33  # header background / darkest label red channel of the blue layout
GOLD, LINE, ACCENT, BROWN = (255, 243, 207), (236, 212, 138), (245, 176, 20), (90, 58, 16)  # build_frames.py of tool-convert-paper-fepass
LOGO = ROOT / "assets" / "logo.png"


def reskin(src, dst):
    a = np.asarray(Image.open(src).convert("RGB")).astype(float)
    h, w, _ = a.shape
    t = np.clip((BG_BLUE - a[:W_HDR, :, 0]) / (BG_BLUE - TEXT_R), 0, 1)[..., None]  # 0 = background, 1 = label ink
    a[:W_HDR] = np.array(GOLD) * (1 - t) + np.array(BROWN) * t
    a[W_HDR] = LINE
    a[:W_HDR + 1, :6] = ACCENT
    note = ""
    big = a[max(h - 200, 0):h - 15, max(w - 360, 0):w - 20]  # the source MST logo sits here (two scales seen: 145x75 and 305x160 px)
    nz = big.min(axis=2) < 250
    m = ((big[..., 2] - big[..., 0]) > 35) & (big[..., 2] > 225) & (big[..., 0] > 120) & nz  # light saturated blue = the MST logo gradient
    ys, xs = np.where(m)
    mst = False
    if len(xs) >= 1200:  # a logo is sparse letters on white (blue density 0.4-0.7 of its box, white all around), a blue photo is dense or empty of white
        sub = big[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        mst = 0.4 <= m.sum() / (sub.shape[0] * sub.shape[1]) <= 0.7 and (sub.min(axis=2) >= 250).mean() >= 0.1
    paste = False
    if mst:  # MST logo present: whiten its light pixels, dark ink (page content) stays
        std = a[h - 112:h - 18, w - 195:w - 25]
        paste = not (std.min(axis=2) < 110).any()  # FEPass logo only where no content sits
        big[big.min(axis=2) >= 150] = 255
        note = "mst-logo-removed" if paste else "mst-logo-removed (content under the FEPass logo spot, none pasted)"
    elif (a[h - 190:, w - 300:].min(axis=2) < 235).sum() < 1500:  # empty corner, no logo at all
        paste = True
    img = Image.fromarray(a.round().astype("uint8"))
    if paste:
        lg = Image.open(LOGO).convert("RGBA")
        lg = lg.resize((int(90 * lg.width / lg.height), 90), Image.LANCZOS)
        lg.putalpha(lg.getchannel("A").point(lambda v: v * 30 // 100))
        img.paste(lg, (w - 40 - lg.width, h - 20 - lg.height), lg)
    dst.parent.mkdir(parents=True, exist_ok=True)
    img.save(dst, "WEBP", quality=82, method=6)
    return note


def job(rel):
    thread, name = rel.replace("\\", "/").split("/images/")
    dst = ROOT / "out" / thread / "images" / name
    try:
        return rel, ("ok" if not (note := reskin(SRC / thread / "images" / name, dst)) else note)
    except Exception as e:
        return rel, "ERR " + str(e)[:60]


def main():
    if sys.argv[1:] == ["--all"]:
        import csv
        from concurrent.futures import ProcessPoolExecutor
        from classify import BLUE
        rows = [r["path"] for r in csv.DictReader(open(ROOT / "work" / "layouts.csv", encoding="utf-8")) if r["kind"] == BLUE and r["width"] == "1920"]
        with ProcessPoolExecutor() as ex:
            res = list(ex.map(job, rows, chunksize=32))
        csv.writer(open(ROOT / "work" / "reskin_report.csv", "w", newline="", encoding="utf-8")).writerows([("path", "status"), *res])
        from collections import Counter
        print(Counter(s.split()[0] for _, s in res), "->", ROOT / "out")
        return
    for thread in sys.argv[1:]:
        done = skipped = 0
        for f in sorted((SRC / thread / "images").glob("*.webp")):
            k = kind(str(f))[3]
            if not k.startswith("TOPBAND(np.int64(224), np.int64(224), np.int64(224))") or Image.open(f).width != 1920:
                skipped += 1
                print(f"{thread}/{f.name}: skipped ({k[:7]})")
                continue
            note = reskin(f, ROOT / "out" / thread / "images" / f.name)
            done += 1
            if note:
                print(f"{thread}/{f.name}: {note}")
        print(f"{thread}: {done} reskinned, {skipped} skipped")


if __name__ == "__main__":
    main()
