"""REHEARSAL for the VPS: the same sync as sync_local.py, run on a COPY of the VPS storage (work/prodsync/mirror) and a COPY of the VPS database (exam_practice_prodcopy). Never touches the VPS itself.
usage: python -I tools/sync_local.py backup | plan | apply | verify
  backup : mysqldump + every storage file that will change -> work/backup_local_20261201/
  plan   : read only; writes work/sync_plan.json + work/sync_local.sql and prints the summary
  apply  : pictures, then the SQL in one transaction, then ans.txt (needs backup + plan; refuses to run twice)
  verify : storage == outputs, DB rows == pictures, answers of borrowed slots == their source
Never touches the VPS."""
import gzip, hashlib, json, re, shutil, subprocess, sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ST = ROOT / 'work' / 'prodsync' / 'mirror' / 'exams'  # copy of the VPS storage
BAK = ROOT / 'work' / 'prodsync' / 'backup_mirror'
BIN = Path(r'C:\laragon\bin\mysql\mysql-8.4.3-winx64\bin')
DB = 'exam_practice_prodcopy'  # copy of the VPS database
MY = [str(BIN / 'mysql.exe'), '-uroot', '--default-character-set=utf8mb4', '--connect-timeout=30']
PLAN = ROOT / 'work' / 'prodsync' / 'sync_plan.json'
SQL = ROOT / 'work' / 'prodsync' / 'sync_prod.sql'
DONE = ROOT / 'work' / 'prodsync' / 'sync_prod.done'
EXPECTED_DELETE = {'1579': {'Q51.webp'}, '5338': {'Q61.webp'}, '5428': {f'Q{n}.webp' for n in range(31, 42)},
                   '5569': {f'Q{n}-2.webp' for n in range(1, 6)}, '6097': {'Q51.webp', 'Q52.webp'},
                   # stray 64 px emoji pictures: removed from the local storage earlier, still on the VPS
                   '1599': {'Q51.webp'}, '2315': {'Q51.webp', 'Q52.webp'}, '2478': {'Q51.webp'}, '4403': {'Q51.webp'}}
ANSWER_FIXES = {('7548', 'Q18.webp'): 'C'}  # stored answer conflicted with the visible text (HANDOFF)
NUMBERED = ['question_explanations', 'saved_questions', 'answer_reports', 'exam_comments', 'exam_question_likes',
            'exam_question_votes', 'explanation_feedback', 'explanation_purchases', 'review_items']


def query(q):
    r = subprocess.run(MY + ['-N', '-B', '--raw', DB, '-e', q], capture_output=True, text=True, encoding='utf-8')
    if r.returncode:
        raise SystemExit(r.stderr)
    return [l.split('\t') for l in r.stdout.split('\n') if l]


def lit(s):
    return "''" if s == '' else f"CONVERT(X'{s.encode('utf-8').hex()}' USING utf8mb4) COLLATE utf8mb4_unicode_ci"


def out_name(t, name):
    """storage name of an output picture (storage names are kept: the database points at them)"""
    if t == '6161':
        return f'MAD101_SP26_FE ({name[1:-5]}).webp'
    if t == '7818' and name == 'Q6-87fcccb.webp':
        return 'Q6-87fccccb.webp'
    return name


def file_plan():
    """-> ({storage path: output path}, {thread: names to delete})"""
    copy, delete = {}, {}
    for d in sorted(p for p in (ROOT / 'out_v2').iterdir() if p.is_dir()):
        names = {out_name(d.name, p.name): p for p in (d / 'images').glob('*.webp')}
        have = {p.name for p in (ST / d.name / 'images').iterdir()}
        assert set(names) <= have, (d.name, sorted(set(names) - have))
        for n, p in names.items():
            copy[ST / d.name / 'images' / n] = p
        if have - set(names):
            delete[d.name] = have - set(names)
    assert delete == EXPECTED_DELETE, delete
    for p in (ROOT / 'out_files').rglob('*'):
        if p.is_file():
            dst = ST / p.relative_to(ROOT / 'out_files')
            assert dst.is_file(), dst
            copy[dst] = p
    return copy, delete


def read_db():
    exams = {t: {'id': i, 'total': int(n), 'q': {}} for i, t, n in query('select id,thread_id,total_questions from exams')}
    for t, qid, n, name, path, ans, ref, hh, topic, ht in query(
            "select x.thread_id,q.id,q.number,q.name,q.image_path,q.answer,q.is_reference,ifnull(hex(q.image_hash),'-'),ifnull(hex(q.topic),'-'),q.topic is null "
            'from exam_questions q join exams x on x.id=q.exam_id'):
        exams[t]['q'][path.split('/')[-1]] = {'id': int(qid), 'n': int(n), 'name': name, 'ans': ans, 'ref': int(ref), 'hash': hh, 'topic': topic}
    return exams


