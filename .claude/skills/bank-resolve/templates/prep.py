import json, subprocess, sys
from pathlib import Path
R = Path(__file__).parent
BE = R.parent.parent.parent.parent / 'backend'
subjects = sys.argv[1:]
for s in subjects:
    d = R / s; d.mkdir(exist_ok=True)
    subprocess.run(f'npm run -s bank -- solve-export --subject={s} --out="{d/"items.json"}"', shell=True, cwd=BE, check=True, capture_output=True)
    items = json.loads((d/'items.json').read_text('utf-8'))
    n = -(-len(items)//20)
    for i in range(n):
        (d/f'batch{i+1}.json').write_text(json.dumps(items[i*20:(i+1)*20], ensure_ascii=False, indent=1), 'utf-8')
    print(s, len(items), n)
