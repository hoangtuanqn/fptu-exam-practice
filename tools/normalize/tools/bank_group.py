"""Group the copies of one question across the exams of a subject (practice-fe-fptu docs/superpowers/specs/2026-12-01-question-bank-design.md).
usage:
  python -I tools/bank_group.py group --questions=<questions.json> --out=<groups.json> [--verdicts=<verdicts.json>]
  python -I tools/bank_group.py check --questions=<questions.json> --groups=<groups.json>
  python -I tools/bank_group.py sample --questions=<questions.json> --groups=<groups.json> [--count=100]
  python -I tools/bank_group.py need --questions=<questions.json> --out=<need.json>   new pictures a model must read first
`npm run bank -- export --new` marks the bank's own copies with their stored text; --storage=<dir> reads another storage.
group also writes pairs.json next to --out: pairs a model must look at; its answers go back as {"<pairs.json key>": true|false}.
Rule above all: when unsure, keep questions apart."""
import difflib
import hashlib
import json
import os
import random
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from itertools import combinations, product
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STORAGE = Path(os.environ.get('BANK_STORAGE') or ROOT.parents[1] / 'backend' / 'storage')
NEAR = 0.95          # texts at least this similar are shown to a model
SAME_OPTION = 0.9    # an option of a near copy is matched to the closest option at least this similar
MAX_OPTIONS = 12
SAME_BLOCK = 8       # two pictures are the same one re-encoded when no 8x8 block differs more than this (mean gray levels)
ALIKE = 0.6          # placeholder questions: content crops at least this correlated are shown to a model
STAR_ABOVE = 5       # more clusters than this share one text: each is compared with the largest only (keeps pairs linear)
QUOTES = str.maketrans({'‘': "'", '’': "'", '‚': "'", '“': '"', '”': '"', '„': '"', '–': '-', '—': '-', '−': '-', '‐': '-', '‑': '-'})
NEGATIONS = re.compile(r"\b(?:cannot|not|except|never|no|incorrect|false)\b|n't\b|không", re.I)
SUPERSCRIPTS = re.compile('[²³¹⁰-ⁿ]')  # superscript digits and signs
SYMBOLS = re.compile(r'[+\-*/=<>!&|^%~()\[\]{};#_\\$@:]')
FIGURE_WORDS = re.compile(r'\b(?:figure|diagram|picture|image|graph|chart|screenshot)\b|\b(?:following|below|above) table\b|\btable (?:below|above)\b|shown (?:below|above)|\(see picture\)|hình|sơ đồ|bảng (?:sau|dưới|trên)', re.I)
CODE_WORDS = re.compile(r'\bcode\b|print\s*\(|printf|System\.out|#include|\bdef \w+\(|;\s*$', re.I | re.M)
CHOOSE_LINE = re.compile(r'\(?\s*choose\s+(\d+|one|two|three)\s+answers?\s*\)?', re.I)


# ---------------------------------------------------------------- text rules
def fold(s):
    """Unicode NFKC with one kind of quote and dash. A superscript keeps a ^ ("10²" is not "102"); a subscript folds ("SiO₂" is "SiO2")."""
    return unicodedata.normalize('NFKC', SUPERSCRIPTS.sub(lambda m: '^' + unicodedata.normalize('NFKC', m[0]), s)).translate(QUOTES)


def norm(s):
    """Comparable form: fold() and no spaces. Case, punctuation and symbols stay."""
    return re.sub(r'\s+', '', fold(s))


def critical(a, b):
    """True when two texts differ in something that changes a question: a number, a negation, a symbol or the case of a word."""
    a, b = fold(a), fold(b)
    if re.findall(r'\d+', a) != re.findall(r'\d+', b):  # the same numbers in another order are other values
        return True
    if Counter(m.lower() for m in NEGATIONS.findall(a)) != Counter(m.lower() for m in NEGATIONS.findall(b)):
        return True
    if Counter(SYMBOLS.findall(a)) != Counter(SYMBOLS.findall(b)):
        return True
    wa, wb = Counter(re.findall(r'\w+', a)), Counter(re.findall(r'\w+', b))
    only_a, only_b = wa - wb, wb - wa
    return bool({w.casefold() for w in only_a} & {w.casefold() for w in only_b})


