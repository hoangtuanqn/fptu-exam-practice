"""report.py: one Vietnamese report from every <SUBJECT>/doubts.txt: broken pictures first, then doubtful answers."""
import glob, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
broken, unsure = [], []
for f in sorted(glob.glob('*/doubts.txt')):
    for line in open(f, encoding='utf-8').read().splitlines():
        title, q, answer, reason = line.split(' | ', 3)
        (broken if 'BROKEN' in reason[:20] else unsure).append((title, q, answer, reason))
with open('BAO-CAO.md', 'w', encoding='utf-8') as out:
    for head, rows in (('Câu hỏng ảnh (thiếu hình, công thức, code): đáp án chỉ là đoán', broken), ('Câu còn nghi ngờ: đã ghi đáp án an toàn nhất', unsure)):
        out.write(f'## {head} ({len(rows)})\n\n')
        out.writelines(f'- {t}, {q}: {a}. {r}\n' for t, q, a, r in rows)
        out.write('\n')
from collections import Counter
print('broken', len(broken), dict(Counter(t.split()[0] for t, *_ in broken)), 'exams with broken', len({t for t, *_ in broken}), '| unsure', len(unsure))
