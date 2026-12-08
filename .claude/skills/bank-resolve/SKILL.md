---
name: bank-resolve
description: Re-solve the answers of bank questions subject by subject with cheap subagents and the course documents. Use when the owner asks to "giải lại đề", re-check answers against the curriculum, or review which answers are doubtful.
---

# Re-solve bank answers

Source of the lessons: `tool-paper-fepass` (`RULES.md` section 4, `rules/CURRICULUM.md`, `rules/MISTAKES.md`). Local database only unless the owner asks for production in that message.

## Owner decisions (2026-12-02)

- Existing answers, admin-set ones included, may be wrong: decide from the course documents in `tool-paper-fepass/curriculum/<SUBJECT>/`, not from the current answer. The current answer is never sent to the solver.
- A solved answer the solver is sure of (the documents or plain reasoning back it) is written to the local DB. Every other answer goes to a report file for the owner, who re-solves those with a stronger model. Never write a doubtful answer.
- Always commit to the SAFEST option, never leave a question open: the textbook or slide claim.

## Solving style (FPTU exams)

- Most questions are recognition or reading questions (definitions, which concept fits). Pick the slide answer, do not hunt for tricks.
- Real traps only in math (recompute: sign, off-by-one, units) and code (syntax error, wrong output: read character by character; a syntax error makes "compile error" the answer).
- Flawed question: judge each statement, drop every option that holds a statement judged false, take the one left. Roman-numeral questions: find the surely false statements first.
- "None of the others": compare ALL options for the missing condition first. If no option has it and the options differ in something else, that other thing is what is tested.
- Never trust one source. A tick, a key or another AI's answer is a lead, not proof. Answer text must be quoted from the question, not from memory.
- Never change the question wording. Report flaws instead.

## Looking things up (token saving)

1. Read only `curriculum/<SUBJECT>/INDEX.md`, then grep `INDEX_DETAIL.md` with English keywords (slides are English), then `Grep -n -i` in the candidate file and `Read` 40-80 lines around the hit. Never read a whole file.
2. Do not use a subagent just to look something up; the solver agents are the unit of work.
3. A subject may also have a book folder `curriculum/<SUBJECT>-book/` (PRO192-book = Core Java Vol I): search the slides first, then the book; the slide wins for the exam answer. No hit: retry with synonyms, then say "not found". Not found = not confident unless pure logic or math settles it.

## Flow

1. Branch from `main`, commands live in `backend/scripts/question-bank.ts`.
2. `npm run bank -- solve-export --subject=<CODE> --out=<file>`; split into batches of about 17 questions (work files go under `tools/normalize/work/resolve/<CODE>/`, git-ignored).
3. One Haiku agent per batch (project memory: Haiku or Sonnet only). Each agent opens the question picture, searches the documents and writes `{id: {answer, confident, docs, reason}}`. `docs` is true only when the course documents support the answer.
4. Merge, then `npm run bank -- solve-apply --file=<merged> --dry-run --report=<report>`, read the counts, then run it without `--dry-run`. Treat `confident` with `docs: false` as not confident.
4b. Read the `changed` list of the dry run before writing. A change over a stored answer is written only when its reason quotes the slide; if the reason says "reasoned", "inferred" or "not verbatim", set that question to `confident: false` so it goes to the report (MMK101 Q13666 was held back this way).
5. The report lists id, current answer, proposed answer, reason for every doubtful question: list only the doubtful ones, plain list, never a table. Give it to the owner.
6. Writes go through `question-bank-write.service` (`bankWrite.setBankAnswer`), which also fixes linked exam rows and drops their stale explanations.

## Measured on CAA201 (50 questions, all set by hand)

Haiku was confident on 43; 41 matched the manual answer, 2 differed and both said "not in the documents" (general knowledge). So require `docs: true` for a confident answer. Cost was about 7.7k tokens per question.

## Mistakes already made (do not repeat)

