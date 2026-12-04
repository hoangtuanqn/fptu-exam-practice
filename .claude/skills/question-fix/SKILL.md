---
name: question-fix
description: Fix text errors or broken wording in question pictures of the bank ("sửa đề lỗi chữ", "đề bị lỗi", a clipped table, a missing option label, duplicated options). Use before touching any bank picture or its stem/options text.
---

# Fix a broken question

## What is stored
- Students see the **picture**. `bank_questions.stem/options` is only a text copy, and it can be empty or incomplete even when the picture is right.
- Linked exam questions point to the **same picture path** as their bank question. Fixing the bank question must move all of them too.
- Bank pictures are never overwritten (project rule). That is a rule, not a technical limit. Say it that way to the owner, and explain that one fix still reaches every linked exam.

## Steps (local database only, unless the owner asks for production)
1. Find the errors. Proofread the text copy **and** open the pictures. Look for the original wording in sibling bank questions before inventing anything.
2. Tell the owner the list: clear typos apart from suspects (missing label, identical options, cut-off or garbled stem). Suspects change meaning: fix them only when the owner says so.
3. Render new pictures with the layout of `tool-normalize-practice-fepass/tools/build_frames.py` (import `draw`, write only to a work folder). Keep a figure or table; redraw a damaged table with numbers checked digit by digit against the original, and recompute the answer from them.
4. Compare old and new **by eye, every picture**, before writing anything.
5. Save each picture under a new name in `storage/bank/<SUBJECT>/`. In one transaction update the bank row (`imagePath`, `imageHash` from `hashQuestionImage`, `stem`, `options`) and its linked exam rows (`imagePath`, `imageHash`). Keep `matchKey` (lessons use it), keep option order and the answer. Save the old values to an undo file.
6. `npm run bank -- verify` before and after: no new problem.
7. Lessons that mention the broken wording ("đề viết ...") are now wrong: search, fix, `npm run lessons -- load`.
8. Stored AI explanations may quote the old wording: count them and tell the owner. A changed answer always needs a new explanation.

## Report to the owner (Vietnamese)
Name questions by content, never by internal id. List every wording **you invented or chose** (for example a replacement for a duplicated option), what was not checked, and that nothing is on production.
Risk to mention: importing an exam that still has the old wording may not be recognised as the same question.
