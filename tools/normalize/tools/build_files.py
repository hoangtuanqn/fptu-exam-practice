"""Practical / written exams whose pictures sit in backend/storage/exams/<t>/files (no images/ folder): -> out_files/<t>/<same relative path>.
Nothing is retyped (user 2026-12-01):
  gold header already  -> copied byte for byte
  blue source header   -> header recoloured to the gold FEPass header
  paper page, no header-> gold header added above the untouched page
  source watermark "MST SOFTWARE.VN" -> erased, FEPass logo in its place; a page with a blank corner gets the logo
  7558 (starts of options hidden by a white patch) -> tools/build_dmg.py layout with the rewritten options below
usage: python -I tools/build_files.py   (needs work/files_list.json, work/mstscan.json, work/mst_tpl.png). Reads the practice repo only."""
import json, re, shutil, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_dmg  # noqa: E402
import build_frames as bf  # noqa: E402
import recolor_header as rh  # noqa: E402
import wm  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parents[1] / "backend" / "storage" / "exams"
OUT = ROOT / "out_files"
LABELS = {"7276": "ESSAY", "7321": "ESSAY", "7715": "ESSAY", "7497": "READING"}  # every other paper page: PRACTICAL EXAM
NARROW_MARK = "7349"  # its stamp is small and scores under the normal threshold
G7558 = {  # question: (question text, options). C and D are completed from the visible ends (user 2026-11-30: rewriting hidden text is allowed)
    "Q1": ("Which of the following is the best title for this passage?", ["How to become an art therapist", "The rising popularity of art classes", "The connection between mind and body", "The healing power of art therapy"]),
    "Q2": ("What has led to the rise of art therapy?", ["the failure of physical medicine and therapy", "new insights into the mind-body connection", "the lack of doctors to perform surgeries", "the growing number of people feeling stressed"]),
    "Q3": ("How does an art therapist differ from a traditional art teacher?", ["They prioritize expression over beauty.", "They ignore patients’ emotional state.", "They are more professional trainers.", "They focus on improving artistic skills."]),
    "Q4": ("According to paragraph B, what is the primary focus of art therapy?", ["using the creative process to express emotions", "developing necessary skills to become an artist", "learning how to create beautiful paintings", "using various modern digital art tools"]),
    "Q5": ("What effect does creating art have?", ["It decreases dopamine in the brain.", "It reduces stress hormone levels.", "It prevents depression from starting.", "It takes time to treat chronic pain."]),
    "Q6": ("How does art therapy help older adults with dementia?", ["It helps them to restore the ability to speak clearly.", "It forces the brain to focus on remembering names.", "It uses the creative process to aid communication.", "It helps them stay involved in modern society."]),
    "Q7": ("What is the main idea of paragraph D?", ["Traditional architecture is much better for patients.", "Hospitals are becoming larger and more modern.", "Architecture and art improve patient recovery outcomes.", "Patients are encouraged to decorate their own rooms."]),
    "Q8": ("Which statement about distraction therapy is supported by the text?", ["It helps children avoid scary medical procedures.", "It helps children remove their fear of hospitals.", "It improves children’s ability to concentrate.", "It reduces discomfort during medical procedures."]),
    "Q9": ("What is NOT true about social prescribing?", ["It is used in addition to traditional medicine.", "It removes the need for traditional medicine.", "It aims to reduce social isolation.", "It enhances mental health through social belonging."]),
    "Q10": ("What does the author suggest about art therapy in paragraph G?", ["It requires no previous artistic skill.", "It is designed for professional artists.", "It only helps with some kinds of stress.", "It guarantees the absence of diseases."]),
}
L7558 = ["6. The Teenage Years: A Time of Change", "7. Open Conversation as a solution", "8. The Importance of Developing Digital Wisdom",
         "9. Body Image and Self-Esteem", "10. The Effect of Media"]