def option_order(mine, canonical):
    """order[i] = place of my option i among the canonical options; None unless every option matches exactly one."""
    a, b = [norm(x) for x in mine], [norm(x) for x in canonical]
    if len(a) != len(b) or len(set(a)) != len(a) or len(set(b)) != len(b) or set(a) != set(b):
        return None
    return [b.index(x) for x in a]


def close_order(mine, canonical):
    """option_order for near copies: each option goes to the closest canonical one (at least SAME_OPTION alike), one to one."""
    exact = option_order(mine, canonical)
    if exact is not None or len(mine) != len(canonical):
        return exact
    b = [norm(x) for x in canonical]
    order = []
    for x in (norm(o) for o in mine):
        score, at = max((difflib.SequenceMatcher(None, x, y, autojunk=False).ratio(), j) for j, y in enumerate(b))
        if score < SAME_OPTION:
            return None
        order.append(at)
    return order if len(set(order)) == len(order) else None


# ---------------------------------------------------------------- one question
def mergeable(q):
    """May its text be compared? Not when the options were not read properly."""
    opts = [norm(o) for o in q['options']]
    return bool(q['stem'].strip()) and 0 < len(opts) <= MAX_OPTIONS and all(opts) and len(set(opts)) == len(opts) and '[?]' not in q['stem'] + ''.join(q['options'])


def needs_picture(q):
    """Equal text is not enough: the picture holds something the text does not (figure, table, formula, unknown content)."""
    return q['figure'] or q['source'] == 'ocr' or bool(FIGURE_WORDS.search(q['stem']))


def text_key(q):
    return (q['subject'], norm(q['stem']), q['choose'], tuple(sorted(norm(o) for o in q['options'])))


def placeholder(q):
    """The text says nothing about the question: the content is only on the picture."""
    return '(see picture)' in (q['stem'] + ' '.join(q['options'])).lower()


def full_text(q):
    return q['stem'] + '\n' + '\n'.join(sorted(q['options'], key=norm))


# ---------------------------------------------------------------- grouping
class Clusters:
    def __init__(self, ids):
        self.parent = {i: i for i in ids}
        self.members = {i: {i} for i in ids}
        self.ai = set()

    def find(self, i):
        while self.parent[i] != i:
            self.parent[i] = self.parent[self.parent[i]]
            i = self.parent[i]
        return i

    def union(self, a, b):
        a, b = sorted((self.find(a), self.find(b)))
        if a != b:
            self.parent[b] = a
            self.members[a] |= self.members.pop(b)
            if b in self.ai:
                self.ai.add(a)
        return a


def clusters_by_text(readable, clusters):
    """text key -> {cluster root: its first question of that text}"""
    by_text = defaultdict(dict)
    for q in readable:
        by_text[text_key(q)].setdefault(clusters.find(q['questionId']), q)
    return by_text


def candidates(rows, clusters, compare):
    """Pairs of different clusters a model should compare: same text with other pictures, or nearly the same text."""
    found = {}
    readable = [q for q in rows if mergeable(q)]
    for reps in clusters_by_text(readable, clusters).values():
        firsts = sorted(reps.values(), key=lambda q: q['questionId'])
        if len(firsts) < 2:
            continue
        if placeholder(firsts[0]):
            chosen = [(x, y) for x, y in combinations(firsts, 2) if compare(x, y) != 'different']
        elif len(firsts) > STAR_ABOVE:
            hub = max(firsts, key=lambda q: (len(clusters.members[clusters.find(q['questionId'])]), -q['questionId']))
            chosen = [(hub, q) for q in firsts if q is not hub]
        else:
            chosen = combinations(firsts, 2)
        for x, y in chosen:
            found[tuple(sorted((x['questionId'], y['questionId'])))] = 'figure'
    # near texts: compare one question per cluster and text, only inside blocks that share the stem or a longish option
    reps = {}
    # not for placeholders (the text says nothing) nor code (one character is another question)
    for q in sorted((q for q in readable if not placeholder(q) and not q.get('code')), key=lambda q: q['questionId']):
        reps.setdefault((clusters.find(q['questionId']), text_key(q)), q)
    blocks = defaultdict(list)
    for q in reps.values():
        head = (q['subject'], q['choose'], len(q['options']))
        stem = norm(q['stem'])
        for part in {stem[:24], stem[-24:], *(norm(o) for o in q['options'] if len(norm(o)) >= 8)}:
            blocks[(head, part)].append(q)
    seen = set()
    for block in blocks.values():
        for x, y in combinations(block, 2):
            a, b = sorted((x['questionId'], y['questionId']))
            if (a, b) in seen or (a, b) in found:
                continue
            seen.add((a, b))
            if clusters.find(a) == clusters.find(b) or text_key(x) == text_key(y):
                continue
            tx, ty = full_text(x), full_text(y)
            m = difflib.SequenceMatcher(None, norm(tx), norm(ty), autojunk=False)
            if m.real_quick_ratio() < NEAR or m.quick_ratio() < NEAR or m.ratio() < NEAR:
                continue
            if critical(tx, ty) or close_order(x['options'], y['options']) is None:
                continue
            found[(a, b)] = 'near'
    return found


