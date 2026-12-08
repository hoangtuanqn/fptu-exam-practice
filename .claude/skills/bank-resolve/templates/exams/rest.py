"""rest.py <SUBJECT>: rev batches for every confident-without-slide item the sample review did not cover (math)."""
import glob, json, os, re, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), sys.argv[1]))
def load(p):
    d = {}
    for f in glob.glob(p):
        d.update(json.load(open(f, encoding='utf-8')))
    return d
out, done = load('out*.json'), load('rev_out*.json')
items = [i for f in glob.glob('batch*.json') for i in json.load(open(f, encoding='utf-8'))]
rest = [i for i in items if i['id'] in out and i['id'] not in done and out[i['id']].get('confident') and not out[i['id']].get('docs')]
first = max(int(re.findall(r'\d+', f)[0]) for f in glob.glob('rev_batch*.json')) + 1
for k in range(0, len(rest), 20):
    json.dump(rest[k:k + 20], open(f'rev_batch{first + k // 20}.json', 'w', encoding='utf-8'))
print(sys.argv[1], len(rest), 'items, batches', first, 'to', first + -(-len(rest) // 20) - 1)
