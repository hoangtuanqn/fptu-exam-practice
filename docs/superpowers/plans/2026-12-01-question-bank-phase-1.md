# Question Bank Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a per-subject question bank next to the existing tables and link every eligible exam question to it, without changing what students see.

**Architecture:** A Python grouping tool in the sibling folder `../tool-normalize-practice-fepass` (it owns the question texts and pictures) turns an exported question list into `groups.json`. Backend code in this repo owns the rules that touch data: option letter maps, answer resolution, idempotent writes. The admin exam page shows how many exams use each question. Phases 2 and 3 of the spec get their own plans; `bank_explanations` and the admin action that confirms a `NEEDS_REVIEW` answer arrive with Phase 2.

**Tech Stack:** Express, Prisma 6 + MySQL 8 (hand-written SQL migrations), zod, `node:test`, React; Python 3.13 (Pillow) for the grouping tool.

**Spec:** `docs/superpowers/specs/2026-12-01-question-bank-design.md`

## Global Constraints

- Local only. No production access, deploy or push of data.
- Branch `feat/question-bank`, created from `docs/question-bank-design` (the spec is not merged yet). One small commit per step marked "Commit"; no AI attribution lines.
- Migrations are additive only; next number is `0100`. `utf8mb4` / `utf8mb4_unicode_ci`. Comments in `schema.prisma` in plain ASCII.
- Dependency direction `routes -> controllers -> services -> repositories -> prisma`; Prisma only in repositories.
- Phase 1 changes no `exam_questions` answer, image, topic or history row. The only existing column written is the new `bank_question_id`.
- A question is eligible when `is_reference = false` and its exam has a subject code (compared upper-cased).
- Same question = same subject, stem, choose count and the same set of option texts (order ignored). A difference in a number, a negation word or a symbol always means two questions. When unsure, keep them apart.
- Answers are compared by option content. Sources `DEFAULT`, `PENDING`, `FAILED` and empty answers do not count.
- API changes are additive. UI text is Vietnamese; code and commits are English.
- Data files (`questions.json`, `groups.json`, `ai-answers.json`, reports) are never committed.
- Python runs as `python -I <script>` from a file, never through stdin.

## Review Focus

1. An exam question deleted or its picture replaced between export and apply: the group is skipped and reported, nothing is mislinked (Task 4).
2. The command is stopped halfway and run again: finished groups stay as they are, the rest are written, a third run changes nothing (Task 4).
3. Code questions that differ only in letter case or one operator are never grouped (Task 6).
4. A question whose options could not be read (blank, `[?]`, two identical options) stands alone (Task 6).
5. The same bank question twice in one exam counts as one exam in "Có trong N đề" (Task 5).

## File contract (Tasks 3, 4, 6 share it)

```ts
// questions.json: written by `question-bank export`, read by the grouping tool
interface ExportRow { questionId: number; threadId: string; subject: string; number: number; imagePath: string; examCreatedAt: string }

// groups.json: written by the grouping tool, read by `question-bank apply`
interface GroupsFile { version: 1; groups: Group[] }
interface Group { key: string; subject: string; canonical: number; stem: string; options: string[]; choose: number; members: Member[] }
// order[i] = index (in Group.options) of this copy's option i; [] when the question has no readable options (then the group has one member or identical pictures)
interface Member { questionId: number; imagePath: string; order: number[]; reason: "single" | "bytes" | "text" | "ai" }

// ai-answers.json: written by the AI solving run, read by `question-bank apply`; answer is in the canonical letters, e.g. "A C"
type AiAnswers = Record<string /* Group.key */, { answer: string; reason: string; source: string }>;
```

---

### Task 1: Migration and schema

**Files:**
- Create: `backend/prisma/migrations/0100_question_bank/migration.sql`
- Modify: `backend/prisma/schema.prisma` (model `ExamQuestion`, new models after it)

**Interfaces — Produces:** Prisma models `BankQuestion`, `BankMergeLog`; field `ExamQuestion.bankQuestionId: number | null`.

Tables (snake_case columns):
- `bank_questions`: `id` INT AI PK; `subject_code` VARCHAR(20); `match_key` CHAR(40); `image_path` VARCHAR(255); `answer` VARCHAR(20) default `''`; `answer_source` VARCHAR(10); `status` VARCHAR(12) default `'OK'` (`OK` | `NEEDS_REVIEW`); `topic` VARCHAR(255) NULL; `image_hash` VARBINARY(192) NULL; `stem` TEXT; `options` JSON; `choose_count` TINYINT; `created_at`, `updated_at` DATETIME(3). UNIQUE (`subject_code`, `match_key`).
- `exam_questions.bank_question_id` INT NULL, index, FK to `bank_questions.id` `ON DELETE RESTRICT`.
- `bank_merge_log`: `id` INT AI PK; `bank_question_id` INT (FK, `ON DELETE CASCADE`, indexed); `exam_question_id` INT UNIQUE (no FK: the log outlives a deleted exam); `old_image_path` VARCHAR(255); `old_answer` VARCHAR(20); `letter_map` VARCHAR(120) (JSON object, old letter to new letter); `reason` VARCHAR(10); `created_at` DATETIME(3).