def verdict_key(x, y):
    """A model's answer belongs to two pictures: a redrawn picture (or another database) must be looked at again."""
    return '|'.join(sorted((x['md5'], y['md5'])))


def build_groups(rows, verdicts, compare=None):
    """-> (groups of the file contract, candidate pairs). verdicts: {verdict_key: bool} for pictures a model compared.
    compare(a, b) -> "same" (one picture re-encoded) | "alike" | "different"; without it every picture is "alike"."""
    compare = compare or (lambda a, b: 'alike')
    rows = sorted(rows, key=lambda q: q['questionId'])
    by_id = {q['questionId']: q for q in rows}
    clusters = Clusters(by_id)
    same_bytes, same_text = defaultdict(list), defaultdict(list)
    for q in rows:
        same_bytes[(q['subject'], q['md5'])].append(q['questionId'])
        if mergeable(q) and not needs_picture(q):
            same_text[text_key(q)].append(q['questionId'])
    for group in list(same_bytes.values()) + list(same_text.values()):
        for other in group[1:]:
            clusters.union(group[0], other)

    said_no = {k for k, v in verdicts.items() if v is not True}
    refused = lambda left, right: any(verdict_key(by_id[x], by_id[y]) in said_no for x, y in product(left, right))
    for reps in clusters_by_text([q for q in rows if mergeable(q)], clusters).values():
        for x, y in combinations(sorted(reps.values(), key=lambda q: q['questionId']), 2):
            rx, ry = clusters.find(x['questionId']), clusters.find(y['questionId'])
            if rx != ry and compare(x, y) == 'same' and not refused(clusters.members[rx], clusters.members[ry]):
                clusters.union(rx, ry)

    pairs = candidates(rows, clusters, compare)
    for (a, b), kind in sorted(pairs.items()):
        if verdicts.get(verdict_key(by_id[a], by_id[b])) is not True:
            continue
        ra, rb = clusters.find(a), clusters.find(b)
        if ra == rb:
            continue
        left, right = clusters.members[ra], clusters.members[rb]
        if refused(left, right):
            continue
        order = option_order if kind == 'figure' else close_order
        if any(order(by_id[x]['options'], by_id[y]['options']) is None for x, y in product(left, right) if mergeable(by_id[x]) and mergeable(by_id[y])):
            continue
        clusters.ai.add(clusters.union(a, b))

    groups = []
    for root, ids in clusters.members.items():
        group = make_group([by_id[i] for i in sorted(ids)], root in clusters.ai)
        if group:
            groups.extend(group)
    groups.sort(key=lambda g: (g['subject'], g['canonical']))
    open_pairs = [{'a': a, 'b': b, 'kind': kind, 'key': verdict_key(by_id[a], by_id[b]), 'imageA': by_id[a]['imagePath'], 'imageB': by_id[b]['imagePath']}
                  for (a, b), kind in sorted(pairs.items()) if verdict_key(by_id[a], by_id[b]) not in verdicts]
    return groups, open_pairs