def add_header(img, label):
    w, h = img.size
    hh = bf.HDR_H if w >= 900 else max(round(bf.HDR_H * w / 900), 14)
    out = Image.new("RGB", (w, h + hh + 1), "white")
    d = ImageDraw.Draw(out)
    d.rectangle((0, 0, w, hh - 1), fill=bf.HDR_BG)
    d.line((0, hh, w, hh), bf.HDR_LINE, 1)
    d.rectangle((0, 0, max(round(5 * hh / bf.HDR_H), 2), hh), fill=bf.ACCENT)
    font = ImageFont.truetype(bf.BOLD17.path, max(round(17 * hh / bf.HDR_H), 8))
    d.text((round(30 * hh / bf.HDR_H), hh // 2), label, font=font, fill=bf.LABEL, anchor="lm")
    out.paste(img, (0, hh + 1))
    return out


def blank_corner(img):
    w, h = img.size
    k = w / 1920
    a = np.asarray(img.crop((w - round(230 * k) - 10, h - round(115 * k) - 6, w - round(30 * k), h - round(15 * k))))
    return a.size > 0 and a.min() >= 245


def one(job):
    t, rel, kind, w, marked = job
    src, dst = SRC / t / rel, OUT / t / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    if w < 100 or (kind == "gold" and not marked):
        shutil.copyfile(src, dst)
        return t, rel, "copied"
    img = Image.open(src).convert("RGB")
    done = []
    if marked:
        box = wm.find(img, 0.3 if t == NARROW_MARK else wm.THRESHOLD)
        assert box, (t, rel, "watermark not located")
        img = wm.logo(wm.erase(img, box))
        done.append("logo replaced")
    elif kind != "gold" and blank_corner(img):
        img = wm.logo(img)
        done.append("logo added")
    if kind == "blue":
        a = np.asarray(img).astype(float).copy()
        assert w == 1920 and np.abs(a[10, 600] - rh.BLUE_BG).max() <= 8, (t, rel, "not the blue band")
        hh = bf.HDR_H
        ink = np.clip((rh.luma(rh.BLUE_BG) - rh.luma(a[:hh + 1])) / (rh.luma(rh.BLUE_BG) - rh.luma(rh.BLUE_INK)), 0, 1)[..., None]
        ink[hh - 1:] = 0
        new = np.array(bf.HDR_BG, float) * (1 - ink) + np.array(bf.LABEL, float) * ink
        new[hh] = bf.HDR_LINE
        new[:hh, :6] = bf.ACCENT
        a[:hh + 1] = new
        img = Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8))
        done.append("header recoloured")
    elif kind == "raw":
        img = add_header(img, LABELS.get(t, "PRACTICAL EXAM"))
        done.append("header added")
    img.save(dst, "WEBP", quality=92, method=4)
    return t, rel, "+".join(done)


def exam7558(rows):
    build_dmg.HIDDEN_LINES["7558"] = L7558
    out = {}
    for t, rel, *_ in rows:
        q = "Q" + re.search(r"Q(\d+)\.", rel).group(1)
        src, dst = SRC / t / rel, OUT / t / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        if q in G7558:
            out[q] = build_dmg.reading(src, dst, "READING", *G7558[q])
        else:
            out[q] = build_dmg.whole("7558", src, dst)
    print("7558", len(out), "pages rewritten | heights", min(out.values()), "-", max(out.values()))


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    rows = json.loads((ROOT / "work" / "files_list.json").read_text("utf-8"))
    scan = json.loads((ROOT / "work" / "mstscan.json").read_text("utf-8"))
    marked = {(r[1], r[2].replace("\\", "/").split(f"/exams/{r[1]}/")[1]) for r in scan if r[0] == "files" and r[3]}
    marked |= {(t, rel) for t, rel, *_ in rows if t == NARROW_MARK}
    jobs = [(t, rel, kind, w, (t, rel) in marked) for t, rel, kind, w, h in rows if t != "7558"]
    with ProcessPoolExecutor(8) as ex:
        res = list(ex.map(one, jobs, chunksize=4))
    exam7558([r for r in rows if r[0] == "7558"])
    count = {}
    for *_, what in res:
        count[what] = count.get(what, 0) + 1
    print("pictures", len(res) + sum(r[0] == "7558" for r in rows), "of", len(rows), count)


if __name__ == "__main__":
    main()