- Never leave a question open ("no option is better", "ambiguous"). Every exam question has exactly one answer set: reason it out and COMMIT to one answer, then say how sure you are. BUT a stored answer is changed only when it is clearly wrong (a false statement, a wrong calculation, a duplicate or garbled option). When the evidence is a toss-up, the stored answer stays: it is still an answer, and it often comes from the real exam or the course. Weak reasons such as "sounds more standard" or "options mean the same thing" are not enough (2026-12-02: MMP201, RMD301, SDI101M, VNC104 were changed on such reasons and had to be reverted). (ECO121 Q14: all of A, B, C were judged false, the "all of the above" option was the intended answer, but I kept the old answer and reported it as doubtful; the owner had to point it out.)
- Do not keep a manual answer just because it exists. Compare it with your own reasoning; when two options mean the same thing or one option is clearly incomplete or garbled, pick the clean one.
- A flawed question (duplicate options, truncated wording) is fixed, not skipped: redraw the picture with `tools/normalize/tools/build_frames.py`, write a NEW picture file (never overwrite a bank picture), update `bank_questions` and the linked `exam_questions` rows, keep the answer through `bankWrite`. The owner allows editing such questions.
- In replies to the owner name the exam title and the question number, never the internal id (see memory `feedback-no-ids-in-replies`).

## Run of 2026-12-02 (what was done, decisions, more mistakes)

Scope done: the 27 subjects that have a `tool-paper-fepass/curriculum/<SUBJECT>` folder (8,301 questions) on the LOCAL database only. Not done: 109 subjects without course documents (about 11,900 questions), the production VPS, `job:similarity` for the 3 redrawn pictures, pushing branch `feat/bank-answer-overwrite`.

Pipeline that worked (scripts and agent instructions are in `templates/`, copy them to `tools/normalize/work/resolve/`, which is git-ignored):
1. `solve-export` per subject, `prep.py` splits batches of 20, one Haiku agent per batch (`INSTRUCTIONS.md`), `merge.py <SUBJ>`, `solve-apply --dry-run`, read the `changed` list, vet it yourself, apply.
2. Doubtful ones (`review` in the report): `prep_rev.py` + Sonnet agents (`INSTRUCTIONS_OPUS.md`: decide with general knowledge, always commit), `merge_rev.py`, overlay on the Haiku results.
3. Last 54 contested ones: Sonnet "judge" pass (`INSTRUCTIONS_JUDGE.md`: sees the stored answer and the model answer, picks, gives `sure` in percent). Apply only when sure >= 60 AND you agree.
4. Owner (2026-12-02): use Sonnet or Haiku, not Opus, to save tokens; local DB only; VPS "later".

More mistakes made (do not repeat):
- Haiku is weak on math, counting and picture questions: it changed correct stored answers (BST comparison count 6 instead of 7, degree sequence of W7, "Architectural" for a hardware-transparent attribute, "instance" for "blueprint"). Never accept a Haiku change over a stored answer without recomputing it yourself. A confident Haiku answer with `docs: true` agreed with the stored one in about 99% of cases; the 1% were its own errors.
- Bank answers do not record who set them (AI or admin; the column was dropped), so nothing to fix after `solve-apply`.
- `solve-apply` refuses an answer whose letter count differs from `choose_count` ("wrong-count"). Many multi-answer questions had `choose_count = 1` while the picture says "Choose 2/3" or "select all that apply": set `bank_questions.choose_count` to the number of letters, then apply. 18 such questions were fixed.
- Check counts before reporting them. I said "8 left", it was 9; I said "44 doubtful", it was 12 (31 of them already matched the stored answer after the judge pass). Recount from the data, do not carry numbers from memory.
- A 5-hour usage limit killed agents with HTTP 429 mid-wave. Nothing was lost: check which `out*.json` files exist, relaunch only the missing batches.
- Questions with empty `stem`/`options` in the bank (text never read) still have a picture: the agents must open the picture. Duplicate options exist in the pictures themselves (SDI101M ionic and metallic bond), see the flawed-question rule above.
- Windows console: `python -I` ignores PYTHONIOENCODING, printing curly quotes or ligatures raises `UnicodeEncodeError` (cp1258). Use `python -I -X utf8`. The `mysql` client prints a harmless cp1258 warning, pass `--default-character-set=utf8mb4` when writing Vietnamese or curly characters.
- A pasted "quote from the textbook" (from another AI or a website) can be invented. Find the sentence in the converted book before using it as evidence (the MMP201 "effects of violence ... images" sentence is not in the book).

