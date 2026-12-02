"""Tests of tools/bank_group.py (assert based). usage: python -I tools/bank_group_test.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bank_group import build_groups, check_groups, critical, norm, option_order  # noqa: E402

ABCD = ['alpha particle', 'beta particle', 'gamma ray', 'delta wave']
STEM = 'Which of these is emitted first by the unstable nucleus in the experiment described above?'


def row(qid, stem=STEM, options=ABCD, subject='PHY101', choose=1, md5=None, figure=False, source='read', pixels=100, created='2026-01-01', code=False):
    return {'questionId': qid, 'subject': subject, 'imagePath': f'exams/{qid}/Q.webp', 'examCreatedAt': created, 'stem': stem, 'options': list(options),
            'choose': choose, 'md5': md5 or f'md5-{qid}', 'figure': figure, 'source': source, 'pixels': pixels, 'code': code}


def run(*rows, verdicts=None):
    groups, pairs = build_groups(list(rows), verdicts or {})
    check_groups(groups, {r['questionId']: r for r in rows})
    return groups, pairs


def V(a, b):
    return '|'.join(sorted((f'md5-{a}', f'md5-{b}')))


def ids(groups):
    return sorted(sorted(m['questionId'] for m in g['members']) for g in groups)


def test_norm_and_critical():
    assert norm('It’s  “x” – 1 …') == 'It\'s"x"-1...'
    assert norm('String') != norm('string')
    assert norm('10²') != norm('102') and norm('x²') == norm('x^2') and norm('SiO₂') == norm('SiO2')
    assert critical('10²', '102') and not critical('SiO₂ layer', 'SiO2 layer')
    sub = [row(1, stem=STEM + ' SiO2'), row(2, stem=STEM + ' SiO₂')]
    assert ids(run(*sub)[0]) == [[1, 2]]
    assert critical('x == 1', 'x = 1')
    assert critical('String name', 'string name')
    assert critical('pay 5000 now', 'pay 9000 now')
    assert critical('Which is true?', 'Which is NOT true?')
    assert critical('It is allowed', "It isn't allowed")
    assert not critical('Which of these is emitted first?', 'Which of thesee is emitted first?')
    assert critical('x = 5, y = 3', 'x = 3, y = 5') and critical('You can see it', 'You cannot see it')


def test_option_order():
    assert option_order(['b', 'a'], ['a', 'b']) == [1, 0]
    assert option_order(['a', 'c'], ['a', 'b']) is None
    assert option_order(['a', 'a'], ['a', 'a']) is None
    assert option_order(['a'], ['a', 'b']) is None


def test_reordered_options_group_with_their_order():
    groups, pairs = run(row(1), row(2, options=[ABCD[2], ABCD[0], ABCD[3], ABCD[1]], created='2025-01-01'))
    assert ids(groups) == [[1, 2]] and pairs == []
    g = groups[0]
    assert g['canonical'] == 1 and g['options'] == ABCD  # newest wins at equal quality
    assert {m['questionId']: (m['order'], m['reason']) for m in g['members']} == {1: ([0, 1, 2, 3], 'text'), 2: ([2, 0, 3, 1], 'text')}


def test_identical_pictures_group_even_when_unreadable():
    groups, _ = run(row(1, md5='same'), row(2, md5='same', stem='', options=[], source='ocr'))
    assert ids(groups) == [[1, 2]]
    assert [m['reason'] for m in groups[0]['members']] == ['bytes', 'bytes'] and groups[0]['options'] == ABCD
    groups, _ = run(row(3, md5='x', stem='', options=[]), row(4, md5='x', stem='', options=[]))
    assert ids(groups) == [[3, 4]] and groups[0]['options'] == [] and [m['order'] for m in groups[0]['members']] == [[], []]


def test_differences_that_matter_never_group():
    for a, b in (('x == 1', 'x = 1'), ('String', 'string'), ('5000', '9000'), ('is allowed', 'is NOT allowed')):
        groups, pairs = run(row(1, stem=f'{STEM} {a}'), row(2, stem=f'{STEM} {b}'))
        assert ids(groups) == [[1], [2]] and pairs == [], (a, b, pairs)
    groups, pairs = run(row(1), row(2, choose=2))
    assert ids(groups) == [[1], [2]] and pairs == []
    groups, _ = run(row(1), row(2, subject='CHE101'))
    assert ids(groups) == [[1], [2]]


def test_same_text_with_another_figure_needs_a_look():
    groups, pairs = run(row(1, figure=True), row(2, figure=True))
    assert ids(groups) == [[1], [2]]
    assert [(p['a'], p['b'], p['kind']) for p in pairs] == [(1, 2, 'figure')]
    groups, pairs = run(row(1, figure=True), row(2, figure=True), verdicts={V(1, 2): True})
    assert ids(groups) == [[1, 2]] and sorted(m['reason'] for m in groups[0]['members']) == ['ai', 'ai']
    groups, _ = run(row(1, figure=True), row(2, figure=True), verdicts={V(1, 2): False})
    assert ids(groups) == [[1], [2]]
    for source in ('ocr',):
        assert ids(run(row(1, source=source), row(2, source=source))[0]) == [[1], [2]]  # picture content unknown
    assert ids(run(row(1, stem='Look at the figure and choose.'), row(2, stem='Look at the figure and choose.'))[0]) == [[1], [2]]


def test_unreadable_options_stay_alone():
    for options in (['a [?]', 'b', 'c', 'd'], ['a', 'a', 'c', 'd'], ['a', '', 'c', 'd'], []):
        groups, pairs = run(row(1, options=options), row(2, options=options))
        assert ids(groups) == [[1], [2]] and pairs == [], options
    groups, _ = run(row(1, options=[]), row(2, options=[]))
    assert len({g['key'] for g in groups}) == 2


def test_near_text_merges_only_on_a_true_verdict():
    near = row(2, stem=STEM.replace('experiment', 'experimnet'))
    groups, pairs = run(row(1), near)
    assert ids(groups) == [[1], [2]] and [(p['a'], p['b'], p['kind']) for p in pairs] == [(1, 2, 'near')]
    groups, _ = run(row(1), near, verdicts={V(1, 2): True})
    assert ids(groups) == [[1, 2]]
    groups, _ = run(row(1), near, verdicts={V(1, 2): False})
    assert ids(groups) == [[1], [2]]


def test_a_no_verdict_blocks_a_merge_through_a_third_question():
    a, b, c = row(1, figure=True), row(2, figure=True), row(3, figure=True)
    groups, _ = run(a, b, c, verdicts={V(1, 2): True, V(2, 3): True, V(1, 3): False})
    assert ids(groups) in ([[1, 2], [3]], [[1], [2, 3]])


def test_readable_redrawn_frame_is_canonical():
    groups, _ = run(row(1, md5='m', source='ocr', pixels=900, created='2026-05-01'), row(2, md5='m', source='read', pixels=100))
    assert groups[0]['canonical'] == 2
    groups, _ = run(row(3, pixels=100, created='2026-05-01'), row(4, pixels=200, created='2025-01-01'))
    assert groups[0]['canonical'] == 4


def test_members_carry_the_picture_and_a_verdict_follows_the_picture():
    groups, pairs = run(row(1, figure=True), row(2, figure=True))
    assert groups[0]['members'][0]['imageMd5'] == 'md5-1' and pairs[0]['key'] == V(1, 2)
    said = {V(1, 2): True}
    assert ids(run(row(1, figure=True), row(2, figure=True), verdicts=said)[0]) == [[1, 2]]
    redrawn = row(2, figure=True, md5='another picture')
    assert ids(run(row(1, figure=True), redrawn, verdicts=said)[0]) == [[1], [2]]


def test_code_that_differs_is_never_nearly_the_same():
    opts = ['yydddddbb', 'ytytdcdcdcdcdababa', 'aaacccctt', 'ytdcda']
    a = row(1, stem='What will be the output of the following code? print(s[::-2])', options=opts, code=True)
    b = row(2, stem=a['stem'], options=[*opts[:2], 'aaaccccctt', opts[3]], code=True)
    assert build_groups([a, b], {V(1, 2): True}) [1] == [] and ids(build_groups([a, b], {V(1, 2): True})[0]) == [[1], [2]]
    assert ids(run(row(3, stem=a['stem'], options=opts, code=True), row(4, stem=a['stem'], options=opts, code=True))[0]) == [[3, 4]]


def test_numbers_are_checked_against_any_reading_of_the_kept_picture():
    with_line = STEM + ' (Choose 2 correct answers)'
    twins = [row(1, md5='k', stem=with_line, created='2025-01-01'), row(2, md5='k', created='2026-05-01')]  # one picture, read twice
    third = row(3, stem=with_line, source='ocr', created='2024-01-01')
    groups, _ = run(*twins, third, verdicts={'k|md5-3': True})
    assert ids(groups) == [[1, 2, 3]] and groups[0]['canonical'] == 2


def test_a_re_encoded_picture_with_the_same_text_merges_without_a_model():
    a, b, c = row(1, figure=True), row(2, figure=True), row(3, figure=True)
    compare = lambda x, y: 'same' if {x['questionId'], y['questionId']} == {1, 2} else 'different'
    groups, pairs = build_groups([a, b, c], {}, compare)
    check_groups(groups, {q['questionId']: q for q in (a, b, c)})
    assert ids(groups) == [[1, 2], [3]] and groups[0]['members'][0]['reason'] == 'text'
    assert [(p['a'], p['b'], p['kind']) for p in pairs] == [(1, 3, 'figure')]  # one pair per other cluster left
    groups, pairs = build_groups([row(1, figure=True), row(2, stem=STEM + ' x', figure=True)], {}, lambda x, y: 'same')
    assert ids(groups) == [[1], [2]]  # the text must be the same too


def test_a_picture_placeholder_is_judged_by_the_picture():
    shown = dict(stem='(See picture)', options=['(i)', '(ii)', '(iii)', '(iv)'], figure=True)
    a, b = row(1, **shown), row(2, **shown)
    assert build_groups([a, b], {}, lambda x, y: 'different')[1] == []
    assert [(p['a'], p['b']) for p in build_groups([a, b], {}, lambda x, y: 'alike')[1]] == [(1, 2)]
    assert ids(build_groups([a, b], {}, lambda x, y: 'same')[0]) == [[1, 2]]
    long = ['(See picture) choose the right integral number one', 'option two stays', 'option three stays', 'option four stays']
    near = [row(3, stem='(See picture)', options=long), row(4, stem='(See picture)', options=[long[0] + 'x', *long[1:]])]
    assert build_groups(near, {})[1] == []  # placeholder text is never "nearly the same"


def test_output_is_deterministic():
    rows = [row(1), row(2, options=ABCD[::-1]), row(3, figure=True, stem='other'), row(4, subject='CHE101')]
    assert build_groups(rows, {}) == build_groups(rows[::-1], {})


def merge_files(tmp):
    """A questions.json of new questions plus one bank copy, with pictures in a temporary storage."""
    import json
    from PIL import Image
    rows = [{'questionId': 1, 'threadId': 'zz-old', 'subject': 'PHY101', 'number': 1, 'imagePath': 'bank/PHY101/1-a.webp', 'examCreatedAt': '2026-01-01', 'text': {'stem': STEM, 'options': ABCD, 'choose': 1}},
            {'questionId': 2, 'threadId': 'zz-new', 'subject': 'PHY101', 'number': 1, 'imagePath': 'exams/zz-new/images/Q1.webp', 'examCreatedAt': '2026-02-01'},
            {'questionId': 3, 'threadId': 'zz-new', 'subject': 'PHY101', 'number': 2, 'imagePath': 'exams/zz-new/images/Q2.webp', 'examCreatedAt': '2026-02-01'},
            {'questionId': 4, 'threadId': 'zz-new', 'subject': 'PHY101', 'number': 3, 'imagePath': 'exams/zz-new/images/Q3.webp', 'examCreatedAt': '2026-02-01'}]
    for r, shade in zip(rows, (10, 10, 90, 90)):  # question 2 is the same file as the bank copy, 3 and 4 are one new file
        path = tmp / r['imagePath']
        path.parent.mkdir(parents=True, exist_ok=True)
        Image.new('L', (64, 64), shade).save(path, 'WEBP', lossless=True)
    file = tmp / 'questions.json'
    file.write_text(json.dumps(rows), 'utf-8')
    return file


def test_stored_text_of_the_bank_is_used_and_only_unknown_pictures_need_reading():
    import tempfile
    import bank_group
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        old = bank_group.STORAGE
        bank_group.STORAGE = tmp
        try:
            rows, missing = bank_group.load_rows(merge_files(tmp))
            copy = rows[0]
            assert (copy['stem'], copy['options'], copy['choose'], copy['source']) == (STEM, ABCD, 1, 'read') and missing['text'] == 3
            need = bank_group.need_reading(rows)
            assert [(n['thread'], n['file'], n['imagePath']) for n in need] == [('zz-new', 'Q2.webp', 'exams/zz-new/images/Q2.webp')], need
            groups, _ = build_groups(rows, {})
            assert [1, 2] in ids(groups) and [3, 4] in ids(groups)
        finally:
            bank_group.STORAGE = old


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'):
            fn()
    print('ok')
