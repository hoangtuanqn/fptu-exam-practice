---
name: bank-resolve
description: Re-solve the answers of bank questions subject by subject with cheap subagents and the course documents. Use when the owner asks to "giải lại đề", re-check answers against the curriculum, or review which answers are doubtful.
---

# Re-solve bank answers

Source of the lessons: `tool-paper-fepass` (`RULES.md` section 4, `rules/CURRICULUM.md`, `rules/MISTAKES.md`). Local database only unless the owner asks for production in that message.

## Owner decisions (2026-12-02)

- Existing answers, MANUAL ones included, may be wrong: decide from the course documents in `tool-paper-fepass/curriculum/<SUBJECT>/`, not from the current answer. The current answer is never sent to the solver.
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
3. No hit: retry with synonyms, then say "not found". Not found = not confident unless pure logic or math settles it.

## Flow

1. Branch from `main`, commands live in `backend/scripts/question-bank.ts`.
2. `npm run bank -- solve-export --subject=<CODE> --out=<file>`; split into batches of about 17 questions (work files go under `tools/normalize/work/resolve/<CODE>/`, git-ignored).
3. One Haiku agent per batch (project memory: Haiku or Sonnet only). Each agent opens the question picture, searches the documents and writes `{id: {answer, confident, docs, reason}}`. `docs` is true only when the course documents support the answer.
4. Merge, then `npm run bank -- solve-apply --file=<merged> --dry-run --report=<report>`, read the counts, then run it without `--dry-run`. Treat `confident` with `docs: false` as not confident.
4b. Read the `changed` list of the dry run before writing. A change over a MANUAL answer is written only when its reason quotes the slide; if the reason says "reasoned", "inferred" or "not verbatim", set that question to `confident: false` so it goes to the report (MMK101 Q13666 was held back this way).
5. The report lists id, current answer, proposed answer, reason for every doubtful question: list only the doubtful ones, plain list, never a table. Give it to the owner.
6. Writes go through `question-bank-write.service` (`bankWrite.setBankAnswer`), which also fixes linked exam rows and drops their stale explanations.

## Measured on CAA201 (50 questions, all MANUAL)

Haiku was confident on 43; 41 matched the manual answer, 2 differed and both said "not in the documents" (general knowledge). So require `docs: true` for a confident answer. Cost was about 7.7k tokens per question.
