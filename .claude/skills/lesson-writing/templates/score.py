"""score.py <work folder>: compare the learner answers with the key, write review/fix-chNN.json per chapter."""
import sys, json, pathlib, collections

work = pathlib.Path(sys.argv[1])
review = work / "review"
key = json.loads((work / "review-key.json").read_text("utf-8"))
out = {}
for f in review.glob("out-ch*.json"):
    out.update(json.loads(f.read_text("utf-8")))
norm = lambda a: " ".join(sorted(a.replace(",", " ").split()))
total, right_count, fix = collections.Counter(), collections.Counter(), collections.defaultdict(list)
print("answered", len(out), "of", len(key), "missing", [k for k in key if k not in out])
for qid, stored in key.items():
    r = out.get(qid, {"answer": "", "taught": "no", "why": "no output"})
    chapter = qid[:4]
    right = norm(r["answer"]) == norm(stored) if stored else None
    if stored:
        total[chapter] += 1
        right_count[chapter] += right
    if right is False or r["taught"] != "yes":
        fix[chapter].append({"id": qid, "learner": r["answer"], "stored": stored or "(unsettled)", "right": right, "taught": r["taught"], "why": r["why"]})
for chapter in sorted(total):
    print(chapter, f"{right_count[chapter]}/{total[chapter]} right, {len(fix[chapter])} to fix")
for chapter, rows in fix.items():
    (review / f"fix-{chapter}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), "utf-8")
