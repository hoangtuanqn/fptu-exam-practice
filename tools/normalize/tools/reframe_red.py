"""Red-divider page -> FEPass frame by CROPPING (no OCR of the question; tesseract only reads the "(Choose N answer)" line).
usage: python -I tools/reframe_red.py <threadId>/<Qn.webp> ...   or   python -I tools/reframe_red.py --all   (every RED 1920 page of work/layouts.csv -> work/reframe_red_report.csv)
Two kinds of page (the practice repo is only read; results go to out/<threadId>/images/):
  A  instruction left of the red line, question right of it (watermarked page): the right panel is cropped, light watermarks whitened,
     source logo corner cleaned, "(Choose N answer)" read from the left panel, everything redrawn on the FEPass frame.
  B  full exam window (sidebar, Back/Next, options in the LEFT panel, picture in the RIGHT panel): both panels are cropped to their ink
     and placed side by side (left text column, right picture column) under the FEPass header.
Anything that does not fit (no red line near the usual place, empty crop, tesseract failing on A) is reported, never guessed."""
import io, re, sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from classify import ROOT, SRC  # noqa: E402
from reskin import ACCENT, BROWN, GOLD, LINE, LOGO  # noqa: E402

W, HDR_H, LEFT, TOP, PITCH = 1920, 34, 41, 53, 36
INK, WHITEN, PAD, MAX_SCALE = 110, 200, 8, 1.4
TESSERACT = r"C:\Program Files\Tesseract-OCR\tesseract.exe"


def ink_box(a, thr=INK):
    m = a.min(axis=2) < thr
    ys, xs = np.where(m)
    return (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1) if len(xs) else None


def choose_of(a, cx):
    """N of the "(Choose N answer)" line: the first text band of the left panel (rows 40-140) that reads as one; None when none does."""
    strip = a[40:140, 10:max(cx - 18, 60)]
    for b0, b1 in bands(strip)[:3]:
        if (n := line_choose(strip[b0:b1])):
            return n
    return None


