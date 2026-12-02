# Exam picture tool (normalize)

Python tools that built the FEPass question pictures and the question bank data. They work on `backend/storage/exams` of this repo.

Read `HANDOFF.md` first (what was done, the loop, the owner's rules), then `rules/LESSONS.md` and `rules/MODELS.md`.

## Layout
- `tools/`: the scripts (frame building, reading checks, `bank_group.py`, `sync_local.py`, ...). Run them from this folder, e.g. `python -I tools/bank_group.py ...`.
- `rules/`: prompts and rules for the reading steps.
- `assets/`: FEPass logo and the corner template.
- `ocr/` (git-ignored): text read from every picture, one JSON per exam. Not stored in the database.
- `work/` (git-ignored): data and one-off scripts: `reads/` (saved reads), `bank/` (question bank grouping, verdicts, answers), `ansaudit/`, `prodbank/`, `guess/`, `qbank.db`, `borrowed.tsv`, `tessdata/` (local OCR).

## Not carried over
Old output folders (`out`, `out_v2`, `out_files`: the final pictures live in `backend/storage`), database and storage backups, contact sheets and scratch logs.
`tools/build_from_reads.py` still reads the curriculum and question sources of the sibling tool `tool-convert-paper-fepass`.