- [ ] **Step 1:** Create branch `feat/question-bank` from `docs/question-bank-design`.
- [ ] **Step 2:** Write the SQL and the matching Prisma models.
- [ ] **Step 3:** Run `cd backend && npm run prisma:generate && npm run typecheck` (stop the dev server first if generate fails with EPERM, ask the user). Expected: no errors.
- [ ] **Step 4:** Run `TEST_DB=1 node --import tsx --test test/db.test.ts` (it applies every migration to a throwaway database). Expected: pass.
- [ ] **Step 5:** Commit `feat: add question bank tables`.

### Task 2: Pure rules

**Files:**
- Create: `backend/src/utils/question-bank.ts`
- Test: `backend/test/question-bank.test.ts`

**Interfaces — Produces:**
```ts
export type LetterMap = Record<string, string>;
export function letterMapOf(order: readonly number[]): LetterMap;            // [2,0,1] -> {A:"C",B:"A",C:"B"}; throws unless a permutation of 0..n-1
export function mapAnswer(answer: string, map: LetterMap): string;           // sorted, space separated; empty map = unchanged; throws on a letter missing from a non-empty map
export interface AnswerCopy { answer: string; source: string }              // answer already in canonical letters
export function resolveBankAnswer(copies: readonly AnswerCopy[]): { answer: string; source: "MANUAL" | "AI" | "DEFAULT"; conflict: boolean };
```

Rules for `resolveBankAnswer`: no counted copy: `{"", DEFAULT, false}`. All counted answers equal: that answer, `MANUAL` if any copy is manual else `AI`. Exactly one distinct manual answer: it, `MANUAL`. No manual copy and the most frequent answer strictly beats the second: it, `AI`. Otherwise `{"", DEFAULT, true}`.

- [ ] **Step 1:** Write failing tests:
  - `letterMapOf([2,0,1])` deep equals `{A:"C",B:"A",C:"B"}`; `letterMapOf([0,0])` and `letterMapOf([1,2])` throw.
  - `mapAnswer("B A", {A:"C",B:"A",C:"B"}) === "A C"`; `mapAnswer("B", {}) === "B"`; `mapAnswer("D", {A:"A"})` throws.
  - `resolveBankAnswer`: `[{A,DEFAULT}]` gives `DEFAULT`, `""`; `["A C" AI, "C A" AI]` gives `"A C"`, no conflict; `[B MANUAL, A AI, A AI]` gives `B MANUAL`; `[A AI, A AI, B AI]` gives `A AI`; `[A AI, B AI]` conflicts; `[A MANUAL, B MANUAL, A AI]` conflicts; `[A AI, "" AI, B DEFAULT]` gives `A`.
- [ ] **Step 2:** `node --import tsx --test test/question-bank.test.ts` fails (module missing).
- [ ] **Step 3:** Implement the three functions.
- [ ] **Step 4:** Test passes.
- [ ] **Step 5:** Commit `feat: add question bank answer rules`.

### Task 3: Export command

**Files:**
- Create: `backend/src/repositories/question-bank.repository.ts`, `backend/src/services/question-bank.service.ts`, `backend/scripts/question-bank.ts`
- Modify: `backend/package.json` (script `"bank": "tsx scripts/question-bank.ts"`), `backend/test/tsconfig.json` (include the script)
- Test: `backend/test/question-bank-db.test.ts`

**Interfaces — Produces:** `questionBankService.exportRows(): Promise<ExportRow[]>` (eligible rows only, ordered by `questionId`, subject upper-cased); command `npm run bank -- export --out=<file>` (prints the row count).

- [ ] **Step 1:** Failing DB test (pattern of `test/exam-upload-db.test.ts`): seed one exam `subjectCode: "tst101"` with a normal and a reference question, one exam without a subject. `exportRows()` returns exactly the one normal row with `subject: "TST101"`.
- [ ] **Step 2:** `TEST_DB=1 node --import tsx --test test/question-bank-db.test.ts` fails.
- [ ] **Step 3:** Implement repository query, service method and the `export` mode (arguments through `scripts/lib/cli-args.ts`).
- [ ] **Step 4:** Test and `npm run typecheck` pass.
- [ ] **Step 5:** Commit `feat: add question bank export`.