def frame(parts, choose):
    """parts: [(PIL image, x, y)] already scaled; choose: N for the (Choose N answer) line or None (the crop already carries it)."""
    y_end = max((y + im.height for im, _, y in parts), default=TOP) + 30
    x_end = max((x + im.width for im, x, _ in parts), default=0)
    H = max(720, y_end + (100 if x_end > W - 230 else 0))
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, HDR_H - 1), fill=GOLD)
    d.line((0, HDR_H, W, HDR_H), LINE, 1)
    d.rectangle((0, 0, 5, HDR_H), fill=ACCENT)
    d.text((30, 17), "MULTIPLE CHOICE", font=ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 17), fill=BROWN, anchor="lm")
    if choose:
        d.text((LEFT, TOP), f"(Choose {choose} answer{'s' if choose > 1 else ''})", font=ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 18), fill=(0, 0, 0), anchor="la")
    for im, x, y in parts:
        img.paste(im, (x, y))
    lg = Image.open(LOGO).convert("RGBA")
    lg = lg.resize((int(90 * lg.width / lg.height), 90), Image.LANCZOS)
    lg.putalpha(lg.getchannel("A").point(lambda v: v * 30 // 100))
    img.paste(lg, (W - 40 - lg.width, H - 20 - lg.height), lg)
    return img


def scaled(im, k):
    return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k > 1.01 else im


def bands(a, gap=6):
    """Row bands of dark ink: [(y_start, y_end)], a gap of more than `gap` empty rows starts a new band."""
    rows = np.where((a.min(axis=2) < INK).any(axis=1))[0]
    out, s0, prev = [], None, None
    for r in rows:
        if s0 is None:
            s0 = prev = r
        elif r - prev > gap:
            out.append((s0, prev + 1))
            s0 = r
        prev = r
    if s0 is not None:
        out.append((s0, prev + 1))
    return out


def crop_ink(a, box):
    return Image.fromarray(a[max(box[1] - PAD, 0):box[3] + PAD, max(box[0] - PAD, 0):box[2] + PAD].astype("uint8"))


def line_choose(a):
    """N of "(Choose N answer)" read from one text line (array), None when the line is something else."""
    import pytesseract
    pytesseract.pytesseract.tesseract_cmd = TESSERACT
    im = Image.fromarray(a.astype("uint8")).convert("L")
    im = im.resize((im.width * 3, im.height * 3), Image.LANCZOS)
    m = re.search(r"choose\s*(\d)", pytesseract.image_to_string(im, lang="eng", config="--psm 7"), re.I)
    return int(m[1]) if m else None


def convert(src, dst):
    a = np.asarray(Image.open(src).convert("RGB")).astype(int)
    h, w, _ = a.shape
    red = (a[:, :, 0] - np.maximum(a[:, :, 1], a[:, :, 2])) > 70
    cols = np.where(red.mean(axis=0) > 0.4)[0]
    if not len(cols) or not 120 < cols[-1] < w - 20:
        return "skip no-red-line"
    cx = int(cols[-1])
    rows = np.where(red[:, cols[0]])[0]
    y0, y1 = int(rows[0]) + 1, int(rows[-1]) - 6  # +1 only: the first line of text touches the panel's top edge
    corner = a[h - 190:, w - 300:]  # source logo: light pixels only, dark ink stays
    corner[corner.min(axis=2) >= 150] = 255
    # inner left box of a full exam window: a dark vertical border near x = 126
    border = [x for x in range(100, 160) if (a[y0:y1, x].min(axis=1) < 150).mean() > 0.6]
    x0 = (border[-1] + 3) if border else 10
    lreg = a[y0:y1 - 50, x0:cx - 18] if border else None  # window: the scroll bar sits in the last rows
    window = lreg is not None and ink_box(lreg[max(110 - y0, 0):]) is not None
    right = a[y0:y1, cx + 8:w - 12].copy()
    if not window:
        right[right.min(axis=2) >= WHITEN] = 255  # ghost logos / page tint
    else:  # a picture may sit here: only neutral, near-white pixels (the ghost watermark is 235-250 grey)
        neutral = (right.max(axis=2) - right.min(axis=2) <= 10) & (right.min(axis=2) >= 225)
        right[neutral] = 255
    rb = ink_box(right)
    if window:
        lreg[lreg.min(axis=2) >= WHITEN] = 255  # text only: ghost logo + FUOVERFLOW.COM line
        lim = crop_ink(lreg, ink_box(lreg))
        rim = crop_ink(right, rb) if rb else None
        gap = 80 if rim else 0
        k = max(1.0, min(MAX_SCALE, (W - 2 * LEFT - gap) / (lim.width + (rim.width if rim else 0)), (720 - TOP - 30) / max(lim.height, rim.height if rim else 0)))
        lim = scaled(lim, k)
        parts = [(lim, LEFT, TOP)] + ([(scaled(rim, k), LEFT + lim.width + gap, TOP)] if rim else [])
        frame(parts, None).save(dst, "WEBP", quality=82, method=6)
        return "B ok"
    if rb is not None:  # A: question in the right panel
        n = choose_of(a, cx)
        rim = crop_ink(right, rb)
        k = max(1.0, min(MAX_SCALE, (W - 2 * LEFT) / rim.width, (720 - TOP - PITCH - 30) / rim.height))
        frame([(scaled(rim, k), LEFT, TOP + PITCH)], n or 1).save(dst, "WEBP", quality=82, method=6)
        return "A ok" if n else "A no-choose-line (default 1)"
    # C: whole question in the left panel under a source-mark line and the (Choose N answer) line
    left = a[y0:y1, 10:cx - 18].copy()
    left[left.min(axis=2) >= WHITEN] = 255
    bs = bands(left)
    for i, (b0, b1) in enumerate(bs[:3]):
        n = line_choose(left[b0:b1])
        if n:
            rest = left[bs[i + 1][0]:] if i + 1 < len(bs) else None
            if rest is None or ink_box(rest) is None:
                return "skip C empty"
            rim = crop_ink(rest, ink_box(rest))
            k = max(1.0, min(MAX_SCALE, (W - 2 * LEFT) / rim.width, (720 - TOP - PITCH - 30) / rim.height))
            frame([(scaled(rim, k), LEFT, TOP + PITCH)], n).save(dst, "WEBP", quality=82, method=6)
            return "C ok"
    return "skip C no-choose-line"


def job(rel):
    thread, name = rel.replace("\\", "/").split("/images/") if "/images/" in rel.replace("\\", "/") else rel.replace("\\", "/").split("/")
    dst = ROOT / "out" / thread / "images" / name
    dst.parent.mkdir(parents=True, exist_ok=True)
    try:
        return rel, convert(SRC / thread / "images" / name, dst)
    except Exception as e:
        return rel, "ERR " + str(e)[:60]


if __name__ == "__main__":
    if sys.argv[1:2] == ["--redo"]:  # --redo "<status>" ...: run again the images the report lists with these statuses, update the report
        import csv
        rep = list(csv.DictReader(open(ROOT / "work" / "reframe_red_report.csv", encoding="utf-8")))
        todo = [r for r in rep if r["status"] in sys.argv[2:]]
        new = dict(job(r["path"]) for r in todo)
        for r in rep:
            r["status"] = new.get(r["path"], r["status"])
        csv.DictWriter(open(ROOT / "work" / "reframe_red_report.csv", "w", newline="", encoding="utf-8"), ["path", "status"]).writerows([{"path": "path", "status": "status"}, *rep])
        from collections import Counter
        print(Counter(new.values()))
    elif sys.argv[1:] == ["--all"]:
        import csv
        from collections import Counter
        from concurrent.futures import ProcessPoolExecutor
        rows = [r["path"] for r in csv.DictReader(open(ROOT / "work" / "layouts.csv", encoding="utf-8")) if r["kind"] == "RED" and r["width"] == "1920"]
        with ProcessPoolExecutor() as ex:
            res = list(ex.map(job, rows, chunksize=16))
        csv.writer(open(ROOT / "work" / "reframe_red_report.csv", "w", newline="", encoding="utf-8")).writerows([("path", "status"), *res])
        print(Counter(s for _, s in res))
    else:
        for r in sys.argv[1:]:
            print(job(r))
