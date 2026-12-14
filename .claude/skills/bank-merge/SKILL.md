---
name: bank-merge
description: Merge newly uploaded exams into the question bank. ALWAYS use when the owner says "gộp đề mới vào kho", "gộp vô kho", asks to add or sync new exams into the question bank, asks why a new exam is not in the bank, or asks how new exams are handled. Local database only unless the owner asks for production in that message.
---

# Merge new exams into the question bank

## How exams are handled (decided by the owner)

1. The owner uploads an exam by hand. It gets its own folder `storage/exams/<thread>/` and works as a normal, unlinked exam. **No automatic lookup, no automatic AI.**
2. Only when the owner asks, follow this runbook: Claude reads the new pictures with vision, matches them against the bank and links them.
3. After a merge every linked question shows one picture from `storage/bank/<SUBJECT>/`; exams only point to it. A question used by a single exam is in the bank too.

## What belongs in the bank

Defined only in `backend/src/constants/question-bank.ts`: FE multiple-choice exams with 20 or more questions. English skill subjects (ENG, ENH, ENM, ENT, ENW), PE, quizzes and smaller exams never go in. The commands filter by this; never force an exam in. If the owner changes the rule: edit that file with its test, then `npm run bank -- release --dry-run`, `release` (server stopped, database dumped) and `verify`.

## When are two questions the same

- Same subject, same stem, same choose count and the same set of options. **Option order is ignored.**
- Any difference in a number, a negation, a symbol, an operator, code, or the case of a word means different.
- Questions with a figure, table or formula picture: same only when the pictures show the same content.
- Unsure: keep them apart. A wrong merge is much worse than a duplicate.
- Different subject codes never share a question.

## Answers

- A bank answer already approved is never changed by a new exam. A new copy that disagrees only marks the question `NEEDS_REVIEW`; the admin approves it in the exam editor.
- A new exam uploaded without answers receives the approved bank answer when linked.
- Between copies of a new bank question: default, pending, failed or empty answers do not count; all equal wins; exactly one hand-set answer wins (flagged if outvoted); with none hand-set a strict majority wins; otherwise it is a conflict to solve (step 9).
- Ordering and matching answers keep their order.
- Bought explanations and unlocks count only in the exam where they were bought. Explanation text is reused.

## Safety

- Local database only. Production (VPS, `push:exams`) only when the owner asks for it in that message; the server there must already run the bank code, or linked exams fail to import and `bank/` pictures would be served without the access check.
- Never start MySQL yourself; ask the owner (Laragon). Never print `DATABASE_URL` or any password.
- Stop before writing anything if the backend server is running (port `PORT` of `backend/.env`): ask the owner to stop it.
- Never delete or overwrite a picture. Old exam pictures stay until the owner approves a cleanup.
- Spawn Haiku or Sonnet subagents only. Tell the owner the number of pictures to read before reading more than a few exams (a full read costs roughly a few thousand tokens per question).
- Do not run Python scripts from stdin (`python -I -`) on this machine; write a file.

## Paths

- `TOOL` = sibling folder `../tool-normalize-practice-fepass` (grouping tool, saved texts, verdicts). Not a git repository.
- `WORK` = a new folder `TOOL/work/bank/merge-<yyyymmdd-hhmm>/`. Never reuse an old one. Give the commands absolute paths.
- `npm` commands run in `backend/`, `python` commands in `TOOL`.

## Steps