def make_group(members, joined_by_ai):
    """The file-contract group of one cluster. A copy that cannot be mapped option by option is given its own group."""
    canonical = max(members, key=lambda q: (mergeable(q), q['source'] == 'read' and not needs_picture(q), q['pixels'], q['examCreatedAt'], q['questionId']))
    options = canonical['options'] if mergeable(canonical) else []
    pictures = defaultdict(list)
    for q in members:
        pictures[q['md5']].append(q)
    orders, apart = {}, []
    for md5, twins in pictures.items():
        if not options or md5 == canonical['md5']:
            order = list(range(len(options)))
        else:
            reader = next((q for q in twins if mergeable(q)), None)
            order = None if reader is None else (close_order if joined_by_ai else option_order)(reader['options'], options)
        if order is None:
            apart.append(twins)
        else:
            orders.update({q['questionId']: order for q in twins})
    kept = [q for q in members if q['questionId'] in orders]
    one_picture = len({q['md5'] for q in kept}) == 1
    reason = 'single' if len(kept) == 1 else 'ai' if joined_by_ai else 'bytes' if one_picture else 'text'
    if mergeable(canonical):
        ident = [*text_key(canonical)[:3], list(text_key(canonical)[3]), canonical['md5'] if needs_picture(canonical) else '']
    else:
        ident = [canonical['subject'], 'img', canonical['md5']]
    out = [{
        'key': hashlib.sha1(json.dumps(ident, ensure_ascii=False).encode('utf-8')).hexdigest(),
        'subject': canonical['subject'],
        'canonical': canonical['questionId'],
        'stem': canonical['stem'] if mergeable(canonical) else '',
        'options': options,
        'choose': canonical['choose'],
        'members': [{'questionId': q['questionId'], 'imagePath': q['imagePath'], 'imageMd5': q['md5'], 'order': orders[q['questionId']], 'reason': reason} for q in kept],
    }]
    for twins in apart:
        out.extend(make_group(twins, False))
    return out


def check_groups(groups, by_id):
    """Invariants of a groups file; raises AssertionError naming the group."""
    keys, seen = set(), set()
    for g in groups:
        where = (g['subject'], g['key'])
        assert where not in keys, ('key used twice', where)
        keys.add(where)
        ids = [m['questionId'] for m in g['members']]
        assert g['canonical'] in ids and not seen & set(ids), ('members', where)
        seen |= set(ids)
        digits = lambda q: Counter(re.findall(r'\d+', fold(q['stem'] + ' ' + ' '.join(q['options']))))
        canon = by_id[g['canonical']]
        pictures = defaultdict(list)
        for m in g['members']:
            q = by_id[m['questionId']]
            assert q['subject'] == g['subject'], ('subject', where, m['questionId'])
            assert sorted(m['order']) == list(range(len(g['options']))), ('order', where, m['questionId'])
            pictures[q['md5']].append(q)
        for md5, twins in pictures.items():
            if md5 != canon['md5']:  # identical pictures may be read differently; others must show the same numbers
                kept = [digits(q) for q in pictures[canon['md5']]]
                assert any(digits(q) in kept for q in twins), ('numbers differ', where, [q['questionId'] for q in twins])


# ---------------------------------------------------------------- files
def flat(value):
    if isinstance(value, dict):
        return '\n'.join(flat(v) for v in value.get('code', value.values()))
    if isinstance(value, list):
        return '\n'.join(flat(v) for v in value)
    return str(value or '')


