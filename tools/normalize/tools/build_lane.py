"""English listening / reading / fill-in / matching / essay exams: reads (work/lane/<thread>.json) -> out_v2/<thread>/images/Qn.webp.
usage: python -I tools/build_lane.py <thread> ...
Entry: {"label", "choose", "stem": [...], "options": [...], "figure"} or, for a reading passage, {"label": "READING", "passage": [...], "question", "options"}.
work/lane/<thread>_patch.json ({"Qn.webp": {field: value}}) holds the corrections checked on the original. Frames taller than 720 px are normal here
(long notes and passages flow into columns). A text frame never has empty option letters. The practice repo is only read."""
import json, re, sys, tempfile
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_frames  # noqa: E402
import build_from_reads as br  # noqa: E402

ROOT = br.ROOT
SRC = ROOT.parents[1] / "backend" / "storage" / "exams"
LABELS = {"LISTENING", "READING", "MULTIPLE CHOICE", "FILL IN BLANK", "MATCHING", "ESSAY"}


def clean(s):
    s = str(s).replace("$", r"\$")
    return re.sub(r"\.{4,}|…{2,}|_{3,}", "______", s).strip()


def frame(t, name, r):
    """read entry -> (build_frames question, list of problems)"""
    why = []
    stem = [x for x in (clean(x) for x in r.get("passage", r.get("stem", []))) if x]
    opts = [clean(o) for o in r.get("options", [])]
    if all(not o for o in opts):
        opts = []
    label = r.get("label", "READING" if "passage" in r else "")
    if label not in LABELS:
        why.append(f"label {label!r}")
    if not stem or any(not o for o in opts) or len(set(opts)) < len(opts):
        why.append("shape / empty or duplicate option")
    choose = int(r.get("choose", 1)) if opts and label != "MATCHING" else 0
    q = {"label": label, "stem": stem, "options": opts, "choose": choose}
    text = " ".join(stem + opts + [str(r.get("question", ""))])
    if re.search(r"\[\?\]|[□▯-�]", text):
        why.append("unsure / box glyph")
    if re.search(r"(choose|select)\s+(two|three|four|2|3|4)\b|all that apply", text, re.I):
        why.append("several answers asked: check the choose line")
    if "passage" in r:
        qa = r["question"]
        q.update(cols=3, question=[clean(x) for x in qa] if isinstance(qa, list) else clean(qa))
    elif label == "MATCHING":
        q.update(cols=2, question=[])
    fig = ROOT / "work" / "assets" / t / (Path(name).stem + ".png")
    if r.get("figure"):
        if fig.exists():
            q["stem"] = stem + [{"img": f"work/assets/{t}/{fig.name}", "maxw": 880, "maxh": 590}]
        else:
            why.append("figure without a crop")
    return q, why


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    known = br.vocabulary()
    tmp = Path(tempfile.mkdtemp()) / "probe.webp"
    for t in sys.argv[1:]:
        lane = ROOT / "work" / "lane"
        reads = json.loads((lane / f"{t}.json").read_text("utf-8"))
        patch = lane / f"{t}_patch.json"
        for name, fields in (json.loads(patch.read_text("utf-8")) if patch.exists() else {}).items():
            reads[name].update(fields)
        want = {f.name for f in (SRC / t / "images").glob("Q*.webp")}
        if want != set(reads):
            print(t, "READ MISMATCH missing", sorted(want - set(reads)), "extra", sorted(set(reads) - want))
        out = ROOT / "out_v2" / t / "images"
        out.mkdir(parents=True, exist_ok=True)
        words = Counter(w.lower() for r in reads.values() for w in set(br.WORD.findall(json.dumps(r, ensure_ascii=False))))
        tall = []
        for name in sorted(set(reads) & want, key=br.qnum):
            q, why = frame(t, name, reads[name])
            text = " ".join([x for x in q["stem"] if isinstance(x, str)] + q["options"] + [str(q.get("question", ""))])
            odd = [w for w in br.WORD.findall(text) if len(w) > 2 and not w.isupper() and w.lower() not in known and words[w.lower()] < 3]
            if odd:
                why.append("odd words " + " ".join(dict.fromkeys(odd)))
            if why:
                print(f"  {t}/{name[:-5]}: {'; '.join(why)}")
            if "cols" not in q:  # one column while it fits 720 px, else two columns (options in the second one)
                y, h = build_frames.draw(dict(q, stem=list(q["stem"])), str(tmp))
                if (h > 720 or y > h - 20) and not any(isinstance(x, dict) for x in q["stem"]):
                    q["cols"] = 2
                    if q["options"]:
                        q["question"] = []
            y, h = build_frames.draw(q, str(out / name))
            assert y <= h, (t, name, "text below the frame", y, h)
            if h > 720:
                tall.append((name[:-5], h))
        print(t, len(set(reads) & want), "of", len(want), "frames", "| tall", tall)


if __name__ == "__main__":
    main()
