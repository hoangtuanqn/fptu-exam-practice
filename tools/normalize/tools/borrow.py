"""Fill a slot of an exam with a question borrowed from another exam of the same subject (user rule, 2026-11-29: every exam keeps its full 50/60 questions).
usage: python -I tools/borrow.py <thread> <slot file name> [--dry]
Picks, from work/qbank.db, the question of the same subject that is NOT yet in this exam (text / option-shuffled / stem hash), has no figure/table/unreadable flag,
and appears in the most exams (high-yield first). Writes the text into work/reads/<thread>_patch.json for the slot, removes the slot from <thread>_drop.json,
and logs the source in work/borrowed.tsv (the borrowed question's answer must come from its source question when the database is updated)."""
import json, sqlite3, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
READS = ROOT / "work" / "reads"


def pick(thread):
    c = sqlite3.connect(ROOT / "work" / "qbank.db")
    row = c.execute("select subject from exams where thread=?", (thread,)).fetchone()
    if row:
        subj = row[0]
        mine = c.execute("select text_hash, sorted_hash, stem_hash from questions where thread=?", (thread,)).fetchall()
    else:  # exam not in qbank.db yet (local MySQL was off): subject from the queue, hashes from the reads
        subj = next(l.split("	")[2] for l in (ROOT / "work" / "queue2.tsv").read_text("utf-8").splitlines() if l.split("	")[1] == thread)
        rd = json.loads((READS / f"{thread}.json").read_text("utf-8"))
        mine = [(v["hash"], v["hash_sorted_options"], v["stem_hash"]) for v in rd.values()]
    h1 = {r[0] for r in mine}; h2 = {r[1] for r in mine}; h3 = {r[2] for r in mine}
    bt = ROOT / "work" / "borrowed.tsv"
    used = {f"{l.split(chr(9))[2]}#{l.split(chr(9))[3]}" for l in bt.read_text("utf-8").splitlines()} if bt.exists() else set()
    rows = c.execute("""select q.thread,q.number,q.db_question_id,q.text_hash,q.sorted_hash,q.stem_hash,q.choose,q.stem,q.options,q.flags,e.year,
                        (select count(distinct q2.thread) from questions q2 where q2.text_hash=q.text_hash) n
                        from questions q join exams e on e.thread=q.thread
                        where e.subject=? and q.thread!=? and q.status='ok' and q.text_hash is not null
                        order by n desc, e.year desc, q.thread, q.number""", (subj, thread)).fetchall()
    for r in rows:
        th, num, qid, t1, t2, t3, ch, stem, opts, flags, year, n = r
        fl = json.loads(flags or "{}")
        if t1 in h1 or t2 in h2 or t3 in h3 or f"{th}#{num}" in used:
            continue
        if fl.get("figure") or fl.get("table") or fl.get("unreadable") or fl.get("formula"):
            continue
        o = json.loads(opts)
        if not 2 <= len(o) <= 6 or any("[?]" in str(x) for x in o):
            continue
        return dict(src_thread=th, src_number=num, src_qid=qid, choose=ch or 1, stem=json.loads(stem), options=o, flags=fl, exams=n, year=year)
    # fallback: exams of the subject that are built but not in qbank.db yet (local MySQL was off): take them from their reads
    subj_threads = [l.split("	")[1] for l in (ROOT / "work" / "queue2.tsv").read_text("utf-8").splitlines() if l.split("	")[2] == subj]
    for th in subj_threads:
        rf = READS / f"{th}.json"
        if th == thread or not rf.exists():
            continue
        for name, v in json.loads(rf.read_text("utf-8")).items():
            fl = v.get("flags") or {}
            if v["hash"] in h1 or v["hash_sorted_options"] in h2 or v["stem_hash"] in h3 or f"{th}#{name}" in used:
                continue
            if fl.get("figure") or fl.get("table") or fl.get("unreadable") or fl.get("formula") or fl.get("code"):
                continue
            o = v["options"]
            if not 2 <= len(o) <= 6 or any("[?]" in str(x) for x in o) or len(set(map(str, o))) != len(o):
                continue
            return dict(src_thread=th, src_number=name.split(".")[0].lstrip("Q"), src_qid="", choose=v.get("choose") or 1, stem=v["stem"], options=o, flags=fl, exams=1, year="")
    return None


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # Windows console (cp1258) cannot print every Vietnamese letter
    thread, slot = sys.argv[1], sys.argv[2]
    p = pick(thread)
    if not p:
        print("no candidate"); return
    print(f"{thread} {slot} <- {p['src_thread']}#{p['src_number']} (in {p['exams']} exams, {p['year']}): {p['stem'][0][:90]}")
    if "--dry" in sys.argv:
        return
    pf = READS / f"{thread}_patch.json"
    patch = json.loads(pf.read_text("utf-8")) if pf.exists() else {}
    patch[slot] = {"stem": p["stem"], "options": p["options"], "choose": p["choose"], "choose_line": True, "flags": p["flags"]}
    pf.write_text(json.dumps(patch, ensure_ascii=False), "utf-8")
    df = READS / f"{thread}_drop.json"
    if df.exists():
        d = [x for x in json.loads(df.read_text("utf-8")) if x != slot]
        df.write_text(json.dumps(d), "utf-8") if d else df.unlink()
    for stale in (READS / f"{thread}_map.json", READS / f"{thread}.json"):
        if stale.exists():
            stale.unlink()
    with open(ROOT / "work" / "borrowed.tsv", "a", encoding="utf-8") as f:
        f.write(f"{thread}\t{slot}\t{p['src_thread']}\t{p['src_number']}\t{p['src_qid']}\n")


main()