## Run of 2026-12-02: pre-written explanations (Haiku)

The 27 solved subjects got a ready explanation for every bank question (7,389 of 7,411), stored in `question_explanations` for every exam row that uses the question, so users do not wait for the AI (paywall unchanged). Files are in `templates/`: `prep_explain.py` (batches of 25 with the stored answer), `INSTRUCTIONS_EXPLAIN.md` (agent rules), `merge_explain.py` (check, then `--load`). Work dir: `tools/normalize/work/explain/` (git-ignored).

- Format = the live prompt `backend/prompts/explain/base.md` (+ the subject module for PFP191, MAD101), made longer (150 to 300 words) at the owner's request: opening paragraph, recap of the picture or code, numbered steps, then `- **A.** Đúng/Sai: reason` for every option.
- The stored answer is final: the explanation never argues with it, no `Lưu ý`. Doubts go to the owner list, never into the text. Wrong or unsupportable answers are held (no explanation) instead of explaining something false.
- Subject decides the language: PRO192 = Java 8, PRF193 = C/C++, PFP191 and CSD203 = Python. The checker rejects text that names another language.
- Haiku (not Fable/Opus), 20 agents at once is the cap, 3 batches per agent; a 5-hour limit kills agents with HTTP 429: relaunch only batches without an `eout` file. Agents sometimes write one batch into another file or leave bad JSON: the checker reports those.
- Checker false positives found: money `$12`, the word "hệ thống", "cần lưu ý", and code (`<iostream>`, `\n`) are fine; only text outside code is checked for LaTeX or HTML.
- "All of the above" answers: only the answer letter is `Đúng`, the other true options are `Sai` as "only part of the answer"; some agents marked them all `Đúng`, those are redone.

## Exams outside the bank (first run 2026-12-08)

For exams that still have no answers and are not linked to the bank. Local database only.

1. Copy `templates/exams/*` to `tools/normalize/work/resolve-exams/` and replace `<WORKSPACE>` with the real folder.
2. In `backend/`: `npm run solve:exams -- export <dir> <CODE...>`, then one Haiku agent per 2-4 batches (`INSTRUCTIONS.md`).
3. `python -I -X utf8 sample.py <CODE>`, Sonnet agents (`INSTRUCTIONS_OPUS.md`), `cmp.py <CODE>`. More than 1 sample in 40 differing: `rest.py <CODE>` and review everything.
4. `solve:exams -- apply <dir> <CODE>` (`--dry-run` first), then `report.py`. Apply each subject once: a second run empties its `doubts.txt`.

5. Production, only when the owner asks: `scripts/sync-answers.ts export` for the thread ids still unanswered there, copy the script and the file to the server, `import --dry-run`, back up, `import`, remove both. A skipped "questions differ" exam: look at the pictures on both sides before mapping them.

Lessons: Haiku was wrong in 3 of 40 on MAD101 (full Sonnet review needed), at most 1 of 40 on the other six subjects. Sonnet can be wrong too (hash collision question in CSD203): read the picture when a sample answer differs. Many math pictures lack the graph, matrix or formula the question needs; those are tagged `BROKEN` and go to the owner.

Misplaced answers (2026-12-08): Haiku writes answers under the neighbouring id (swaps and shifted runs), confident and with a slide quoted, so the 40-item sample misses them. Before `apply`: `align.py` lists reasons that fit another picture of the batch; have Sonnet answer those blind, plus every other item of a batch with a confirmed shift, one picture at a time with a few quoted words in each reason, and judge each disagreement from the picture. This found about 50 wrong answers, many already on production.

After `apply`, correct answers or pictures with `npm run fix:questions -- <manifest> <undo> [--dry-run]` (keyed by picture md5, so the same manifest serves another database). Converter frame numbers can differ from the original screen numbers: find the original by its text, not only by number.
