import json, os, sys
from pathlib import Path
R = Path(__file__).parent
subjects = sys.argv[1:]
jobs = []
for s in subjects:
    d = R / s
    f = d / 'report.json'
    if not f.exists(): f = d / 'dry-report.json'
    rep = json.load(open(f, encoding='utf-8'))
    ids = [r['id'] for r in rep['review']]
    items = {i['id']: i for i in json.load(open(d / 'items.json', encoding='utf-8'))}
    sel = [items[i] for i in ids if i in items]
    for old in d.glob('rev_*.json'): old.unlink()
    n = 0
    for k in range(0, len(sel), 20):
        n += 1
        json.dump(sel[k:k+20], open(d / f'rev_batch{n}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    jobs.append([s, n, len(sel)])
    print(s, len(sel), 'questions,', n, 'batches')
json.dump(jobs, open(R / 'rev_jobs.json', 'w'), indent=1)
print('total', sum(j[2] for j in jobs), 'questions,', sum(j[1] for j in jobs), 'batches')