def renumber(exams, delete):
    """per exam whose rows go away or move: {thread: {'gone': [old numbers], 'move': {old: new}, 'files': {old file: new file}}}"""
    out = {}
    mapped = {}
    for t in ('1579', '6097'):
        mapped[t] = json.loads((ROOT / 'work' / 'reads' / f'{t}_map.json').read_text('utf-8'))
    for t, e in exams.items():
        if not (ROOT / 'out_v2' / t).is_dir():
            continue
        names = {out_name(t, p.name) for p in (ROOT / 'out_v2' / t / 'images').glob('*.webp')}
        if t in mapped:  # pictures shifted down: the row of a removed repeat goes, the others follow their picture
            removed, moved = set(mapped[t]['removed']), mapped[t]['renumbered']
            gone = {e['q'][f]['n'] for f in removed}
            move, files = {}, {}
            for f, q in e['q'].items():
                if f in removed:
                    continue
                new_file = moved.get(f, f)
                new = int(re.match(r'Q(\d+)', new_file).group(1))
                assert q['n'] == int(re.match(r'Q(\d+)', f).group(1)), (t, f)
                if new_file != f:
                    move[q['n']], files[f] = new, new_file
            assert {moved.get(f, f) for f in e['q'] if f not in removed} == names, t
        else:
            gone = {q['n'] for f, q in e['q'].items() if f not in names}
            assert names <= set(e['q']), (t, sorted(names - set(e['q'])))
            if not gone:
                continue
            left = sorted(q['n'] for q in e['q'].values() if q['n'] not in gone)
            move, files = {old: i for i, old in enumerate(left, 1) if old != i}, {}
        out[t] = {'gone': sorted(gone), 'move': move, 'files': files}
    return out


def borrowed_answers(exams):
    """{(thread, picture): (source thread, source picture)} resolved through chains"""
    rows = json.loads((ROOT / 'work' / 'sync_borrow.json').read_text('utf-8'))
    assert all(r['sim'] >= .97 and r['sname'] for r in rows)
    src = {(r['t'], r['name']): (r['st'], r['sname']) for r in rows}
    out = {}
    for slot in src:
        s, seen = src[slot], {slot}
        while s in src and s not in seen:
            seen.add(s)
            s = src[s]
        t, name = slot
        if t in exams and name in exams[t]['q']:
            assert s[1] in exams[s[0]]['q'], (slot, s)
            out[slot] = s
    return out


