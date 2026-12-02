"""Text of every exam picture -> ocr/<thread>.json (one file per exam, one entry per picture).
  source "read": text already read and checked while building the frames (work/reads, work/lane, work/dmg): reused, not OCRed again
  source "ocr" : local Tesseract (free). Chinese pages also get "text_cjk" from RapidOCR (better on short Chinese options).
A "read" entry whose text says "(See picture)" also gets "ocr_text" read from the picture.
Pictures: out_v2, else out_files, else the practice repo's storage (READ ONLY).
usage: python -I tools/ocr_all.py [thread ...]     all exams without ocr/<thread>.json when no thread is given (safe to stop and rerun)
       python -I tools/ocr_all.py --check          parse check on built frames with known text"""
import glob, json, os, random, re, sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

os.environ["OMP_THREAD_LIMIT"] = "1"
import cv2  # noqa: E402
import numpy as np  # noqa: E402
import pytesseract  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parents[1] / "backend" / "storage" / "exams"
OUT = ROOT / "ocr"
pytesseract.pytesseract.tesseract_cmd = "C:/Program Files/Tesseract-OCR/tesseract.exe"
TESSDATA = (ROOT / "work" / "tessdata").as_posix()
LANGS = {"latin": "eng+vie", "ja": "jpn+vie+eng", "zh": "chi_sim+vie"}
PICTURE = (".webp", ".png", ".jpg", ".jpeg")
_RAPID = []


def rapid(img):
    if not _RAPID:
        from rapidocr_onnxruntime import RapidOCR
        _RAPID.append(RapidOCR(intra_op_num_threads=1, inter_op_num_threads=1))
    res, _ = _RAPID[0](np.asarray(img.convert("RGB")))
    return "\n".join(r[1] for r in res or [])


def gray(path):
    """page without the gold header band and the corner logo"""
    a = np.asarray(Image.open(path).convert("L")).copy()
    h, w = a.shape
    k = w / 1920
    if w >= 400:
        a[: max(round(37 * min(k, 1)), 14)] = 255
        a[h - max(round(130 * k), 1):, w - round(300 * k):][a[h - max(round(130 * k), 1):, w - round(300 * k):] > 120] = 255  # pale logo only
    return a


def mark_blanks(a):
    """Tesseract drops "_______": swap each free-standing long underscore for the word BLANK (turned back into underscores afterwards)"""
    dark = (a < 140).astype(np.uint8)
    runs = cv2.morphologyEx(dark, cv2.MORPH_OPEN, np.ones((1, 36), np.uint8))
    n, _, stats, _ = cv2.connectedComponentsWithStats(runs, connectivity=8)
    spots = [s[:4] for s in stats[1:n] if s[3] <= 3 and s[2] <= 500 and s[1] > 16
             and dark[s[1] - 6:s[1] - 1, s[0]:s[0] + s[2]].sum() == 0 and dark[s[1] + s[3] + 1:s[1] + s[3] + 5, s[0]:s[0] + s[2]].sum() == 0]
    if not spots or len(spots) > 60:
        return a
    img = Image.fromarray(a)
    d = ImageDraw.Draw(img)
    for x, y, w, h in spots:
        size = max(min(int(w / 3.6), 17), 10)
        d.rectangle((x, y - 1, x + w - 1, y + h), fill=255)
        d.text((x + 1, y + h), "BLANK", font=ImageFont.truetype("C:/Windows/Fonts/arial.ttf", size), fill=0, anchor="ls")
    return np.asarray(img)


