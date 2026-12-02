"""Final text of every OCRed picture from three reads, decided character by character.
  A = local OCR (work/check/result.json "ocr"), B = first Haiku check read ("haiku"), C = third read of the differing pictures (work/check2/reads)
  Base is B. Where B stands alone (A and C agree with each other, not with B) their text replaces it; where B agrees with A or with C it stays.
  Where all three differ B stays and the place is listed as doubtful.
-> ocr/<thread>.json: "text" (or "ocr_text") = final, "text_local" = the local OCR text, "check": "agreed" | "doubt" | "one-read",
   "doubt": [[B, A, C], ...]; work/check/DOUBT.md lists every doubtful picture.
usage: python -I tools/check_final.py [--selftest]   (safe to rerun)"""
import difflib, glob, json, sys, unicodedata
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_compare import SAME  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


MATH = str.maketrans({"∑": "Σ", "⟶": "→", "∏": "Π", "·": ".", "⋅": "."})


def tokens(s, math=False):
    """comparable characters of a text and where each one sits in it. math: formulas are typed in different ways ("x^2" / "x²"),
    so the marks ^ _ { } do not count"""
    chars, at = [], []
    for i, c in enumerate(s):
        for d in unicodedata.normalize("NFKC", c).translate(SAME).translate(MATH if math else {}):
            if math and d in "^_{}":
                continue
            if d.isspace() or d == "|" or (d == "_" and chars and chars[-1] == "_"):
                if d == "_":
                    at[-1] = (at[-1][0], i + 1)
                continue
            chars.append(d)
            at.append((i, i + 1))
    return "".join(chars), at


def mapping(ops, p, end):
    """position in the other text matching base position p; `end` picks the side of an insertion"""
    hits = [j1 + p - i1 for op, i1, i2, j1, j2 in ops if op == "equal" and i1 <= p <= i2]
    if hits:
        return max(hits) if end else min(hits)
    return ops[-1][4] if ops and p >= ops[-1][2] else 0


def merge(b, a, c, math=False):
    """-> (final text, [[base piece, a piece, c piece] where all three differ])"""
    nb, atb = tokens(b, math)
    others = []
    for x in (a, c):
        nx, atx = tokens(x, math)
        others.append((nx, atx, difflib.SequenceMatcher(None, nb, nx, autojunk=False).get_opcodes()))
    spans = sorted((i1, i2) for _, _, ops in others for op, i1, i2, _, _ in ops if op != "equal")
    clusters = []
    for i1, i2 in spans:
        if clusters and i1 <= clusters[-1][1]:
            clusters[-1][1] = max(clusters[-1][1], i2)
        else:
            clusters.append([i1, i2])
    edits, doubt = [], []
    for i1, i2 in clusters:
        seen = []
        for nx, atx, ops in others:
            j1 = 0 if i1 == 0 else mapping(ops, i1, False)
            j2 = len(nx) if i2 == len(nb) else mapping(ops, i2, True)
            seen.append((nx[j1:j2], j1, j2, atx))
        mine = nb[i1:i2]
        (va, _, _, _), (vc, j1, j2, atc) = seen
        if mine in (va, vc):
            continue
        start = atb[i1][0] if i1 < len(atb) else len(b)
        stop = atb[i2 - 1][1] if i2 > i1 else start
        if va == vc:
            edits.append((start, stop, c[atc[j1][0]:atc[j2 - 1][1]] if j2 > j1 else ""))
        else:
            doubt.append([b[start:stop], va, vc])
    for start, stop, new in reversed(edits):
        b = b[:start] + new + b[stop:]
    return b, doubt


def selftest():
    assert merge("pay 900000 now", "pay 500000 now", "pay 500000 now") == ("pay 500000 now", [])
    assert merge("A. I/O\nB. x", "A. l/O\nB. x", "A. I/O\nB. x") == ("A. I/O\nB. x", [])
    assert merge("abc", "abc", "abd") == ("abc", [])
    assert merge("code 7 end", "code 1 end", "code 4 end")[1] == [["7", "1", "4"]]
    assert merge("we go", "we do go", "we do go")[0].replace(" ", "") == "wedogo"
    assert merge("we do go", "we go", "we go")[0].split() == ["we", "go"]
    assert merge("x² + a_1", "garbage", "x^2 + a1", math=True)[1] == []
    assert merge("x^2", "y", "x^3", math=True)[1] != []
    print("selftest ok")


def reads_of(folder):
    out = {}
    for f in sorted(glob.glob(str(ROOT / "work" / folder / "reads" / "*.json"))):
        for k, v in json.loads(Path(f).read_text("utf-8")).items():
            if str(v).strip() != "SKIPPED":
                out[k] = str(v)
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if "--selftest" in sys.argv:
        return selftest()
    from ocr_all import parse
    first = json.loads((ROOT / "work" / "check" / "result.json").read_text("utf-8"))
    third = reads_of("check2")
    pieces = {}
    for label, (_, t, name) in json.loads((ROOT / "work" / "check2" / "blocks.json").read_text("utf-8")).items():
        pieces.setdefault(f"{t}|{name}", []).append(label)
    count, report, by_exam = Counter(), [], {}
    for key, r in first.items():
        by_exam.setdefault(key.split("|", 1)[0], []).append((key.split("|", 1)[1], key, r))
    for t, rows in sorted(by_exam.items()):
        path = ROOT / "ocr" / f"{t}.json"
        data = json.loads(path.read_text("utf-8"))
        for name, key, r in rows:
            q = data["questions"][name]
            field = "ocr_text" if "ocr_text" in q else "text"
            a, b, doubt = r["ocr"], r["haiku"], []
            labels = sorted(pieces.get(key, []), key=lambda l: int(l.rsplit("#", 1)[1]) if "#" in l else 0)
            c = "\n".join(third[l] for l in labels) if labels and all(l in third for l in labels) else None
            if r["status"] in ("match", "cjk-match"):
                text, state = b, "agreed"
            elif r["status"] == "skipped":
                text, state = (c, "one-read") if c else (a, "one-read")
            elif c is None:
                text, state = b, "one-read"
            else:
                text, doubt = merge(b, a, c, math=field == "ocr_text")
                state = "doubt" if doubt else "agreed"
            q.setdefault("text_local", a)
            q[field], q["check"] = text, state
            q.pop("doubt", None)
            if doubt:
                q["doubt"] = doubt
            if q["source"] == "ocr":
                for k in ("choose", "stem", "options"):
                    q.pop(k, None)
                q.update(parse(text))
            count[state] += 1
            if state != "agreed":
                report.append((t, name, state, len(doubt), doubt[:3]))
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1), "utf-8")
    lines = ["# Pictures whose text is not confirmed by two reads", "", "`doubt` places: [first check read] / [local OCR] / [third read]", ""]
    for t, name, state, n, sample in report:
        lines.append(f"- {t} `{name}`: {state}" + (f", {n} place(s): " + "; ".join(f"[{x}] / [{y}] / [{z}]" for x, y, z in sample).replace("\n", " ") if n else ""))
    (ROOT / "work" / "check" / "DOUBT.md").write_text("\n".join(lines) + "\n", "utf-8")
    sizes = Counter("1" if n == 1 else "2-3" if n <= 3 else "4-10" if n <= 10 else ">10" for _, _, s, n, _ in report if s == "doubt")
    print("pictures", sum(count.values()), dict(count), "| doubtful places per picture", dict(sizes))


if __name__ == "__main__":
    main()
