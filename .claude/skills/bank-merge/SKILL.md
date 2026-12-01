---
name: bank-merge
description: Merge newly uploaded exams into the question bank. Use when the owner says "gộp đề mới vào kho", asks to add exams to the question bank, or asks why a new exam is not in the bank. Local database only unless the owner asks for production in that message.
---

# Merge new exams into the question bank

Hand-uploaded exams keep their own folder and work unlinked. This runbook links their questions to the bank when the owner asks. Nothing runs automatically.

## Rules

- Which exams belong: `backend/src/constants/question-bank.ts` (FE, 20+ questions, no English skill subjects). The commands already filter; never force an exam in.
- When unsure whether two pictures are the same question, keep them apart. A wrong merge is much worse than a duplicate.
- Same question = same subject, stem, choose count and the same set of options (order ignored). Any difference in a number, negation, symbol or word case means different.
- Reading pictures: Haiku or Sonnet subagents only. Transcribe verbatim; check every digit against the picture. Never solve or "correct" a question.
- Never delete or overwrite a picture. Never run `release` here.

Paths: `TOOL` is the sibling folder `../tool-normalize-practice-fepass` (holds the grouping tool and its saved texts). `WORK` is a new dated folder `TOOL/work/bank/merge-<yyyymmdd-hhmm>/`. Pass absolute paths to the commands. `npm` commands run in `backend/`, `python` commands in `TOOL`.

## Steps

1. `npm run bank -- verify`. No unlinked questions listed: stop, nothing to merge. Any "Lỗi" line: stop and fix that first.
2. Ask the owner to stop the backend server and check nothing listens on its port. Dump the local database to `WORK/before.sql.gz` (it must end with `Dump completed`).
3. `npm run bank -- export --new --out=WORK/questions.json` (new questions plus one bank copy per bank question of those subjects, with its stored text).
4. `python -I tools/bank_group.py need --questions=WORK/questions.json --out=WORK/need.json`. These pictures need reading (a picture that is byte-for-byte a bank picture is not listed). Tell the owner the count before reading more than a few exams.
5. For each exam in `need.json`, a subagent reads `backend/storage/<imagePath>` and writes two files under `TOOL`. Add keys; keep what a file already holds.
   - `textFile` (`ocr/<thread>.json`): `{"thread": "<thread>", "questions": {"<file>": {"source": "read", "stem": "...", "options": ["...", "..."], "choose": 1}}}`. Options in picture order without the letter. Code keeps its line breaks. Unreadable or not multiple choice: leave the key out (the question stays on its own).
   - `flagFile` (`work/reads/<thread>.json`): `{"<file>": {"flags": {"figure": false, "table": false, "formula": false, "code": false}}}`, true when the picture holds that.
   Check a few texts per exam against the pictures yourself.
6. `python -I tools/bank_group.py group --questions=WORK/questions.json --out=WORK/groups.json --verdicts=TOOL/work/bank/verdicts.json`.
7. `WORK/pairs.json` lists pictures to compare. Look at both (`imageA`, `imageB` under `backend/storage/`) and add `"<key>": true|false` to `TOOL/work/bank/verdicts.json` (unsure = false). Run step 6 again until no pairs are left.
8. `npm run bank -- apply --groups=WORK/groups.json --dry-run --report=WORK/apply-dry.json`. Read it: `skipped` with `regroup` means a group touched two bank questions or moved one; look at those and tell the owner. Then the same command without `--dry-run`.
9. `npm run bank -- cutover --dry-run`, then `npm run bank -- cutover --report=WORK/cutover.jsonl`, then `npm run bank -- cutover-verify --report=WORK/cutover.jsonl` and `npm run bank -- verify` (0 problems).
10. Report in Vietnamese: new questions, how many joined existing bank questions, how many new bank questions, answers waiting for review (admin approves them in the exam editor), anything left unlinked and why. Rollback: restore `WORK/before.sql.gz`; old pictures are untouched.

A linked question takes the bank's answer when it has an approved one, so a new exam uploaded without answers receives them here. A new copy that disagrees never changes the bank answer; it marks the question for review.
