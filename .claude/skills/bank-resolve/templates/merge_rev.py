import json, sys, glob
from pathlib import Path
s = sys.argv[1]; d = Path(__file__).parent / s
items = {str(i['id']) for f in glob.glob(str(d/'rev_batch*.json')) for i in json.load(open(f, encoding='utf-8'))}
m = {}
for f in sorted(glob.glob(str(d/'rev_out*.json'))):
    m.update(json.load(open(f, encoding='utf-8')))
miss = items - set(m)
print(s, 'items', len(items), 'answered', len(set(m) & items), 'missing', len(miss), sorted(miss)[:10])
json.dump({k: v for k, v in m.items() if k in items}, open(d/'rev_results.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
