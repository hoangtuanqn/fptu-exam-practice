"""sample.py <SUBJECT>: rev batches = every not-confident item, then 40 sampled confident items without a slide."""
import glob, json, os, random, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), sys.argv[1]))
items = [i for f in glob.glob('batch*.json') for i in json.load(open(f, encoding='utf-8'))]
out = {}
for f in glob.glob('out*.json'):
    out.update(json.load(open(f, encoding='utf-8')))
for f in glob.glob('rev_batch*.json'):
    os.remove(f)
hard = [i for i in items if i['id'] in out and not out[i['id']].get('confident') and not str(out[i['id']].get('reason', '')).startswith('BROKEN')]
loose = [i for i in items if i['id'] in out and out[i['id']].get('confident') and not out[i['id']].get('docs')]
sample = random.Random(1).sample(loose, min(40, len(loose)))
pick = hard + sample
for k in range(0, len(pick), 20):
    json.dump(pick[k:k + 20], open(f'rev_batch{k // 20 + 1}.json', 'w', encoding='utf-8'))
json.dump([i['id'] for i in sample], open('sample_ids.json', 'w'))
print(sys.argv[1], len(hard), 'not confident +', len(sample), 'sampled of', len(loose), '->', -(-len(pick) // 20), 'batches')
