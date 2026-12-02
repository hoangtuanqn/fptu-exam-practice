"""The saved text of the rebuilt exams against the ORIGINAL pictures (the new pictures are drawn FROM that text, so they cannot show a reading
mistake). Local Tesseract first (free): a question passes when every character of its saved text is found on the original (usual OCR
look-alikes folded together); the rest goes to a Haiku read.
usage: python -I tools/check_source.py [--sample N] -> work/check/source.json {"thread|picture": {"found", "source", "text"}}"""
import difflib, json, os, random, re, sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ocr_all  # noqa: E402
from check_compare import lines_norm  # noqa: E402
from make_sheets import blocks  # noqa: E402
import numpy as np  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
FOLD = str.maketrans({"O": "0", "o": "0", "@": "0", "l": "1", "I": "1", "i": "1", "!": "1", "Z": "2", "z": "2", "?": "2", ",": ".", "S": "5", "s": "5", "g": "9", "q": "9", "B": "8"})


def fold(s):
    return re.sub(r"[.\-_*`'\"^{}]", "", lines_norm(s.replace("**", "")).translate(FOLD))


def sources():
    """[(key, original picture, saved text)] for every saved-text question whose original is known"""
    borrowed = {}
    for line in (ROOT / "work" / "borrowed.tsv").read_text("utf-8").splitlines():
        c = line.split("\t")
        if len(c) >= 4:
            borrowed[(c[0], c[1])] = (c[2], c[3])
    jobs, skipped = [], Counter()
    for f in sorted((ROOT / "ocr").glob("*.json")):
        d = json.loads(f.read_text("utf-8"))
        t = d["thread"]
        mp = ROOT / "work" / "reads" / f"{t}_map.json"
        old = {n: o for o, n in (json.loads(mp.read_text("utf-8")).get("renumbered") or {}).items()} if mp.exists() else {}
        for name, q in d["questions"].items():
            if q["source"] != "read" or "ocr_text" in q:
                continue
            if (t, name) in borrowed:
                skipped["borrowed from another exam"] += 1
                continue
            src = ocr_all.SRC / t / "images" / old.get(name, name)
            if not src.exists():
                skipped["no original with this name"] += 1
                continue
            jobs.append((f"{t}|{name}", src, q["text"]))
    return jobs, skipped


def one(job):
    key, src, text = job
    kind = "ja" if re.search("[぀-ヿ]", text) else "zh" if re.search("[一-鿿]", text) else "latin"
    try:
        parts = blocks(src)
        if not parts:
            parts = [ocr_all.Image.open(src)]
        seen = "\n".join(ocr_all.tess(np.asarray(p.convert("L")), ocr_all.LANGS[kind], 2) for p in parts)
    except Exception as e:
        return key, -1.0, str(src), text, f"{type(e).__name__} {e}"
    want, got = fold(re.sub(r"(?m)^((?:\*\*)?)\(\d{4,6}\)\s*", r"\1", text)), fold(seen)
    if want in got:
        return key, 1.0, str(src), text, seen
    m = difflib.SequenceMatcher(None, want, got, autojunk=False)
    return key, round(sum(b.size for b in m.get_matching_blocks()) / max(len(want), 1), 4), str(src), text, seen


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    jobs, skipped = sources()
    if "--sample" in sys.argv:
        random.seed(3)
        jobs = random.sample(jobs, int(sys.argv[sys.argv.index("--sample") + 1]))
    with ProcessPoolExecutor(8) as ex:
        res = list(ex.map(one, jobs, chunksize=4))
    out = {k: {"found": f, "source": s, "text": t, "ocr": o} for k, f, s, t, o in res}
    (ROOT / "work" / "check" / "source.json").write_text(json.dumps(out, ensure_ascii=False), "utf-8")
    band = Counter("passes" if f == 1 else "99-100%" if f >= .99 else "95-99%" if f >= .95 else "<95%" if f >= 0 else "error" for _, f, *_ in res)
    print("questions", len(res), dict(band), "| not checkable", dict(skipped))


if __name__ == "__main__":
    main()
