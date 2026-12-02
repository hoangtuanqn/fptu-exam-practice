"""Question bank built while reading (rules/MODELS.md section 7): every question that was read keeps its text, text hashes and where it lives, so
the later steps (same question across exams, one answer per question, frequency by year, one image per question) need no new reading.
usage:
  python -I tools/qbank.py add <threadId> [reads.json]     ingest work/reads/<thread>_50.json (or <thread>.json) + the exam row and question ids of the LOCAL DB (read only)
  python -I tools/qbank.py dups [subject]                  questions whose text appears in more than one exam
  python -I tools/qbank.py stats                           counts
Store: work/qbank.db (SQLite, git-ignored). Nothing is written to the practice repo or its database."""
import json, re, sqlite3, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / "work" / "qbank.db"
MYSQL = r"C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin\mysql.exe"  # local, read only
SCHEMA = """
create table if not exists exams (thread text primary key, exam_id text, title text, subject text, term text, year integer, kind text, db_total integer, frames integer);
create table if not exists questions (
  thread text, number integer, db_number integer, db_question_id integer, status text,  -- status: ok | duplicate-of:<number>
  text_hash text, sorted_hash text, stem_hash text, image_hash_hex text,
  choose integer, stem text, options text, reader text, flags text, primary key (thread, number));
create index if not exists q_text on questions(text_hash); create index if not exists q_sorted on questions(sorted_hash); create index if not exists q_stem on questions(stem_hash);
"""



def qnum(s):  # question number of a file name: Q12.webp, Q12-1a2b3c4d.webp (hash suffix) -> 12
    m = re.match(r"Q(\d+)", s)
    return int(m.group(1)) if m else int(re.sub(r"\D", "", s))


def sql(q):
    out = subprocess.run([MYSQL, "-uroot", "-N", "-B", "exam_practice_vps", "-e", q], capture_output=True, text=True, encoding="utf-8").stdout
    return [l.split("\t") for l in out.splitlines() if l]


def term_year(title):
    m = re.search(r"\b(FA|SP|SU)\s*(?:20)?(\d\d)\b", title, re.I)
    return (m[1].upper(), 2000 + int(m[2])) if m else (None, None)


def add(thread, path=None):
    reads = ROOT / "work" / "reads"
    final = Path(path) if path else (reads / f"{thread}_50.json" if (reads / f"{thread}_50.json").exists() else reads / f"{thread}.json")
    rows = json.loads(final.read_text("utf-8"))
    mp = reads / f"{thread}_map.json"
    mapping = json.loads(mp.read_text("utf-8")) if mp.exists() else {"removed": {}, "renumbered": {}}
    new_to_old = {v: k for k, v in mapping["renumbered"].items()}
    (e,) = sql(f"select id,title,ifnull(subject_code,''),ifnull(kind,''),total_questions from exams where thread_id='{thread}'")
    qs = {int(n): (qid, h) for qid, n, h in sql(f"select q.id,q.number,ifnull(hex(q.image_hash),'') from exam_questions q join exams x on x.id=q.exam_id where x.thread_id='{thread}'")}
    term, year = term_year(e[1])
    c = sqlite3.connect(DB); c.executescript(SCHEMA)
    c.execute("insert or replace into exams values (?,?,?,?,?,?,?,?,?)", (thread, e[0], e[1], e[2], term, year, e[3], int(e[4]), len(rows)))
    c.execute("delete from questions where thread=?", (thread,))
    for name, r in rows.items():
        num = qnum(name); old = qnum(new_to_old.get(name, name))
        qid, ih = qs.get(old, (None, ""))
        c.execute("insert into questions values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (thread, num, old, int(qid) if qid else None, "ok", r["hash"], r["hash_sorted_options"], r["stem_hash"], ih, r["choose"], json.dumps(r["stem"], ensure_ascii=False), json.dumps(r["options"], ensure_ascii=False), r.get("reader", ""), json.dumps(r.get("flags", {}))))
    for old_name, why in mapping["removed"].items():  # a removed repeat keeps its DB identity so the DB can be updated later
        old = qnum(old_name); qid, ih = qs.get(old, (None, ""))
        dup = re.sub(r"\D", "", why.split("of")[-1]) or ""
        c.execute("insert or replace into questions values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (thread, -old, old, int(qid) if qid else None, f"duplicate-of:{dup}", None, None, None, ih, None, None, None, "", "{}"))
    c.commit()
    print(f"{thread}: {len(rows)} questions + {len(mapping['removed'])} removed repeat(s) -> {DB.name}")


def dups(subject=None):
    c = sqlite3.connect(DB)
    q = """select q.text_hash, count(distinct q.thread) n, group_concat(q.thread||'#'||q.number||' ('||ifnull(e.term,'?')||ifnull(e.year,'')||')', '  ')
           from questions q join exams e on e.thread=q.thread where q.text_hash is not null {w} group by q.text_hash having n>1 order by n desc"""
    for h, n, where in c.execute(q.format(w=f"and e.subject='{subject}'" if subject else "")):
        print(n, h, where)


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["add"]: add(*a[1:3])
    elif a[:1] == ["dups"]: dups(*a[1:2])
    else:
        c = sqlite3.connect(DB)
        print(c.execute("select count(*) from exams").fetchone(), c.execute("select count(*) from questions").fetchone())