def columns(a):
    """split at full-height white gutters (reading passage | question), left to right"""
    ink = (a < 190).sum(axis=0)
    xs = np.where(ink > 0)[0]
    if not len(xs):
        return []
    gaps = [(p, q) for p, q in zip(xs, xs[1:]) if q - p >= 40]
    total = ink.sum()
    cuts = [(p + q) // 2 for p, q in gaps if ink[:p + 1].sum() > 0.08 * total and ink[q:].sum() > 0.08 * total]
    edges = [xs[0] - 10] + cuts + [xs[-1] + 11]
    return [a[:, max(p, 0):q] for p, q in zip(edges, edges[1:])]


def chunks(a, limit=2400):
    """cut a tall page at blank rows"""
    rows = (a < 190).any(axis=1)
    out, y = [], 0
    while a.shape[0] - y > limit:
        blank = np.where(~rows[y + limit // 2:y + limit])[0]
        z = y + limit // 2 + int(blank[-1]) if len(blank) else y + limit
        out.append(a[y:z])
        y = z
    out.append(a[y:])
    return [c for c in out if (c < 190).any()]


def tess(a, lang, scale, psm=6):
    ys = np.where((a < 200).any(axis=1))[0]
    if not len(ys):
        return ""
    a = a[max(ys[0] - 12, 0):ys[-1] + 13]
    img = Image.fromarray(a)
    img = img.resize((img.width * scale, img.height * scale), Image.LANCZOS)
    txt = pytesseract.image_to_string(img, lang=lang, config=f"--tessdata-dir {TESSDATA} --psm {psm}")
    return "\n".join(l.rstrip() for l in txt.split("\n") if l.strip())


def ocr(path, kind):
    a = gray(path)
    h, w = a.shape
    if h <= 1500 and w >= 900:
        a = mark_blanks(a)
        parts, scale = columns(a), 3 if kind != "ja" else 2
    else:
        parts, scale = chunks(a), 3 if w < 900 else 2
    text = "\n".join(t for t in (tess(p, LANGS[kind], scale) for p in parts) if t)
    text = re.sub(r"[BE]LANK[A-Z]?", "________", text)
    text = re.sub(r"________(?:[ ]?_{1,7}(?!_))+", "________", text)
    entry = {"source": "ocr", "text": text, **parse(text)}
    if kind == "zh":
        img = Image.fromarray(gray(path))
        entry["text_cjk"] = rapid(img.resize((img.width * 2, img.height * 2), Image.LANCZOS) if img.height <= 1500 else img)
        better = parse(entry["text_cjk"]).get("options", [])
        if better and all(re.search("[一-鿿]", o) for o in better):  # Chinese options: RapidOCR; Vietnamese ones keep their accents
            entry["options"] = better
    return entry


def parse(text):
    """-> {"choose", "stem", "options"} when the page is a plain multiple-choice question, else {}"""
    lines = [l.strip(" |") for l in text.split("\n")]
    choose, start = None, 0
    for i, l in enumerate(lines):
        m = re.search(r"\(\s*Choose\s+(\d+)\s+answers?\s*\)", l, re.I)
        if m:
            choose, start = int(m.group(1)), i + 1
            break
    opts, first = [], None
    for i in range(start, len(lines)):
        m = re.match(r"([A-H])\s?[.)]\s*(.*)", lines[i])
        if m and ord(m.group(1)) - 65 == len(opts):
            first = i if first is None else first
            opts.append(m.group(2))
        elif opts and lines[i]:
            opts[-1] = f"{opts[-1]} {lines[i]}".strip()
    if len(opts) < 2:
        return {}
    return {"choose": choose or 1, "stem": [l for l in lines[start:first] if l], "options": opts}


def kind_of(paths):
    """script of an exam, judged on up to 3 pictures"""
    kana = han = 0
    for p in paths[:: max(len(paths) // 3, 1)][:3]:
        a = gray(p)[:1200]
        img = Image.fromarray(a)
        seen = rapid(img)
        n = len(re.findall("[一-鿿]", seen))
        if n >= 2:
            han += n
            kana += len(re.findall("[぀-ヿ]", tess(a, LANGS["ja"], 2)))
    return "ja" if kana >= 6 else "zh" if han >= 4 else "latin"


def load(p):
    return json.loads(p.read_text("utf-8")) if p.exists() else None


def saved(t):
    """{picture name without extension: read dict} from the build steps, most checked source first (later ones only fill gaps)"""
    w = ROOT / "work"
    out = {}

    def add(data, patch=None):
        if isinstance(data, dict) and isinstance(data.get("questions"), dict):
            data = data["questions"]
        if not isinstance(data, dict):
            return
        for k, v in data.items():
            if isinstance(v, dict) and (v.get("stem") or v.get("options") or v.get("question") or v.get("text")):
                out.setdefault(re.sub(r"\.(webp|png|jpe?g)$", "", k), {**v, **((patch or {}).get(k) or {})})

    add(load(w / "reads" / f"{t}.json"))
    for name in (f"ja_{t}", t, f"java_{t}"):
        add(load(w / "lane" / f"{name}.json"), load(w / "lane" / f"{name}_patch.json"))
    dmg = load(w / "dmg" / f"{t}.q.json") or load(w / "dmg" / f"{t}.json")
    if dmg:
        guesses = {}
        for f in sorted((w / "guess").glob("g*.json")):
            for q, row in (load(f).get(t) or {}).items():
                guesses.setdefault(q, {}).update(row)
        q = dmg.get("questions", dmg)
        for k, v in q.items():
            if isinstance(v, dict) and v.get("options"):
                v["options"] = [(guesses.get(k) or {}).get(chr(65 + i), o) for i, o in enumerate(v["options"])]
        add(q)
    add(load(w / "reads" / f"{t}_a.json"), load(w / "reads" / f"{t}_patch.json"))
    return out


def flat(v):
    parts = []
    for key in ("passage", "stem", "question", "text", "options", "items"):
        x = v.get(key)
        for item in x if isinstance(x, list) else [x] if x else []:
            if isinstance(item, str):
                parts.append(f"{chr(65 + x.index(item))}. {item}" if key == "options" else item)
            elif isinstance(item, dict):
                parts.extend(str(s) for s in item.get("code", []))
    return "\n".join(parts)


def pictures(t):
    for base in (ROOT / "out_v2" / t / "images", ROOT / "out_files" / t, SRC / t / "images"):
        found = sorted((p for p in base.rglob("*") if p.suffix.lower() in PICTURE and p.stat().st_size > 0), key=lambda p: [int(s) if s.isdigit() else s for s in re.split(r"(\d+)", p.name)])
        if found:
            return base, found
    return None, []


def exam(t):
    base, found = pictures(t)
    if not found:
        return t, 0, 0, "-", []
    known = saved(t)
    need = [p for p in found if p.stem not in known or "see picture" in flat(known[p.stem]).lower()]
    kind = kind_of(need) if need else "latin"
    questions, bad = {}, []
    for p in found:
        name = p.relative_to(base).as_posix()
        try:
            v = known.get(p.stem)
            if v is None:
                questions[name] = ocr(p, kind)
            else:
                questions[name] = {"source": "read", "text": flat(v), **{k: v[k] for k in ("choose", "stem", "options", "question", "passage") if k in v}}
                if p in need:
                    questions[name]["ocr_text"] = ocr(p, kind)["text"]
        except Exception as e:  # one broken picture must not lose the exam
            bad.append(f"{name}: {type(e).__name__} {e}")
    data = {"thread": t, "pictures_from": base.relative_to(ROOT.parent).as_posix(), "lang": LANGS[kind] if need else None, "questions": questions}
    tmp = OUT / f"{t}.tmp"
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), "utf-8")
    tmp.replace(OUT / f"{t}.json")
    return t, len(found), sum(q["source"] == "ocr" for q in questions.values()), kind, bad


def check():
    def norm(s):
        return re.sub(r"[^0-9a-z]", "", s.lower())

    random.seed(11)
    jobs = []
    for f in glob.glob(str(ROOT / "work" / "reads" / "*.json")):
        t = Path(f).stem
        if t.isdigit():
            for k, v in load(Path(f)).items():
                p = ROOT / "out_v2" / t / "images" / k
                if isinstance(v, dict) and v.get("options") and not any((v.get("flags") or {}).values()) and p.exists() and not re.search("[ăâđơư]", json.dumps(v, ensure_ascii=False)):
                    jobs.append((p, v))
    jobs = random.sample(jobs, 200)
    with ProcessPoolExecutor(8) as ex:
        res = list(ex.map(ocr, [p for p, _ in jobs], ["latin"] * len(jobs), chunksize=4))
    parsed = same = blanks = want_blanks = 0
    for (p, v), r in zip(jobs, res):
        if len(r.get("options", [])) == len(v["options"]):
            parsed += 1
            same += all(norm(a) == norm(str(b)) for a, b in zip(r["options"], v["options"]))
        if "___" in flat(v):
            want_blanks += 1
            blanks += "___" in r["text"]
    print(f"pages 200 | option count right {parsed} | every option equal {same} | pages with a blank kept {blanks}/{want_blanks}")


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if sys.argv[1:] == ["--check"]:
        return check()
    OUT.mkdir(exist_ok=True)
    todo = sys.argv[1:] or [t for t in sorted(os.listdir(SRC)) if not (OUT / f"{t}.json").exists()]
    done, failures = 0, []
    with ProcessPoolExecutor(8) as ex:
        for f in as_completed([ex.submit(exam, t) for t in todo]):
            t, n, read, kind, bad = f.result()
            done += 1
            failures += [f"{t}/{b}" for b in bad]
            print(f"{done}/{len(todo)} {t}: {n} pictures, {read} OCRed, {kind}" + (f" | FAILED {len(bad)}" if bad else ""), flush=True)
    print("finished | exams", done, "| failed pictures", len(failures))
    for line in failures:
        print("  ", line)


if __name__ == "__main__":
    main()
