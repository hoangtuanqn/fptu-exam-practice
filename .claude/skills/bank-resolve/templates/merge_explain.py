# usage: python -I -X utf8 merge_explain.py CODE [--load]   validates eout*.json and (with --load) inserts into question_explanations
import json, re, subprocess, sys
from pathlib import Path
R = Path(__file__).parent
MYSQL = 'C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin/mysql'
MODEL = 'claude-haiku-5-5'
def mysql(sql):
    return subprocess.run([MYSQL, '-uroot', '--default-character-set=utf8mb4', 'exam_practice_vps'], input=sql, capture_output=True, text=True, encoding='utf8')
def check(text, item):
    errs = []
    plain = re.sub(r'```.*?```|`[^`]*`', '', text, flags=re.S)  # code may hold <, backslash and $
    if re.search(r'\$(?![\d\s])', plain) or chr(92) in plain or re.search(r'</?[a-z]+[\s>/]|^\|.*\|', plain, re.M): errs.append('latex/html/table')
    words = len(re.sub(r'```.*?```', '', text, flags=re.S).split())  # the dot block does not count
    if not 100 <= words <= 420: errs.append(f'words {words}')
    if text.startswith('- '): errs.append('no opening paragraph')
    right = set(item['answer'].split())
    lines = {}
    for m in re.finditer(r'^- \*\*([A-Z])\.\*\* (Đúng|Sai)', text, re.M): lines[m.group(1)] = m.group(2)
    n = len(item['options'])
    if n and set(lines) != set('ABCDEFGH'[:n]): errs.append(f'letters {sorted(lines)}')
    for l, v in lines.items():
        if (v == 'Đúng') != (l in right): errs.append(f'mark {l}')
    if re.search(r'đáp án chính thức|đề chỉ nhận|Lưu ý:|\*\*Lưu ý', text): errs.append('mentions source or doubt')
    banned = {'PRO192': r'python|c\+\+|\bc#', 'PRF193': r'java\b|python', 'PFP191': r'java\b|c\+\+|\bc#', 'CSD203': r'java\b|c\+\+|\bc#'}.get(item['subject'].split()[0])
    if banned and re.search(banned, text, re.I): errs.append('other language')
    return errs
for s in [a for a in sys.argv[1:] if not a.startswith('--')]:
    d = R / s
    items = {}
    for f in sorted(d.glob('ebatch*.json')): items.update({str(i['id']): i for i in json.loads(f.read_text('utf-8'))})
    out = {}
    for f in sorted(d.glob('eout*.json')):
        try: out.update(json.loads(f.read_text('utf-8')))
        except Exception as e: print('BAD JSON FILE', f.name, e)  # redo that batch
    good, bad = {}, {}
    for k, it in items.items():
        if k not in out and '--all' not in sys.argv: continue
        t = out.get(k)
        e = ['missing'] if not isinstance(t, str) else check(t.strip(), it)
        (bad if e else good).__setitem__(k, e or t.strip())
    (d / 'explain_ok.json').write_text(json.dumps(good, ensure_ascii=False), 'utf-8')
    (d / 'explain_bad.json').write_text(json.dumps(bad, ensure_ascii=False), 'utf-8')
    print(s, 'items', len(items), 'ok', len(good), 'bad', len(bad))
    if '--load' in sys.argv and good:
        sql = ['SET NAMES utf8mb4;', 'START TRANSACTION;']
        for k, t in good.items():
            h = t.encode('utf8').hex()
            sql.append(f"INSERT IGNORE INTO question_explanations(exam_id,question_number,content,model,created_at) SELECT exam_id,number,CONVERT(UNHEX('{h}') USING utf8mb4),'{MODEL}',NOW() FROM exam_questions WHERE bank_question_id={k};")
        sql.append('COMMIT;')
        r = mysql('\n'.join(sql)); print('loaded', r.stderr.replace('Warning: Using a password on the command line interface can be insecure.', '').strip())
