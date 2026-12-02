"""Compare the independent Haiku check reads (work/check/reads/*.json) with ocr/<thread>.json, picture by picture.
usage: python -I tools/check_compare.py [--show N]
-> work/check/result.json {"thread|picture": {"status": "match"|"diff"|"cjk-match"|"skipped", "similarity", "ocr", "haiku"}} and a summary.
A picture counts only when every one of its pieces has been read. Match = identical after removing spacing, unifying quote / dash /
underscore forms (case, punctuation, digits and accents must be equal)."""
import difflib, glob, json, re, sys, unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHECK = ROOT / "work" / "check"
SAME = str.maketrans({"“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "-", "−": "-", "•": "", "●": "", "○": ""})


def norm(s):
    s = unicodedata.normalize("NFKC", s).translate(SAME)
    s = re.sub(r"_{2,}", "_", s)
    return re.sub(r"[\s|]+", "", s)


def lines_norm(s):
    """without the choose line and the option letters: saved reads do not keep them the same way"""
    keep = [l for l in s.split("\n") if not re.match(r"\W*\(?\s*Choose\s+\d+\s+answers?\s*\)?\s*$", l.strip(), re.I)]
    return norm("\n".join(re.sub(r"^\s*[A-H]\s?[.)]\s*", "", l) for l in keep))


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    blocks = json.loads((CHECK / "blocks.json").read_text("utf-8"))
    reads, broken = {}, []
    for f in sorted(glob.glob(str(CHECK / "reads" / "*.json"))):
        try:
            reads.update(json.loads(Path(f).read_text("utf-8")))
        except ValueError as e:
            broken.append(f"{Path(f).name}: {e}")
    want = {}
    for label, (_, t, name) in blocks.items():
        want.setdefault((t, name), []).append(label)
    result, ocr = {}, {}
    for (t, name), labels in want.items():
        if not all(l in reads for l in labels):
            continue
        if t not in ocr:
            ocr[t] = json.loads((ROOT / "ocr" / f"{t}.json").read_text("utf-8"))["questions"]
        q = ocr[t][name]
        labels.sort(key=lambda l: int(l.rsplit("#", 1)[1]) if "#" in l else 0)
        theirs = "\n".join(str(reads[l]) for l in labels)
        mine = q.get("ocr_text") or q["text"]  # a saved read that only says "(See picture)" is checked on the text taken from its picture
        if any(str(reads[l]).strip() == "SKIPPED" for l in labels):
            status, sim = "skipped", 0.0
        else:
            a, b = lines_norm(mine), lines_norm(theirs)
            sim = 1.0 if a == b else difflib.SequenceMatcher(None, a, b, autojunk=False).ratio()
            status = "match" if a == b else "cjk-match" if q.get("text_cjk") and lines_norm(q["text_cjk"]) == b else "diff"
        result[f"{t}|{name}"] = {"status": status, "similarity": round(sim, 4), "source": q["source"], "ocr": mine, "haiku": theirs}
    (CHECK / "result.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), "utf-8")
    count = Counter(r["status"] for r in result.values())
    done = sum(1 for l in blocks if l in reads)
    print(f"blocks read {done}/{len(blocks)} | pictures compared {len(result)}/{len(want)} | {dict(count)}")
    diffs = [r for r in result.values() if r["status"] == "diff"]
    print("diffs with similarity >= .98:", sum(r["similarity"] >= .98 for r in diffs), "| .90-.98:", sum(.9 <= r["similarity"] < .98 for r in diffs), "| < .90:", sum(r["similarity"] < .9 for r in diffs))
    if broken:
        print("unreadable read files:", broken)
    if "--show" in sys.argv:
        n = int(sys.argv[sys.argv.index("--show") + 1])
        for key, r in [(k, r) for k, r in result.items() if r["status"] == "diff"][:n]:
            a, b = lines_norm(r["ocr"]), lines_norm(r["haiku"])
            ops = [(a[max(i1 - 6, 0):i2 + 6], b[max(j1 - 6, 0):j2 + 6]) for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if op != "equal"]
            print(key, r["similarity"], "| ocr~haiku:", ops[:4])


if __name__ == "__main__":
    main()
