"""Sheets of ORIGINAL pictures for the questions tools/check_source.py could not confirm, read by Haiku (rules/READ_CHECK.md).
usage: python -I tools/source_sheets.py -> work/check3/sheets, work/check3/blocks.json, work/check3/batches/Cnnn.json (12 sheets each)"""
import json, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
from make_sheets import blocks  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "work" / "check3"
W_MAX, H_MAX, PER_BATCH = 1900, 1900, 12
FONT = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 22)


def piece(job):
    """-> (label, one image: the content crops of the original side by side, enlarged)"""
    key, src = job
    parts = blocks(Path(src)) or [Image.open(src).convert("RGB")]
    wide = sum(p.width for p in parts)
    k = 1.6 if wide < 900 else 1.25
    ims = [p.convert("RGB").resize((round(p.width * k), round(p.height * k)), Image.LANCZOS) for p in parts]
    im = Image.new("RGB", (sum(i.width for i in ims) + 24 * (len(ims) - 1), max(i.height for i in ims)), "white")
    x = 0
    for i in ims:
        im.paste(i, (x, 0))
        x += i.width + 24
    s = min(1, (W_MAX - 10) / im.width, (H_MAX - 50) / im.height)
    if s < 1:
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    return key, im


def main():
    todo = json.loads((ROOT / "work" / "check" / "source.json").read_text("utf-8"))
    jobs = [(k, v["source"]) for k, v in todo.items() if v["found"] < 1]
    for d in ("sheets", "batches", "reads"):
        (OUT / d).mkdir(parents=True, exist_ok=True)
    index, sheets, cur, height = {}, [], [], 0

    def flush():
        if not cur:
            return
        name = f"work/check3/sheets/S{len(sheets) + 1:04d}.png"
        sheet = Image.new("RGB", (max(max(i.width for _, i in cur) + 10, 700), sum(i.height + 46 for _, i in cur)), "white")
        d = ImageDraw.Draw(sheet)
        y = 0
        for label, im in cur:
            d.text((4, y + 4), label, font=FONT, fill=(200, 0, 0))
            sheet.paste(im, (4, y + 34))
            y += im.height + 46
            d.line((0, y - 6, sheet.width, y - 6), fill=(150, 150, 150), width=2)
            index[label] = [name, *label.split("|", 1)]
        sheet.save(ROOT / name)
        sheets.append(name)

    with ProcessPoolExecutor(8) as ex:
        for key, im in ex.map(piece, jobs, chunksize=4):
            if cur and height + im.height + 46 > H_MAX:
                flush()
                cur, height = [], 0
            cur.append((key, im))
            height += im.height + 46
    flush()
    (OUT / "blocks.json").write_text(json.dumps(index, ensure_ascii=False), "utf-8")
    ids = []
    for n in range(0, len(sheets), PER_BATCH):
        bid = f"C{n // PER_BATCH + 1:03d}"
        (OUT / "batches" / f"{bid}.json").write_text(json.dumps({"sheets": sheets[n:n + PER_BATCH], "out": f"work/check3/reads/{bid}.json"}, indent=1), "utf-8")
        ids.append(bid)
    print("questions", len(index), "| sheets", len(sheets), "| batches", len(ids))
    print(json.dumps(ids))


if __name__ == "__main__":
    main()
