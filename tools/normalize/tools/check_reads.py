"""Free cross-check of the text saved while building the frames (source "read"): local OCR of the same picture, compared.
usage: python -I tools/check_reads.py   -> work/check/reads_vs_ocr.json [{key, group, read, ocr}] for everything that differs; summary printed.
groups: digits (the numbers differ: look first) | figure (every saved word is on the page, the page has more: picture / table text) | other"""
import difflib, json, re, sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ocr_all  # noqa: E402
from check_compare import lines_norm  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def one(job):
    key, path, text = job
    kind = "ja" if re.search("[぀-ヿ]", text) else "zh" if re.search("[一-鿿]", text) else "latin"
    try:
        seen = ocr_all.ocr(path, kind)
    except Exception as e:
        return key, "error", text, str(e)
    a = lines_norm(text.replace("**", ""))
    texts = [seen["text"]] + ([seen["text_cjk"]] if "text_cjk" in seen else [])
    if any(a == lines_norm(t) for t in texts):
        return key, "match", "", ""
    b = lines_norm(seen["text"])
    found = sum(m.size for m in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks())
    nums = Counter(re.findall(r"\d+", text)) - Counter(re.findall(r"\d+", seen["text"]))
    group = "figure" if found >= len(a) else "digits" if nums else "other"
    return key, group, text, seen["text"]


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    jobs = []
    for f in sorted((ROOT / "ocr").glob("*.json")):
        d = json.loads(f.read_text("utf-8"))
        for name, q in d["questions"].items():
            if q["source"] == "read" and "ocr_text" not in q:
                jobs.append((f"{d['thread']}|{name}", ROOT.parent / d["pictures_from"] / name, q["text"]))
    with ProcessPoolExecutor(8) as ex:
        res = list(ex.map(one, jobs, chunksize=8))
    count = Counter(r[1] for r in res)
    (ROOT / "work" / "check" / "reads_vs_ocr.json").write_text(json.dumps([{"key": k, "group": g, "read": a, "ocr": b} for k, g, a, b in res if g != "match"], ensure_ascii=False, indent=1), "utf-8")
    print("saved texts checked", len(res), dict(count))


if __name__ == "__main__":
    main()