def plan():
    copy, delete = file_plan()
    exams = read_db()
    ren = renumber(exams, delete)
    sql, report = ['START TRANSACTION;'], Counter()
    answers = {}  # (thread, final number) -> answer, for ans.txt

    for slot, source in borrowed_answers(exams).items():
        t, name = slot
        e, q, s = exams[t], exams[t]['q'][name], exams[source[0]]['q'][source[1]]
        topic = 'NULL' if s['topic'] == '-' else f"CONVERT(X'{s['topic']}' USING utf8mb4)"
        ih = 'NULL' if s['hash'] == '-' else f"X'{s['hash']}'"
        sql.append(f"update exam_questions set answer={lit(s['ans'])}, topic={topic}, is_reference={s['ref']}, image_hash={ih} where id={q['id']};")
        sql.append(f"delete from question_embeddings where question_id={q['id']};")
        sql.append(f"delete from question_group_members where question_id={q['id']};")
        sql.append(f"update question_group_stats set representative_question_id=NULL where representative_question_id={q['id']};")
        sql.append(f"delete from question_explanations where exam_id='{e['id']}' and question_number={q['n']};")
        report['borrowed slots'] += 1
        if q['ans'] != s['ans']:
            report['borrowed answers changed'] += 1
        new = ren.get(t, {}).get('move', {}).get(q['n'], q['n'])
        answers[(t, new)] = s['ans']

    for (t, name), ans in ANSWER_FIXES.items():
        e, q = exams[t], exams[t]['q'][name]
        sql.append(f"update exam_questions set answer={lit(ans)} where id={q['id']};")
        sql.append(f"delete from question_explanations where exam_id='{e['id']}' and question_number={q['n']};")
        answers[(t, q['n'])] = ans
        report['answer fixes'] += 1

    for t, r in sorted(ren.items()):
        e, eid, gone, move = exams[t], exams[t]['id'], r['gone'], r['move']
        lst = ','.join(map(str, gone))
        ids = ','.join(str(q['id']) for q in e['q'].values() if q['n'] in gone)
        sql.append(f"update question_group_stats set representative_question_id=NULL where representative_question_id in ({ids});")
        sql.append(f"delete from exam_questions where id in ({ids});")  # embeddings and group memberships cascade
        for tb in NUMBERED:
            sql.append(f"delete from {tb} where exam_id='{eid}' and question_number in ({lst});")
        sql.append(f"update free_explain_turns set used_question_number=NULL where used_exam_id='{eid}' and used_question_number in ({lst});")
        files = {e['q'][f]['n']: n for f, n in r['files'].items()}
        for old in sorted(set(move) | set(files)):  # ascending: every target number is already free
            new = move.get(old, old)
            q = next(q for q in e['q'].values() if q['n'] == old)
            sets = [f'number={new}']
            if old in files:
                sets += [f"image_path={lit(f'exams/{t}/images/{files[old]}')}", f"name={lit(files[old][:-5])}"]
            sql.append(f"update exam_questions set {', '.join(sets)} where id={q['id']};")
            if new != old:
                for tb in NUMBERED:
                    sql.append(f"update {tb} set question_number={new} where exam_id='{eid}' and question_number={old};")
                sql.append(f"update free_explain_turns set used_question_number={new} where used_exam_id='{eid}' and used_question_number={old};")
        left = len(e['q']) - len(gone)
        sql.append(f"update exams set total_questions={left} where id='{eid}';")
        newkey = lambda n: str(move.get(int(n), int(n)))
        old_numbers = sorted(q['n'] for q in e['q'].values())
        for sid, a, c, f, cur in query(f"select id,answers,checked,flagged,current from practice_sessions where exam_id='{eid}'"):
            vals = [json.dumps({newkey(k): v for k, v in json.loads(x).items() if int(k) not in gone}) if x.startswith('{') else x for x in (a, c, f)]
            kept_before = sum(1 for n in old_numbers[:int(cur)] if n not in gone)
            sql.append(f"update practice_sessions set answers={lit(vals[0])}, checked={lit(vals[1])}, flagged={lit(vals[2])}, current={min(kept_before, left - 1)} where id='{sid}';")
            report['practice sessions remapped'] += 1
        for aid, det in query(f"select id,details from exam_attempts where exam_id='{eid}'"):
            new = [dict(d, number=int(newkey(d['number']))) for d in json.loads(det) if d['number'] not in gone]
            sql.append(f"update exam_attempts set details={lit(json.dumps(new, ensure_ascii=False))} where id='{aid}';")
            report['past attempts remapped'] += 1
        report['exams losing rows'] += 1
        report['rows deleted'] += len(gone)

    sql.append('COMMIT;')
    SQL.write_text('\n'.join(sql) + '\n', 'utf-8')
    att = []
    for rel, size in query("select file_path,size_bytes from exam_attachments"):
        p = ST.parent / rel
        if p in copy and copy[p].stat().st_size != int(size):
            att.append((rel, copy[p].stat().st_size))
    if att:
        body = SQL.read_text('utf-8').replace('COMMIT;\n', '')
        body += ''.join(f"update exam_attachments set size_bytes={n} where file_path={lit(r)};\n" for r, n in att) + 'COMMIT;\n'
        SQL.write_text(body, 'utf-8')
    report['attachment sizes updated'] = len(att)
    PLAN.write_text(json.dumps({'renumber': ren, 'answers': [[t, n, a] for (t, n), a in sorted(answers.items())]}, indent=1), 'utf-8')
    print('pictures to copy', len(copy), '| to delete', sum(map(len, delete.values())))
    print(dict(report))
    for t, r in sorted(ren.items()):
        print(' ', t, 'delete rows', r['gone'], '| rows renumbered', len(r['move']))
    print('SQL statements', len(SQL.read_text('utf-8').splitlines()), '->', SQL)


def changing_files():
    copy, delete = file_plan()
    files = list(copy) + [ST / t / 'images' / n for t, names in delete.items() for n in names]
    files += sorted({p.parents[1] / 'ans.txt' for p in files if p.parent.name == 'images' and (p.parents[1] / 'ans.txt').exists()})
    return files