1. `git status` and branch: use an up-to-date `main`. `npm run bank -- verify`. "chưa nối: 0" means nothing to merge: say so and stop. Any "Lỗi" line: fix that first (a line "outside the bank rule" means `release`).
2. Server stopped. Dump the local database with the local `mysqldump` (`--single-transaction --hex-blob --default-character-set=utf8mb4`, gzip) to `WORK/before.sql.gz`; it must end with `Dump completed`.
3. `npm run bank -- export --new --out=WORK/questions.json`. Rows without `text` are new; rows with `text` are the bank's own copies with their stored text.
4. `python -I tools/bank_group.py need --questions=WORK/questions.json --out=WORK/need.json`. These pictures must be read. A picture that is byte-for-byte a bank picture is not listed: it joins without reading.
5. This reading is a job of the sibling tool, not of this project (rule 15 in `CLAUDE.md`): do it from `TOOL`, keeping every script and output there. Read the pictures, one subagent per exam (large exams: batches of about 20). Each reads `backend/storage/<imagePath>` and adds keys to two files under `TOOL`, keeping what they already hold (if the key is already there from earlier work, do not read it again):
   - `textFile` (`ocr/<thread>.json`): `{"thread": "<thread>", "questions": {"<file>": {"source": "read", "stem": "...", "options": ["...", "..."], "choose": 1}}}`
   - `flagFile` (`work/reads/<thread>.json`): `{"<file>": {"flags": {"figure": false, "table": false, "formula": false, "code": false}}}`

   Reading rules, to paste into the subagent prompt: transcribe verbatim, never solve, fix or translate; options in picture order without their letter; `choose` from the "(Choose N answer)" line; copy every digit, sign and operator exactly; superscripts as `x^2`, never flattened; code keeps its line breaks and sets `code`; set `figure`/`table`/`formula` when the picture holds one; a question that exists only as a picture gets stem `(See picture)` and `figure` true; hidden, cut-off or unreadable text is never guessed — leave the key out (the question stays on its own) and report it.
6. Check the reading yourself: at least three pictures per exam, and every question with long digit strings, against the picture.
7. `python -I tools/bank_group.py group --questions=WORK/questions.json --out=WORK/groups.json --verdicts=TOOL/work/bank/verdicts.json`. Read its summary line; "missing text" should be only the questions you left out on purpose (bank copies and exact files aside).
8. `WORK/pairs.json` lists pairs to compare. Look at both pictures (`imageA`, `imageB`) and merge `"<key>": true|false` into `TOOL/work/bank/verdicts.json` (never replace the file; unsure = false). A Haiku subagent may judge them, but **look at every `true` yourself**: one false merge happened where a single letter of one option differed. Repeat step 7 until no pairs are left.
9. `npm run bank -- apply --groups=WORK/groups.json --dry-run --report=WORK/apply-dry.json`.
   - `needsReview` (copies with different answers): have a Sonnet subagent solve each one from its picture using the course material in `../tool-paper-fepass/curriculum/<SUBJECT>/`; for a trap question or no material use the safest-answer elimination rule in `../tool-paper-fepass/RULES.md`. Write `WORK/ai-answers.json`: `{"<key>": {"answer": "A C", "reason": "...", "source": "course|safest", "options": [<the options of that review item, same order>]}}`. These answers stay waiting for admin review.
   - `skipped`: `regroup` = a group touches two bank questions or would move one: look at the pictures, record a `false` verdict if they differ, and tell the owner; `image-changed`, `missing-question`, `wrong-subject`, `bad-order` = export again.
10. Same command without `--dry-run`, with `--answers=WORK/ai-answers.json` if written. Check: new links are the new questions; existing bank answers unchanged.
11. `npm run bank -- cutover --dry-run`: rows = the newly linked questions. Then `npm run bank -- cutover --report=WORK/cutover.jsonl`, `npm run bank -- cutover-verify --report=WORK/cutover.jsonl` (no differences) and `npm run bank -- verify` (0 problems). Open one or two reordered pairs and compare old and bank picture by eye.
12. Report in Vietnamese: exams merged; new questions; how many joined existing bank questions and how many created new ones; answers waiting for review; questions left unlinked and why; that the server can be started; rollback = restore `WORK/before.sql.gz` (old pictures are untouched). Say what was not checked.

## Not part of a merge

Redrawing pictures into the FEPass frame, rewriting hidden text, fixing answers and pushing to production are separate jobs: do them only when asked. Redraw or fix pictures **before** merging (a bank picture is never overwritten; replacing one later means a new bank file and updating every row that shows it).