### Task 4: Apply and verify commands

**Files:**
- Create: `backend/src/rules/requests/question-bank.request.ts` (zod schemas `groupsFileSchema`, `aiAnswersSchema` for the file contract)
- Modify: the repository, service and script of Task 3
- Test: `backend/test/question-bank-db.test.ts`

**Interfaces — Consumes:** Task 2 functions, file contract. **Produces:**
```ts
interface ApplyReport {
  created: number; linked: number; unchanged: number;
  skipped: { key: string; why: "missing-question" | "image-changed" | "wrong-subject" | "regroup" | "bad-order" }[];
  needsReview: { key: string; subject: string; imagePath: string; options: string[]; choose: number; candidates: { answer: string; source: string; exams: number }[] }[];
}
questionBankService.apply(file: GroupsFile, ai: AiAnswers, opts: { dryRun: boolean }): Promise<ApplyReport>;
questionBankService.verify(): Promise<{ eligible: number; linked: number; unlinked: number[]; problems: string[] }>;
```
Commands: `npm run bank -- apply --groups=<f> [--answers=<f>] [--dry-run] [--report=<f>]`, `npm run bank -- verify`.

Behaviour: one transaction per group. The bank row of a group is the one any member already links to, else the row with the same (`subject`, `match_key`), else new; members linked to two different rows: skip `regroup`. Image path, topic (canonical's, else the most common non-null) and image hash come from the canonical member. Each member's answer goes through `letterMapOf(order)` before `resolveBankAnswer`; the source of a copy is its exam's `answerSource`. A conflict with an AI answer: that answer, source `AI`, status `NEEDS_REVIEW`; without one: empty answer, `NEEDS_REVIEW`, listed in `needsReview`. A newly linked member writes one `bank_merge_log` row. When copies conflict and the run brings no AI answer for them, a bank row that already holds an AI-solved `NEEDS_REVIEW` answer keeps it; copies that no longer conflict give status `OK`. `verify` problems: a linked row whose subject differs from its bank row; a bank row with no link; a link without a log row.

- [ ] **Step 1:** Failing DB tests, one `it` each:
  - two exams with the same question in reversed option order (answers `A` and `B`, `order` `[0,1]` and `[1,0]`): one bank row, answer `A`, both linked, log of the second has `letter_map` `{"A":"B","B":"A"}`, and both `exam_questions.answer` unchanged;
  - conflicting AI answers: `needsReview` lists the key; applying again with `ai` sets that answer, source `AI`, status `NEEDS_REVIEW`; a third run without `ai` keeps it;
  - `dryRun: true` writes nothing;
  - second identical run: `created 0, linked 0`;
  - apply a file with only the first group, then the whole file: the first group is `unchanged`, the rest are written, a third run changes nothing;
  - a member whose image path no longer matches is skipped `image-changed`, a deleted question `missing-question`, other groups still written;
  - two groups already linked separately then sent as one: skipped `regroup`;
  - `verify()` after a full apply: `unlinked []`, `problems []`.
- [ ] **Step 2:** Run them, they fail.
- [ ] **Step 3:** Implement schemas, repository writes (taking a `tx`), service, script modes.
- [ ] **Step 4:** Tests and `npm run typecheck` pass.
- [ ] **Step 5:** Commit `feat: apply and verify question bank groups`.

### Task 5: Admin shows how many exams use a question

**Files:**
- Modify: `backend/src/repositories/exam.repository.ts` (`findAdminDetail` selects `bankQuestion { id, status }`), `backend/src/repositories/question-bank.repository.ts`, `backend/src/services/admin.exam.service.ts` (`detail`), `frontend/src/features/admin/api/admin.api.ts` (`ExamQuestionAdmin`), `frontend/src/features/admin/content/exam-edit/QuestionCard.tsx`
- Test: `backend/test/question-bank-db.test.ts`

**Interfaces — Produces:** `questionBankRepository.examCounts(ids: number[]): Promise<Map<number, number>>` (distinct exams, one query); admin question fields `examCount: number | null`, `needsReview: boolean` (`null` / `false` when not linked); the raw `bankQuestion` object is not returned.

UI: in the card header, badge `Có trong {examCount} đề` (tone `info`) when `examCount` is a number; badge `Đáp án kho cần duyệt` (tone `warning`) when `needsReview`. Both fields optional in the TypeScript type (old backend).

- [ ] **Step 1:** Failing test: one bank question linked twice inside exam 1 and once in exam 2: `adminExamService.detail(exam1)` returns `examCount === 2` on both rows, an unlinked row returns `null`, and no row has a `bankQuestion` key.
- [ ] **Step 2:** Run it, it fails.
- [ ] **Step 3:** Implement backend, then the two frontend edits.
- [ ] **Step 4:** Backend test and `npm run typecheck`; `cd frontend && npx tsc --noEmit -p . && npm run build`. Expected: pass.
- [ ] **Step 5:** Commit `feat: return exam count for admin questions`, then `feat: show exam count on admin question card`.

### Task 6: Grouping tool (sibling folder, not a git repository: no commits)

**Files:**
- Create: `../tool-normalize-practice-fepass/tools/bank_group.py` (rules + CLI), `.../tools/bank_group_test.py` (assert-based)

**Interfaces — Consumes:** `questions.json`, `ocr/<thread>.json` (`questions[picture name]`: `stem`, `options`, `choose`, `text`/`ocr_text`, `source`), `work/reads/<thread>.json` flags, storage pictures. **Produces:** `groups.json`, `pairs.json`, sample sheets.

```python
def norm(s: str) -> str            # NFKC; curly quotes -> straight; en/em/minus dash -> "-"; drop whitespace; keep case, punctuation, symbols
def critical(a: str, b: str) -> bool  # True when numbers, negation words (NOT EXCEPT not never no incorrect false không) or symbols differ
def option_order(mine: list[str], canonical: list[str]) -> list[int] | None  # one-to-one by norm(); None when impossible or either list repeats a text
def build_groups(rows: list[dict], verdicts: dict[str, bool]) -> tuple[list[dict], list[dict]]  # (groups per file contract, candidate pairs)
```
CLI: `group --questions=<f> --out=<f> [--verdicts=<f>]`, `check --groups=<f>`, `sample --groups=<f> --count=100`.

Rules: merge by identical picture bytes in a subject; else by equal subject, `norm(stem)`, choose count and option set. A figure, table or formula question merges by text only when the picture bytes are equal, otherwise it becomes a candidate pair. Near pairs (similarity >= 0.95, same option count, not `critical`) become candidate pairs and merge only when `verdicts["<idA>-<idB>"]` is true; their order is found by closest option text, each at least 0.9 similar, one-to-one. Blank options, `[?]` or repeated option texts: never merged except by identical bytes. Canonical member: redrawn text frame over cropped picture, then more pixels, then newest `examCreatedAt`, then highest id. `key` = SHA-1 of subject, normalized stem, sorted normalized options, choose count and, for figure questions and questions that may not merge by text, the picture's MD5; without text, of subject and picture MD5. Output is deterministic.

- [ ] **Step 1:** Write tests: reordered options group with the right `order`; `"x == 1"` vs `"x = 1"`, `"String"` vs `"string"`, `"5000"` vs `"9000"`, `"is"` vs `"is NOT"` never group and are not candidates when `critical`; same text, different figure bytes: two groups and one candidate; `[?]` option and duplicate options stay single; different subjects stay apart; a true verdict merges a near pair, false or absent does not; running twice gives equal output.
- [ ] **Step 2:** `python -I tools/bank_group_test.py` fails.
- [ ] **Step 3:** Implement. `check` asserts for every group: each `order` is a permutation, and every member's digits equal the canonical's.
- [ ] **Step 4:** Test prints `ok`.

### Task 7: Run on the local data

**Files:** none in git. Data files go to `../tool-normalize-practice-fepass/work/bank/`.

**Consumes:** every command above. The local database must be running (ask the user to start it; never start it yourself).

- [ ] **Step 1:** Dump the local database to `work/bank/before.sql.gz`; confirm it ends with `Dump completed`. Then `npx prisma migrate deploy && npx prisma generate` in `backend`.
- [ ] **Step 2:** `bank -- export`, then `bank_group.py group` and `check`. Record counts: groups, groups in 2+ exams, candidate pairs.
- [ ] **Step 3:** Ask the user before starting the AI pair check (agents look at both pictures of each pair and answer same / different / unsure; only "same" counts). Re-run `group --verdicts`, `check`.
- [ ] **Step 4:** `bank -- apply --dry-run --report`. Solve every `needsReview` entry with agents: course slides of the subject (the exam tool's `curriculum/` folder), else the safest-answer rule (drop surely false options, pick the textbook claim, never leave blank). Output `ai-answers.json`.
- [ ] **Step 5:** `bank -- apply --answers`, then `verify` (expected `unlinked []`, `problems []`), then apply again (expected `created 0, linked 0`).
- [ ] **Step 6:** `bank_group.py sample --count=100` plus every AI-merged figure group; show the sheets to the user. Any wrong merge: add the failing case to Task 6's tests, fix, restore `before.sql.gz`, redo from Step 2.
- [ ] **Step 7:** Report to the user: counts, the `NEEDS_REVIEW` list, skipped groups, what was not checked.
