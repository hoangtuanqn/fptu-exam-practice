"""Sheets for the independent check read of every OCRed picture (rules/READ_CHECK.md).
usage: python -I tools/check_sheets.py   -> work/check/sheets/<thread>_NN.png, work/check/blocks.json {label: [sheet, thread, picture]},
work/check/batches/Bnnn.json (one subagent job each). Needs ocr/*.json. Reads the practice repo only."""
import json, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ocr_all  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
ROUND2 = "--round2" in sys.argv  # third read: only the pictures whose OCR and first check read differ, larger
OUT = ROOT / "work" / ("check2" if ROUND2 else "check")
DIFF = {k for k, v in json.loads((ROOT / "work" / "check" / "result.json").read_text("utf-8")).items() if v["status"] == "diff"} if ROUND2 else None
W_MAX, H_MAX, PER_BATCH = 1900, 1900, 12
FONT = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 22)


def squeeze(a, keep=9):
    """shrink tall blank gaps between lines so one sheet holds more questions (the text pixels are untouched)"""
    blank = ~(a < 225).any(axis=1)
    run, rows = 0, []
    for y, b in enumerate(blank):
        run = run + 1 if b else 0
        if run <= keep:
            rows.append(y)
    return a[rows]


def pieces(path):
    """content pieces of one picture, each small enough to stay readable on a sheet"""
    a = ocr_all.gray(path)
    h, w = a.shape
    out = []
    for c in ([a] if h <= 1500 and w >= 900 else ocr_all.chunks(a, 1500 if w >= 900 else 2400)):
        ys, xs = np.where(c < 200)
        if not len(ys):
            continue
        im = Image.fromarray(squeeze(c[max(ys.min() - 4, 0):ys.max() + 5, max(xs.min() - 8, 0):xs.max() + 9]))
        k = (3.5 if w < 900 else 1.5) if ROUND2 else (3.0 if w < 900 else 1.15)  # narrow pages carry tiny text
        k = min(k, (W_MAX - 10) / im.width, (H_MAX - 50) / im.height)
        out.append(im.resize((max(round(im.width * k), 1), max(round(im.height * k), 1)), Image.LANCZOS))
    return out


def exam(f):
    data = json.loads(Path(f).read_text("utf-8"))
    t, base = data["thread"], ROOT.parent / data["pictures_from"]
    sheets, cur, height = [], [], 0
    for name, q in data["questions"].items():
        if q["source"] != "ocr" and "ocr_text" not in q:
            continue
        if DIFF is not None and f"{t}|{name}" not in DIFF:
            continue
        parts = pieces(base / name)
        for i, im in enumerate(parts, 1):
            label = f"{t}|{name}" + (f"#{i}" if len(parts) > 1 else "")
            if cur and height + im.height + 46 > H_MAX:
                sheets.append(cur)
                cur, height = [], 0
            cur.append((label, name, im))
            height += im.height + 46
    if cur:
        sheets.append(cur)
    index = {}
    for n, blocks in enumerate(sheets, 1):
        sheet = Image.new("L", (max(max(b[2].width for b in blocks) + 10, 700), sum(b[2].height + 46 for b in blocks)), 255).convert("RGB")
        d = ImageDraw.Draw(sheet)
        y = 0
        for label, name, im in blocks:
            d.text((4, y + 4), label, font=FONT, fill=(200, 0, 0))
            sheet.paste(im.convert("RGB"), (4, y + 34))
            y += im.height + 46
            d.line((0, y - 6, sheet.width, y - 6), fill=(150, 150, 150), width=2)
            index[label] = [f"{OUT.relative_to(ROOT).as_posix()}/sheets/{t}_{n:02d}.png", t, name]
        sheet.save(OUT / "sheets" / f"{t}_{n:02d}.png")
    return index


def main():
    for d in ("sheets", "batches", "reads"):
        (OUT / d).mkdir(parents=True, exist_ok=True)
    files = sorted(str(f) for f in (ROOT / "ocr").glob("*.json"))
    blocks = {}
    with ProcessPoolExecutor(8) as ex:
        for index in ex.map(exam, files, chunksize=2):
            blocks.update(index)
    (OUT / "blocks.json").write_text(json.dumps(blocks, ensure_ascii=False), "utf-8")
    sheets = list(dict.fromkeys(v[0] for v in blocks.values()))
    for n in range(0, len(sheets), PER_BATCH):
        bid = f"B{n // PER_BATCH + 1:03d}"
        (OUT / "batches" / f"{bid}.json").write_text(json.dumps({"sheets": sheets[n:n + PER_BATCH], "out": f"{OUT.relative_to(ROOT).as_posix()}/reads/{bid}.json"}, ensure_ascii=False, indent=1), "utf-8")
    print("blocks", len(blocks), "| sheets", len(sheets), "| batches", -(-len(sheets) // PER_BATCH))


if __name__ == "__main__":
    main()
