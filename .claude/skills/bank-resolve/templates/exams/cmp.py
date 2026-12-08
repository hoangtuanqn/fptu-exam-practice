"""cmp.py <SUBJECT>: how often the Sonnet review agrees with Haiku, on the sample and on the not-confident ones."""
import glob, json, os, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), sys.argv[1]))
def load(p):
    d = {}
    for f in glob.glob(p):
        d.update(json.load(open(f, encoding='utf-8')))
    return d
a, b = load('out*.json'), load('rev_out*.json')
sample = set(json.load(open('sample_ids.json')))
for name, ids in (('sample', [i for i in b if i in sample]), ('not confident', [i for i in b if i not in sample])):
    diff = [i for i in ids if a[i]['answer'] != b[i]['answer']]
    print(name, len(ids), 'reviewed,', len(diff), 'differ')
    if name == 'sample':
        pics = {x['id']: x['picture'] for f in glob.glob('batch*.json') for x in json.load(open(f, encoding='utf-8'))}
        for i in diff:
            print(f"  {i}: haiku {a[i]['answer']} ({a[i]['reason'][:80]}) / sonnet {b[i]['answer']} ({b[i]['reason'][:80]})\n     {pics[i]}")