def backup():
    BAK.mkdir(parents=True, exist_ok=True)
    dump = BAK / f'{DB}.sql.gz'
    assert not dump.exists() and not DONE.exists(), 'backup already made'
    with subprocess.Popen([str(BIN / 'mysqldump.exe'), '-uroot', '--default-character-set=utf8mb4', '--single-transaction', '--routines', '--hex-blob', DB], stdout=subprocess.PIPE) as p:
        with gzip.open(dump, 'wb', compresslevel=4) as g:
            shutil.copyfileobj(p.stdout, g, 1 << 20)
    assert p.returncode == 0, 'mysqldump failed'
    with gzip.open(dump, 'rb') as g:
        tail = b''
        while chunk := g.read(1 << 22):
            tail = (tail + chunk)[-300:]
    assert b'Dump completed' in tail, 'dump incomplete'
    files = changing_files()
    for f in files:
        d = BAK / 'storage' / f.relative_to(ST)
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, d)
        assert d.stat().st_size == f.stat().st_size, f
    print('db dump', dump.stat().st_size // 10**6, 'MB | storage files saved', len(files))


def new_ans(t, plan_, exams_before):
    """ans.txt of one exam after the change, or None; only the touched lines change (manual edits in the DB are not written back)"""
    p = ST / t / 'ans.txt'
    if not p.exists():
        return None
    lines = p.read_bytes().splitlines(keepends=True)
    r = plan_['renumber'].get(t)
    if r:
        before = exams_before[t]
        if len(lines) == before:
            lines = [l for i, l in enumerate(lines, 1) if i not in r['gone']]
        assert len(lines) == before - len(r['gone']), (t, 'ans.txt length', len(lines), before)
    for tt, n, a in plan_['answers']:
        if tt == t:
            end = lines[n - 1][len(lines[n - 1].rstrip(b'\r\n')):]
            lines[n - 1] = a.encode() + end
    return b''.join(lines)


def apply():
    assert not DONE.exists(), 'already applied'
    assert (BAK / f'{DB}.sql.gz').exists(), 'run backup first'
    plan_ = json.loads(PLAN.read_text('utf-8'))
    plan_['renumber'] = {t: dict(r, move={int(k): v for k, v in r['move'].items()}) for t, r in plan_['renumber'].items()}
    copy, delete = file_plan()
    counts = {t: len(e['q']) for t, e in read_db().items()}
    ans = {t: new_ans(t, plan_, counts) for t in set(plan_['renumber']) | {a[0] for a in plan_['answers']}}  # computed first: stops before any write
    for dst, src in copy.items():
        shutil.copyfile(src, dst)
    for t, names in delete.items():
        for n in names:
            (ST / t / 'images' / n).unlink()
    with open(SQL, 'rb') as f:
        r = subprocess.run(MY + [DB], stdin=f, capture_output=True)
    if r.returncode:
        raise SystemExit('SQL failed, transaction rolled back (pictures already copied): ' + r.stderr.decode('utf-8', 'replace'))
    for t, b in ans.items():
        if b is not None:
            (ST / t / 'ans.txt').write_bytes(b)
    DONE.write_text('applied\n', 'utf-8')
    print('applied: pictures', len(copy), '| deleted', sum(map(len, delete.values())), '| ans.txt', sum(b is not None for b in ans.values()))


def verify():
    exams = read_db()
    bad = []
    n = 0
    for d in sorted(p for p in (ROOT / 'out_v2').iterdir() if p.is_dir()):
        want = {out_name(d.name, p.name): p for p in (d / 'images').glob('*.webp')}
        have = {p.name for p in (ST / d.name / 'images').iterdir()}
        if set(want) != have:
            bad.append((d.name, 'file names'))
        for name, p in want.items():
            n += 1
            if hashlib.md5(p.read_bytes()).digest() != hashlib.md5((ST / d.name / 'images' / name).read_bytes()).digest():
                bad.append((d.name, name, 'bytes'))
        e = exams.get(d.name)
        if e:
            nums = sorted(q['n'] for q in e['q'].values())
            if set(e['q']) != have or e['total'] != len(have) or len(nums) != len(set(nums)):
                bad.append((d.name, 'db rows', len(e['q']), len(have), e['total']))
            if d.name in EXPECTED_DELETE and nums != list(range(1, len(nums) + 1)):
                bad.append((d.name, 'numbers not contiguous'))
            a = ST / d.name / 'ans.txt'
            if a.exists() and len(a.read_bytes().splitlines()) != len(e['q']):
                bad.append((d.name, 'ans.txt lines', len(a.read_bytes().splitlines()), len(e['q'])))
    for p in (ROOT / 'out_files').rglob('*'):
        if p.is_file():
            n += 1
            if p.read_bytes() != (ST / p.relative_to(ROOT / 'out_files')).read_bytes():
                bad.append((p.as_posix(), 'bytes'))
    borrowed = borrowed_answers(exams)
    for (t, name), (st, sn) in borrowed.items():
        if exams[t]['q'][name]['ans'] != exams[st]['q'][sn]['ans']:
            bad.append((t, name, 'borrowed answer'))
    for (t, name), a in ANSWER_FIXES.items():
        if exams[t]['q'][name]['ans'] != a:
            bad.append((t, name, 'answer fix'))
    missing = [q for t, e in exams.items() for f, q in e['q'].items() if (ROOT / 'out_v2' / t).is_dir() and not (ST / t / 'images' / f).is_file()]
    print('pictures compared', n, '| borrowed answers checked', len(borrowed), '| rows without picture', len(missing))
    print('problems', len(bad), bad[:20])


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    {'backup': backup, 'plan': plan, 'apply': apply, 'verify': verify}[sys.argv[1]]()
