# MODELS: which model does which job (user, 2026-11-28: "save money")

Goal: every question image of `practice-fe-fptu` ends as ONE frame in the FEPass template (`../tool-convert-paper-fepass`: `rules/FRAMES.md` section 12, `rules/LAYOUT.md`, `rules/TYPES.md`, `rules/SOURCE.md`). Text is read and redrawn; pictures, tables and figures are cropped. Read those files first; this file only decides WHO does each step and how to spend as little as possible.

How the models are reached (user, 2026-11-28): NO API key. The work runs inside the user's Claude Code session (Claude Pro) as SUBAGENTS: `Agent` with `model: "haiku"` for the cheap read, `model: "sonnet"` for the strong steps. A subagent reads an image with the `Read` tool. The main session only dispatches, checks and builds. Cost = the user's plan usage, not dollars; the user can watch it with `/usage`.
Never use a bigger model than the table says. Never call a model for a step a script can do.

## 1. Routing table

| Step | Who | Why |
|---|---|---|
| Skip pages that already are the FEPass frame; classify layout (red divider, blue header, window...); crop panels; whiten watermarks; draw the frame (`build_frames.py`); write files | **Scripts, no model** | Free, deterministic, same input = same bytes |
| Read a clean, plain-text MCQ (stem, options, `Choose N`) into JSON | **Haiku** | Cheap, good enough on sharp printed English |
| Everything Haiku fails the gates on (section 3); pages flagged `figure`, `table`, `code`, `formula`, CJK, blurry, `Choose` unreadable | **Sonnet** | Structure matters: code indentation, LaTeX, table cells. Clean printed Vietnamese stays with Haiku (user, 2026-11-30, see LESSONS.md) |
| Audit: Sonnet re-reads a random 3% of Haiku pages per exam (min 5) and compares with Haiku's JSON; a mismatch rate above 2% sends the whole exam back to Sonnet | **Sonnet** | Catches silent errors the gates cannot see |
| Final look: contact sheets (12 frames per image) of the built exam | **Sonnet** (or the user) | Layout, cut text, leftover marks |
| Decide an unknown layout, an odd crop box, a rule conflict | **Sonnet**, then write the new rule in `TYPES.md` style | Judgement |

Never use a model for: choosing answers (only when the user asks, `SOURCE.md`), rewording a question, fixing meaning. Haiku transcribes VERBATIM: no corrections, uncertain words marked `[?]`. Typos are fixed later by the strong model, each fix listed in the report (`RULES.md` section 5 of the sibling tool).

## 2. Haiku read (the cheap step)

- A script builds CONTACT SHEETS: the content crops of 6-10 questions stacked in one PNG, each labelled with its file name (`tools/sheets.py` of the sibling tool is the model). One `Read` of one sheet = several questions, so far fewer image reads than one per question.
- One Haiku subagent gets a few sheets of ONE exam and writes `work/reads/<thread>.json` itself (it does not paste results back into the chat): `{"Q12.webp": {"choose": 1, "stem": [...], "options": [...], "flags": {...}}}`. Instructions: transcribe VERBATIM, no corrections, `[?]` for an uncertain word, set a flag instead of guessing for figure, table, code, formula, CJK, unreadable.
- Run subagents in the background, a few at a time, never one per question. Results already in `work/reads/` (per exam: `<thread>_a.json`, `_b`, ... Haiku; `_d.json` the strong re-read of the rejects; `<thread>_fixes.json` typo fixes) are never read again.
- A page the layout script already knows is a figure/table/code/CJK page skips Haiku and goes straight to the strong step.

## 3. Gates (scripts, free) that decide Haiku's output is accepted

A read is accepted only when ALL hold; otherwise it goes to Sonnet (once), and if Sonnet fails too it is left unconverted and reported:
1. Valid shape: 2-8 options, letters A, B, C... in order, no empty or duplicated option, `choose` 1-8.
2. No glued words or stray symbols (`acontract`, `(il)`, `U_K.`), no `[?]`.
3. Words are known: every word appears at least twice in earlier batches or `curriculum/`, or in 3+ questions of the same exam (as `tools/ocr.py` does); an unknown word sends the page to Sonnet.
4. Same question seen in another exam (same `imageHash` group): the two reads must be identical after normalising spaces and case; if they differ, Sonnet reads both images and decides.
5. The `flags` are all false.

## 4. Usage rules (the plan has limits, so spend carefully)

1. Pilot first: one exam, then report sheets read, subagents used, the share that escalated and how much `/usage` moved, BEFORE any bulk run. Bulk runs go exam by exam, stopping when the user says.
2. Only read pages that need it: skip FEPass frames, skip pages already in `work/reads/`, skip exact duplicate images.
3. Crop before reading (the panel, not 1920x1000 of screen); sheets, not single images.
4. The strong model sees a page at most once per run; a second failure is a report line, not a retry loop.
5. Log every subagent job (exam, model, sheets, pages accepted/escalated) in `work/usage.csv`.
6. If the plan limit is reached, stop and tell the user where the run stopped; the cache makes the next session resume for free.

## 5. Pictures, tables, code, math (from the sibling tool, unchanged)

Visual blocks are cropped into `work/<thread>/assets/`, watermarks whitened (light neutral grey >= 225, mid-grey marks by inpainting), placed in the right column (max 800x380). Code is a `{"code": [...]}` item re-indented by nesting (`tools/indent.py`); formulas are LaTeX (`"tex": true`). Never redraw a graph, never retype a table. A mark that cannot be removed without damage is reported, never shipped silently.

## 6. Order of work and reporting

One exam (thread) at a time: classify -> Haiku reads -> gates -> Sonnet on the rejects -> audit -> build frames -> contact-sheet check -> report (exam, frames, escalated, cost, anything unreadable, every typo fix). Redo only the frames that are wrong. Nothing is written into `backend/storage` or the database until the user has seen the built exam and says so.

## 7. What every read leaves behind (so the earlier plan can run later without reading again)

The goal of the reading is not only the frame: it builds the question bank `work/qbank.db` (`tools/qbank.py`). For every exam that is read, in this order:
1. Final text per question in `work/reads/<thread>.json`: `choose`, `stem`, `options`, `hash` (whole question, option order kept), `hash_sorted_options` (same question with options reordered), `stem_hash` (stem only). Hashes use lower-cased text with everything but letters and digits removed, so they do not depend on image size, format or frame.
2. A repeated question inside an exam (same `hash`) gets no frame: drop it, renumber the rest 1..N, write the old-to-new map to `<thread>_map.json` (`RULES.md` of the sibling tool; the user ordered it for 1579, 2026-11-28).
3. `python -I tools/qbank.py add <thread>` stores exam (subject, term, year), every question (new number, DB number, DB question id, image hash, text, hashes) and each removed repeat (`duplicate-of:<n>`, with its DB id so the database can be updated later).
4. `qbank.py dups [subject]` then lists the same question across exams. That one table feeds the later work: one answer per question (`audit-group-answers`-style check, AI + slides), questions per year for the syllabus, one image per question (same text = same frame bytes, then hard links), and a `text_hash` column in the database.

Rules:
- Before sending a page to Haiku, look for its image-hash group mates already in `qbank.db`; read one, reuse the text for the others after gate 4 (same text) holds on a second look, and send to Sonnet when it does not.
- Nothing from `qbank.db` is written to `backend/storage` or the database until the user says so (renumbering needs the old-to-new map for explanations, purchases, votes, likes, saved questions, attempts and `total_questions`).

## 8. Lessons
Read `rules/LESSONS.md` before every wave; add a line there whenever a new mistake or a faster way is found.
