"""check.py <lesson folder> <chN.json> <N>: every question in exactly one part, same answer or empty, figures exist."""
import sys, re, json, pathlib

folder, export, chapter = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), int(sys.argv[3])
want = {q["key"]: q["answer"] for q in json.loads(export.read_text("utf-8"))["questions"]}
seen, bad, slugs = [], [], []
for f in sorted(folder.glob(f"ch{chapter:02d}-*.md")):
    _, head, body = re.split(r"^---[ \t]*\r?$", f.read_text("utf-8-sig"), maxsplit=2, flags=re.M)
    h = json.loads(head)
    slugs.append(h["slug"])
    assert h["chapter"] == chapter and h["title"] and h["position"] and re.fullmatch(r"[a-z0-9-]+", h["slug"]), f.name
    for q in h["questions"]:
        seen.append(q["key"])
        if q["key"] not in want or q["answer"] not in ("", want[q["key"]]):
            bad.append((f.name, q["key"][:8]))
    bad += [(f.name, x) for x in re.findall(r"\(slide:([^)]+)\)", body) if not (folder / "figures" / x).exists()]
    print(f.name, len(h["questions"]), "questions")
missing = [k[:8] for k in want if k not in seen]
twice = sorted({k[:8] for k in seen if seen.count(k) > 1})
print("missing", missing, "\ntwice", twice, "\nbad (extra question, other answer or missing figure)", bad, "\nduplicate slugs", len(slugs) != len(set(slugs)))
