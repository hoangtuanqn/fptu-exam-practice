"""Judge the saved text of the questions re-read from the originals: S = saved text, H = Haiku read of the original (work/check3/reads),
O = local OCR of the original (work/check/source.json). Choose line, option letters, spacing and formula typing do not count.
A place where S stands alone against H and O (both agree) is a probable real mistake of the saved text (so of the new picture too).
A place where S differs from H and O disagrees with both is "unsure". -> work/check3/judge.json, summary printed.
usage: python -I tools/source_judge.py [--show N] [--selftest]"""
import glob, json, re, sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_final import tokens  # noqa: E402
from check_source import fold  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
ACCENT = re.compile("[À-ỹ]")


def clean(s):
    s = re.sub(r"(?m)^((?:\*\*)?)\(\d{4,6}\)\s*", r"\1", s.replace("**", ""))
    keep = [l for l in s.split("\n") if not re.match(r"\W*\(?\s*Choose\s+\d+\s+answers?\s*\)?\s*$", l.strip(), re.I)]
    return "\n".join(re.sub(r"^\s*[A-H]\s?[.)]\s+", "", l) for l in keep)


def judge(saved, haiku, ocr):
    """-> ("same" | "wrong" | "unsure", [[saved piece, haiku piece], ...])"""
    s, h, o = clean(saved), clean(haiku), clean(ocr)
    ns, nh = tokens(s, True)[0], tokens(h, True)[0]
    if ns == nh or ns in nh:
        return "same", []
    # a place counts only where the saved text and the Haiku read differ
    import difflib
    ops = [x for x in difflib.SequenceMatcher(None, ns, nh, autojunk=False).get_opcodes() if x[0] != "equal"]
    fs, fo = fold(s), fold(o)
    wrong, unsure = [], []
    for op, i1, i2, j1, j2 in ops:
        if op == "insert" and (i1 == 0 or i1 == len(ns)):
            continue  # extra text around the question (picture, screen furniture)
        a, b = i1 - 12, i2 + 12
        mine, theirs = ns[max(a, 0):b], nh[max(j1 - 12, 0):j2 + 12]
        in_ocr = lambda t: len(fold(t)) > 6 and fold(t) in fo
        accent = ACCENT.search(ns[i1:i2] + nh[j1:j2])
        if in_ocr(mine) and (not accent or mine in tokens(o, True)[0]):  # accents must be equal, look-alike folding hides them
            continue  # local OCR of the original shows the saved wording
        (wrong if in_ocr(theirs) else unsure).append([mine, theirs])
    return ("wrong" if wrong else "unsure" if unsure else "same"), wrong or unsure


def selftest():
    q = "The firm paid $5,000 for the machine in the year.\nA. yes\nB. no"
    assert judge(q, q, q)[0] == "same"
    assert judge(q, q.replace("5,000", "9,000"), q)[0] == "same"            # OCR agrees with the saved text
    assert judge(q, q.replace("5,000", "9,000"), q.replace("5,000", "9,000"))[0] == "wrong"
    assert judge(q, q.replace("5,000", "9,000"), "garbage")[0] == "unsure"
    assert judge(q, "(Choose 1 answer)\n" + q, "x")[0] == "same"
    print("selftest ok")


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if "--selftest" in sys.argv:
        return selftest()
    src = json.loads((ROOT / "work" / "check" / "source.json").read_text("utf-8"))
    reads = {}
    for f in glob.glob(str(ROOT / "work" / "check3" / "reads" / "*.json")):
        try:
            reads.update(json.loads(Path(f).read_text("utf-8")))
        except ValueError as e:
            print("bad read file", Path(f).name, e)
    out, count = {}, Counter()
    for key, v in src.items():
        if v["found"] == 1:
            continue
        h = reads.get(key)
        if h is None or str(h).strip() == "SKIPPED":
            state, places, h = "not read", [], ""
        else:
            state, places = judge(v["text"], str(h), v["ocr"])
        count[state] += 1
        if state != "same":
            out[key] = {"state": state, "places": places, "saved": v["text"], "haiku": h, "source": v["source"]}
    (ROOT / "work" / "check3" / "judge.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf-8")
    print("re-read", sum(count.values()), dict(count))
    if "--show" in sys.argv:
        for key, r in [(k, r) for k, r in out.items() if r["state"] == "wrong"][:int(sys.argv[sys.argv.index("--show") + 1])]:
            print(key, r["places"][:3])


if __name__ == "__main__":
    main()
