"""align.py [SUBJECT...]: flag answers written under the wrong id (the reason fits another picture of the batch better than its own)."""
import json, glob, os, re, io, sys, math, subprocess, collections
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
TESS = 'C:/Program Files/Tesseract-OCR/tesseract.exe'
cache = json.load(open('ocr_align.json', encoding='utf-8')) if os.path.exists('ocr_align.json') else {}
def ocr(path):
    if path not in cache:
        buf = io.BytesIO(); Image.open(path).convert('L').save(buf, 'PNG')
        cache[path] = subprocess.run([TESS, 'stdin', 'stdout'], input=buf.getvalue(), capture_output=True).stdout.decode('utf-8', 'ignore')
    return cache[path]
words = lambda t: {w for w in re.findall(r'[a-z0-9]{2,}', t.lower())}
subjects = sys.argv[1:] or sorted(d for d in os.listdir('.') if os.path.isfile(d + '/ids.json'))
load = lambda f: json.load(open(f, encoding='utf-8'))
jobs = []
for s in subjects:
    for kind, pre in (('out', 'batch'), ('rev_out', 'rev_batch')):
        for f in glob.glob(f'{s}/{kind}*.json'):
            m = re.fullmatch(kind + r'(\d+)\.json', os.path.basename(f))
            if m and os.path.exists(f'{s}/{pre}{m[1]}.json'):
                jobs.append((s, f.replace(os.sep, '/'), load(f'{s}/{pre}{m[1]}.json'), load(f)))
with ThreadPoolExecutor(10) as ex:
    list(ex.map(ocr, {i['picture'] for j in jobs for i in j[2]}))
json.dump(cache, open('ocr_align.json', 'w', encoding='utf-8'), ensure_ascii=False)
flags = []
for s, f, items, out in jobs:
    pics = {i['id']: words(ocr(i['picture'])) for i in items}
    df = collections.Counter(w for p in pics.values() for w in p)
    weight = lambda w: math.log((len(pics) + 1) / (df[w] + 0.5))
    for i, solved in out.items():
        if i not in pics: continue
        reason = words(str(solved.get('reason', '')))
        score = {j: sum(weight(w) for w in reason & p) for j, p in pics.items()}
        top = max(score, key=score.get)
        if top != i and score[top] >= 4 and score[top] >= 2.5 * score[i] + 1.5:
            flags.append({'subject': s, 'file': f, 'id': i, 'looks_like': top, 'answer': solved.get('answer'), 'reason': solved.get('reason'),
                          'picture': next(x['picture'] for x in items if x['id'] == i), 'other': next(x['picture'] for x in items if x['id'] == top)})
json.dump(flags, open('misaligned.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
by = {(x['file'], x['id']): x['looks_like'] for x in flags}
swapped = [x for x in flags if by.get((x['file'], x['looks_like'])) == x['id']]
print(f'{len(jobs)} files, {len(flags)} flagged, {len(swapped)} of them in swapped pairs')
print(dict(collections.Counter(x['subject'] for x in flags)))
