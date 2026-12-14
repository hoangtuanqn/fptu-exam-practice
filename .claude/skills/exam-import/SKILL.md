---
name: exam-import
description: Import normalized exam folders (tool-normalize-practice-fepass/exam_output) into the system, or count which exams are not imported yet. Use when the owner says "import đề", "đề mới chưa import", "đưa đề vào hệ thống", or asks about importing exams from a folder.
---

# Import exam folders

## The owner's requirements (do not ask again)

- Import FE, RE and TE exams. **Never import quiz exams.** PE exams are not imported by this job either.
- Titles must match the existing ones: `<CODE> - <TERM> - [variant] - FE|RE|TE<n>`, term `SP|SU|FA` + 2 digits (`SUM23` -> `SU23`, `2ndFE` -> `RE`), subject code spelled as existing titles spell it.
- A folder name with a term but no type (`CSD201 - SP25 - B5 - 1`) is an FE: `FE` goes at the end of the title. `ME` folders are midterms: not imported.
- Source: `../tool-normalize-practice-fepass/exam_output/<subject>/<exam>/images/Q<n>.webp` (text and figures: `ocr.json` beside it).
- A folder with 50 or more pictures is full: number gaps are only renumbered (the normalizer pads after the last number), never filled. Renumber the source folders too: in `tool-normalize-practice-fepass/paper`, `python -I tools/renumber.py <folder list> --apply`.
- A folder with fewer than 50: a missing `Q<n>` is filled with a bank question of the same subject (copy of the bank picture, no link, no answer), never beyond 50; the rest is renumbered. Report how many `FILLED` and `RENUMBERED`.
- A folder with fewer than 10 pictures is a broken download: skipped.
- Repeated work over many folders is done by a script, never by hand.
- Local database only. Production only when the owner asks in that message (`push:exams`).
- Importing never joins the question bank (see `bank-merge`).

## Steps

Run in `backend/`, MySQL already started by the owner.

1. Preview: `npm run import:exam-folders -- ../../tool-normalize-practice-fepass/exam_output`. It writes nothing.
2. Read every renamed line (`<- old name`) and every skipped line. Fix a wrong name rule in `scripts/lib/exam-folder-name.ts` (test: `test/exam-folder-name.test.ts`).
3. Same command with `--apply`. It uses the admin upload service, never overwrites a title, and can be re-run after a failure.
4. Text and figures: `npm run import:texts -- --dir=../../tool-normalize-practice-fepass/exam_output/<subject>` (`--dry-run` first). It reports exams whose numbers do not line up.
5. Run the preview again: "To import: 0". Report in Vietnamese: imported, skipped and why, failures.

## Mistakes already made (do not repeat)

- Counting missing exams by folder name only: exams already imported under another name (`SWR302 - 2ndFE - SUM23` = `SWR302 - SU23 - 2ndFE`) were reported as missing. Compare picture hashes too; the script does.
- Comparing pictures only with the database: two new folders with the same exam were both imported (`SPM401 - SU23 - FE` / `- H1 - FE`). The script now compares them with each other too.
- Trusting the preview count: an exam with a missing picture (`Q<n>.webp` gap) passes the preview and fails on `--apply`. Gaps are filled by the script (see above); report any `FAILED` line.
- Listing the quiz exam among the exams to import.
- Reporting a count before checking names against the standard format.
- `_Done` in a subject folder name does not mean the exams are in the database.
- Filling every gap of a full exam made a 50-question paper into 60 (`MAD101 - SP22 - FE`).
- Real FE/RE folders with the type glued to the skill or sitting (`RFE`, `LRE`, `FEC1`) were skipped as "name not understood": check that list for them.

## Known limits

- The folders hold no `ans.json`, so imported exams have no real answers (`answer_source = DEFAULT`). Say so in the report; solving answers is a separate job, only on request.
- Fewer pictures than questions in the database can exist (`ACC101 - FA22 - FE`: 50 pictures, 43 questions): report it, do not overwrite.

## Speed (owner's rule)

- Never write sequential loops for independent work (file copies, uploads, hashing, reads): run as much in parallel as is safe, with `scripts/lib/in-parallel.ts`.
- Keep a step sequential only when parallel runs would conflict (e.g. creating the same bank question), and say why in a comment.
- Mistake made: `sync-exams` uploaded about 16,000 pictures one by one and the push took over an hour.