def load_rows(questions_file):
    """questions.json of the practice repo + the saved texts and flags of this tool + the stored pictures."""
    from PIL import Image
    from sync_local import out_name
    cache, rows, missing = {}, [], Counter()

    def read(path):
        if path not in cache:
            cache[path] = json.loads(path.read_text('utf-8')) if path.exists() else {}
        return cache[path]

    for e in json.loads(Path(questions_file).read_text('utf-8')):
        copy = e.get('text')  # a question already in the bank: its stored text, in the option order of its picture
        old = e.get('oldImagePath') or e['imagePath']
        thread, stored = (old.split('/')[1] if old.startswith('exams/') else e['threadId']), old.split('/', 2)[2]
        name = stored.split('/')[-1]
        renamed = {out_name(thread, p.name): p.name for p in (ROOT / 'out_v2' / thread / 'images').glob('*.webp')} if thread in ('6161', '7818') else {}
        saved = read(ROOT / 'ocr' / f'{thread}.json').get('questions', {})
        key = renamed.get(name, name)
        q = {**copy, 'source': 'read'} if copy else saved.get(key) or saved.get(stored)
        flags = (read(ROOT / 'work' / 'reads' / f'{thread}.json').get(key) or {}).get('flags') or {}
        picture = STORAGE / e['imagePath']
        if picture.is_file():
            data = picture.read_bytes()
            with Image.open(picture) as im:
                pixels = im.width * im.height
            md5 = hashlib.md5(data).hexdigest()
        else:
            missing['picture'] += 1
            md5, pixels = 'missing:' + e['imagePath'], 0
        unread = q is None
        if unread:
            missing['text'] += 1
            q = {}
        stem, options = flat(q.get('stem')), [flat(o) for o in q.get('options') or []]
        choose = q.get('choose', 1)
        found = CHOOSE_LINE.search(stem)
        if found:
            choose = {'one': 1, 'two': 2, 'three': 3}.get(found[1].lower()) or int(found[1])
            stem = CHOOSE_LINE.sub('', stem)
        rows.append({**e, 'unread': unread, 'bankCopy': bool(copy), 'stem': stem.strip(), 'options': options, 'choose': choose if isinstance(choose, int) else 1, 'md5': md5, 'pixels': pixels,
                     'figure': bool(flags.get('figure') or flags.get('table') or flags.get('formula')) or '(See picture)' in stem + ''.join(options),
                     'code': bool(flags.get('code')) or bool(CODE_WORDS.search(stem)), 'source': q.get('source', 'ocr')})
    return rows, missing


def need_reading(rows):
    """The pictures without a text that are not byte-for-byte a bank picture (those join without reading). One per file."""
    known = {q['md5'] for q in rows if q.get('bankCopy') or not q.get('unread')}
    need, seen = [], set()
    for q in rows:
        if not q.get('unread') or q['md5'] in known or q['md5'] in seen:
            continue
        seen.add(q['md5'])
        thread, name = q['threadId'], q['imagePath'].split('/')[-1]
        need.append({'questionId': q['questionId'], 'subject': q['subject'], 'thread': thread, 'file': name, 'imagePath': q['imagePath'], 'textFile': f'ocr/{thread}.json', 'flagFile': f'work/reads/{thread}.json'})
    return need


