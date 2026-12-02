# usage: python -I -X utf8 prep_explain.py CODE...  -> work/explain/<CODE>/batchN.json (25 questions each, with the official answer)
import json, subprocess, sys
from pathlib import Path
R = Path(__file__).parent
ROOT = R.parent.parent.parent.parent
MYSQL = 'C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin/mysql'
def q(sql):
    return subprocess.run([MYSQL, '-uroot', '--default-character-set=utf8mb4', '-N', '-B', '--raw', 'exam_practice_vps', '-e', sql], capture_output=True, text=True, encoding='utf8').stdout
for s in sys.argv[1:]:
    name = q(f"select name from subjects where code='{s}'").strip() or s
    rows = q(f"select json_object('id',b.id,'img',b.image_path,'stem',b.stem,'options',b.options,'choose',b.choose_count,'answer',b.answer,'exam',(select e.title from exam_questions x join exams e on e.id=x.exam_id where x.bank_question_id=b.id limit 1)) from bank_questions b where b.subject_code='{s}' and b.answer<>'' and exists(select 1 from exam_questions x where x.bank_question_id=b.id and not exists(select 1 from question_explanations qe where qe.exam_id=x.exam_id and qe.question_number=x.number)) order by b.id")
    items = []
    for l in rows.splitlines():
        f = json.loads(l)
        items.append({'id': f['id'], 'subject': f'{s} - {name}', 'exam': f['exam'], 'picture': f"{ROOT.as_posix()}/backend/storage/{f['img']}", 'stem': f['stem'], 'options': f['options'], 'choose': f['choose'], 'answer': f['answer']})
    d = R / s; d.mkdir(exist_ok=True)
    n = -(-len(items) // 25)
    for i in range(n):
        (d / f'ebatch{i+1}.json').write_text(json.dumps(items[i*25:(i+1)*25], ensure_ascii=False, indent=1), 'utf-8')
    print(s, len(items), n)
