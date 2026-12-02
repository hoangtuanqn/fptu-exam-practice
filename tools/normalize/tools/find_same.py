"""Find the SAME question (text match) in another built exam and use it for a broken slot (user rule 2026-11-29: a question can sit in many exams; before a random
borrow, look for the broken question itself in the other exams).
usage: python -I tools/find_same.py <thread> <slot file name> [--dry] [--min 0.8]
Searches work/reads/<other>.json of every built exam (out_v2) for a question whose stem+options are >= min similar to the broken one (raw read of this exam),
that is readable (no unreadable/formula flag, no [?]); a figure/table candidate brings its cropped asset along. Writes the patch, copies the asset, logs
work/borrowed.tsv (kind 'same') and prints the source. Exit text 'no match' when none (then use tools/borrow.py = random same-subject question)."""
import difflib, glob, json, os, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
READS = ROOT / "work" / "reads"


def norm(q):
    t = " ".join(x for x in q["stem"] if isinstance(x, str)) + " | " + " | ".join(sorted(str(o) for o in q["options"]))
    return re.sub(r"[^a-z0-9|]+", " ", t.lower()).strip()


def raw(thread, slot):
    for f in sorted(glob.glob(str(READS / f"{thread}_[abcd].json"))):
        d = json.loads(Path(f).read_text("utf-8"))
        if slot in d:
            return d[slot]
    return None


def main():
    thread, slot = sys.argv[1], sys.argv[2]
    mn = float(sys.argv[sys.argv.index("--min") + 1]) if "--min" in sys.argv else 0.8
    me = raw(thread, slot)
    if not me:
        print("no raw read for", thread, slot); return
    mine = norm(me)
    own = json.loads((READS / f"{thread}.json").read_text("utf-8")) if (READS / f"{thread}.json").exists() else {}
    own_hash = {v["hash"] for k, v in own.items() if k != slot}
    best = None
    for t in sorted(os.listdir(ROOT / "out_v2")):
        rf = READS / f"{t}.json"
        if t == thread or not rf.exists():
            continue
        for name, v in json.loads(rf.read_text("utf-8")).items():
            fl = v.get("flags") or {}
            if fl.get("unreadable") or fl.get("formula") or any("[?]" in str(o) for o in v["options"]) or v["hash"] in own_hash:
                continue
            if abs(len(v["options"]) - len(me["options"])) > 0:
                continue
            r = difflib.SequenceMatcher(None, mine, norm(v)).ratio()
            if r < mn:
                continue
            if (fl.get("figure") or fl.get("table")) and not (ROOT / "work" / "assets" / t / (Path(name).stem + ".png")).exists():
                continue
            if not best or r > best[0]:
                best = (r, t, name, v)
    if not best:
        print(f"{thread} {slot}: no match"); return
    r, t, name, v = best
    print(f"{thread} {slot}: same as {t}/{name} (similarity {r:.2f}): {v['stem'][0][:90] if isinstance(v['stem'][0], str) else ''}")
    if "--dry" in sys.argv:
        return
    pf = READS / f"{thread}_patch.json"
    patch = json.loads(pf.read_text("utf-8")) if pf.exists() else {}
    patch[slot] = {"stem": v["stem"], "options": v["options"], "choose": v.get("choose") or 1, "choose_line": v.get("choose_line", True), "flags": v.get("flags", {})}
    pf.write_text(json.dumps(patch, ensure_ascii=False), "utf-8")
    src = ROOT / "work" / "assets" / t / (Path(name).stem + ".png")
    if src.exists():
        dst = ROOT / "work" / "assets" / thread; dst.mkdir(parents=True, exist_ok=True)
        shutil.copy(src, dst / (Path(slot).stem + ".png"))
    with open(ROOT / "work" / "borrowed.tsv", "a", encoding="utf-8") as f:
        f.write(f"{thread}\t{slot}\t{t}\t{name.split('.')[0].lstrip('Q')}\tsame\n")


main()