def picture_compare():
    """compare() of build_groups on the stored pictures, results remembered."""
    from functools import lru_cache
    import numpy as np
    from PIL import Image

    @lru_cache(maxsize=256)
    def gray(path):
        return np.asarray(Image.open(STORAGE / path).convert('L'), np.int16)

    @lru_cache(maxsize=None)
    def thumb(path):
        """The content of a frame (the figure column when there is one), header and logo left out, as a unit vector."""
        ink = (255 - gray(path)).astype(np.float32)
        h, w = ink.shape
        ink[:40] = 0
        ink[max(h - 130, 0):, max(w - 280, 0):] = 0
        ink[ink < 40] = 0
        right = ink[:, int(w * .3):]
        part = right if (right > 0).mean() > .004 else ink
        ys, xs = np.nonzero(part)
        if not len(ys):
            return np.zeros(192 * 96, np.float32)
        part = part[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        v = np.asarray(Image.fromarray(part.astype(np.uint8)).resize((192, 96), Image.BOX), np.float32).ravel()
        v = v - v.mean()
        n = np.linalg.norm(v)
        return v / n if n else v

    @lru_cache(maxsize=None)
    def judge(a, b):
        if not (STORAGE / a).is_file() or not (STORAGE / b).is_file():
            return 'different'
        x, y = gray(a), gray(b)
        if x.shape == y.shape:
            d = np.abs(x - y)
            h, w = d.shape[0] // 8 * 8, d.shape[1] // 8 * 8
            if d[:h, :w].reshape(h // 8, 8, w // 8, 8).mean(axis=(1, 3)).max() <= SAME_BLOCK:
                return 'same'
        return 'alike' if float(thumb(a) @ thumb(b)) >= ALIKE else 'different'

    return lambda p, q: judge(p['imagePath'], q['imagePath'])


def summary(groups, pairs):
    several = [g for g in groups if len(g['members']) > 1]
    return (f"{sum(len(g['members']) for g in groups)} questions -> {len(groups)} groups | with 2+ copies {len(several)} holding {sum(len(g['members']) for g in several)} "
            f"| by reason {dict(Counter(g['members'][0]['reason'] for g in groups))} | pairs to look at {len(pairs)} {dict(Counter(p['kind'] for p in pairs))}")


def sample(groups, by_id, count, out):
    from PIL import Image, ImageDraw, ImageFont
    several = [g for g in groups if len(g['members']) > 1]
    always = [g for g in several if g['members'][0]['reason'] == 'ai' and any(needs_picture(by_id[m['questionId']]) for m in g['members'])]
    rest = [g for g in several if g not in always]
    chosen = always + random.Random(1).sample(rest, min(count, len(rest)))
    out.mkdir(parents=True, exist_ok=True)
    font = ImageFont.truetype('C:/Windows/Fonts/arialbd.ttf', 20)
    cell_w, cell_h, per = 640, 270, 8
    for n in range(0, len(chosen), per):
        sheet = Image.new('RGB', (cell_w * 4, (cell_h + 34) * len(chosen[n:n + per])), (190, 205, 225))
        d = ImageDraw.Draw(sheet)
        for r, g in enumerate(chosen[n:n + per]):
            y = r * (cell_h + 34)
            canon = by_id[g['canonical']]
            others, used = [], {canon['md5']}
            for m in g['members']:
                q = by_id[m['questionId']]
                if q['md5'] not in used:
                    used.add(q['md5'])
                    others.append(q)
            d.text((6, y + 6), f"#{n + r + 1} {g['subject']}  {len(g['members'])} copies ({g['members'][0]['reason']})  kept: left", font=font, fill=(0, 0, 0))
            for c, q in enumerate([canon, *others[:3]]):
                path = STORAGE / q['imagePath']
                if path.is_file():
                    im = Image.open(path).convert('RGB')
                    im.thumbnail((cell_w - 6, cell_h))
                    sheet.paste(im, (c * cell_w + 3, y + 34))
        sheet.save(out / f'S{n // per + 1:02d}.png')
    print(f'{len(chosen)} groups ({len(always)} joined by a model with figures) -> {out}')


def main(argv):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    mode, args = argv[0], dict(a[2:].split('=', 1) for a in argv[1:])
    global STORAGE
    if 'storage' in args:
        STORAGE = Path(args['storage'])
    rows, missing = load_rows(args['questions'])
    by_id = {q['questionId']: q for q in rows}
    if mode == 'need':
        need = need_reading(rows)
        Path(args['out']).write_text(json.dumps(need, ensure_ascii=False, indent=1), 'utf-8')
        print(f"{len(need)} pictures to read | missing {dict(missing)}")
    elif mode == 'group':
        verdicts = json.loads(Path(args['verdicts']).read_text('utf-8')) if 'verdicts' in args else {}
        groups, pairs = build_groups(rows, verdicts, picture_compare())
        check_groups(groups, by_id)
        out = Path(args['out'])
        out.write_text(json.dumps({'version': 1, 'groups': groups}, ensure_ascii=False), 'utf-8')
        out.with_name('pairs.json').write_text(json.dumps(pairs, ensure_ascii=False, indent=1), 'utf-8')
        print(summary(groups, pairs), '| missing', dict(missing))
    else:
        groups = json.loads(Path(args['groups']).read_text('utf-8'))['groups']
        if mode == 'check':
            check_groups(groups, by_id)
            print('ok:', summary(groups, []))
        elif mode == 'sample':
            sample(groups, by_id, int(args.get('count', 100)), Path(args['groups']).with_name('sample'))
        else:
            raise SystemExit(__doc__)


if __name__ == '__main__':
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    main(sys.argv[1:])
