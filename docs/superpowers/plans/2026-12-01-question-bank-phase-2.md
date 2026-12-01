# Question Bank Phase 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the bank the source of truth: every linked exam question shows the bank picture, answer and topic, changing them once changes every exam, and pictures are served from `bank/`.

**Architecture:** `exam_questions` rows of linked questions are kept as mirrors of their bank question: every write goes through one bank service that updates the bank and the rows in the same transaction, so the existing read code keeps working unchanged (spec "Đọc" and "Giữ đường lui"; reads move to the bank in phase 3). A one-time cutover command copies the kept pictures to `bank/`, points the rows at them and rewrites history letters. Lookup on upload and phase 3 get their own plans.

**Tech Stack:** Express, Prisma 6 + MySQL 8 (hand-written SQL migrations), `node:test` on throwaway databases, React.

**Spec:** `docs/superpowers/specs/2026-12-01-question-bank-design.md`

## Global Constraints

- Local only. No production access, deploy or push of data. The user starts MySQL; never start it yourself.
- Continue on branch `feat/question-bank`. One small commit per "Commit" step; no AI attribution lines.
- Migrations additive; next number `0102`; `utf8mb4_unicode_ci`.
- Layering `routes -> controllers -> services -> repositories -> prisma`; money flows keep one transaction.
- API changes additive. UI text Vietnamese; code and commits English.
- A bank answer is mirrored into exam rows only while its status is `OK`. A `NEEDS_REVIEW` row keeps its own answer (letters rewritten) until an admin confirms.
- A file under `bank/` is never overwritten and never deleted by this phase.
- History is not re-graded: right/wrong and scores of submitted attempts stay.
- Old exam pictures stay on disk (phase 3 deletes them).

## Review Focus

1. A user without any exam that uses a bank picture asks for it by URL (also with encoded or `../` paths): 404 (Task 1).
2. Admin replaces or deletes an exam whose question shares a bank picture: other exams still show it (Task 1).
3. The cutover stops halfway and is run again: finished exams are not remapped twice (Task 6).
4. An exam still being solved by AI, or never solved (`DEFAULT`), shares a question with a manually answered exam: solving it neither blanks nor overwrites the shared answer (Task 3).
5. A user who bought an explanation in one exam is never charged again for that bank question, also under two simultaneous requests (Task 4).

---

### Task 1: Serve bank pictures safely and never delete them

**Files:**
- Create: `backend/prisma/migrations/0102_bank_cutover/migration.sql` (index `exam_questions_image_path_idx`; `bank_merge_log.applied_at` DATETIME(3) NULL)
- Modify: `backend/prisma/schema.prisma`, `backend/src/constants/crawler.ts` (`BANK_STORAGE_DIR = "bank"`), `backend/src/utils/exam-path.ts`, `backend/src/middlewares/examFiles.middlewares.ts`, `backend/src/services/exam.service.ts`, `backend/src/repositories/user-exam.repository.ts`, `backend/src/services/admin.exam-upload.service.ts` (`oldImages`)
- Test: `backend/test/exam-path.test.ts`, `backend/test/question-bank-serving-db.test.ts`

**Interfaces — Produces:**
```ts
examRelPath(p): { rel: string; threadId: string } | { rel: string; bank: true } | "blocked" | null
userExamRepository.hasImage(owner: Owner, imagePath: string): Promise<boolean>   // some exam of the owner has a question with this image_path
examService.assertBankFileAccess(actor: Actor, imagePath: string): Promise<void>  // admin: the file is used by any question; else hasImage; 404 otherwise
```

- [ ] **Step 1: Failing tests.** `examRelPath("/bank/PRF192/1-ab.webp")` is `{rel:"bank/PRF192/1-ab.webp", bank:true}`; `/BANK/..`, `/%62ank/..`, `/exams/1/../../bank/x`, backslashes resolve to the same or `"blocked"`, never `null`. DB test: owner of exam A passes for A's bank path, a stranger and a guest get 404, the admin passes, an unused bank path is 404 for everyone. Upload test: replacing a question whose `image_path` starts with `bank/` leaves that file on disk, an `exams/<thread>/` file is still removed.
- [ ] **Step 2:** Run them, they fail.
- [ ] **Step 3:** Implement. Signed links keep working for bank paths. `oldImages` returns only paths under `exams/<threadId>/`. Check `scripts/convert-page-exams-to-files.ts` deletes nothing under `bank/`.
- [ ] **Step 4:** New tests, `test/exam-upload-db.test.ts` and `npm run typecheck` pass.
- [ ] **Step 5: Commit** `feat: serve and protect question bank pictures`.

### Task 2: One write path for admin and report changes

**Files:**
- Create: `backend/src/services/question-bank-write.service.ts`
- Modify: `backend/src/repositories/question-bank.repository.ts`, `backend/src/repositories/exam.repository.ts`, `backend/src/services/admin.exam.service.ts` (`saveQuestions`, `update`), `backend/src/services/answer-report.service.ts` (`approve`, `create`), `backend/src/repositories/answer-report.repository.ts`
- Test: `backend/test/question-bank-write-db.test.ts`

**Interfaces — Produces:**
```ts
// every function takes the caller's transaction and returns the exam ids whose rows changed (for realtime)
bankWrite.setAnswer(tx, args: { examId: string; number: number; answer: string }): Promise<string[]>
bankWrite.setTopic(tx, args: { examId: string; numbers: number[]; topic: string }): Promise<string[]>
bankWrite.unlink(tx, questionIds: number[]): Promise<void>   // keeps the row's current picture, answer and topic
```

Behaviour of `setAnswer`: unlinked row: update it and delete its explanation. Linked: bank answer, source `MANUAL`, status `OK`; the same answer on every linked row; delete the explanations of all of them; close the other `PENDING` reports on any of those rows (`REJECTED`, note `Đáp án câu này đã được cập nhật`, no reward). Saving the unchanged answer of a `NEEDS_REVIEW` question confirms it. `saveQuestions` calls `setAnswer` for each answer given (changed, or unchanged on a `needsReview` question) and `unlink` when a row becomes a reference page. `update` that changes the subject code unlinks all rows of that exam. `approve` uses `setAnswer`; `create` compares the proposal with the row's answer as today.

- [ ] **Step 1: Failing tests,** one `it` each: admin changes exam 1 and exam 2 shows the new answer; both explanations gone; exam 1 becomes `MANUAL`, exam 2 keeps its source; confirming a `NEEDS_REVIEW` answer sets `OK` and copies it to every row; approving a report rewards once and closes the same bank question's other pending reports without reward; marking a row as reference unlinks only it; changing the subject unlinks the exam's rows; an unlinked question behaves as today; `bank verify` stays clean.
- [ ] **Step 2:** Run them, they fail.
- [ ] **Step 3:** Implement. One `UPDATE ... WHERE bank_question_id = ?` per field, no per-row loop.
- [ ] **Step 4:** New tests, `test/admin-review-db.test.ts`, `test/admin-exam-update.test.ts`, typecheck pass.
- [ ] **Step 5: Commit** `feat: write answers through the question bank`.

### Task 3: AI solving and topic labelling respect the bank

**Files:**
- Modify: `backend/src/repositories/exam.repository.ts` (`markPending`, `updateAnswers`), `backend/src/services/ai/topic-labeler.service.ts`, `backend/scripts/relabel-topics.ts`, `backend/src/services/question-bank-write.service.ts`
- Test: `backend/test/question-bank-write-db.test.ts`

**Interfaces — Produces:** `bankWrite.applyAiAnswers(tx, examId, answers: string[]): Promise<{ proposals: number; examIds: string[] }>` used inside `updateAnswers`.

Behaviour (spec table): `markPending` blanks only rows that are unlinked or whose bank answer is empty. For each solved question: unlinked: as today. Linked and the bank answer is empty, or source `AI` with no other exam using it: take it (bank and rows). Otherwise keep the bank answer and put it back on this row; if the AI answer differs, set status `NEEDS_REVIEW`. Explanations are deleted only for rows whose answer changed. A reference flag from the AI unlinks the row. Topic labelling skips rows whose bank question has a topic (copying it to the row) and writes new topics with `setTopic`.

- [ ] **Step 1: Failing tests** for each sentence above, including `DEFAULT` exam sharing a `MANUAL` bank answer: after `markPending` + `updateAnswers` both rows still show the manual answer and status is `NEEDS_REVIEW` when the AI disagreed.
- [ ] **Step 2:** Run them, they fail. **Step 3:** Implement. **Step 4:** Tests and typecheck pass.
- [ ] **Step 5: Commit** `feat: keep shared answers when AI solves an exam`.

### Task 4: Explanations and purchases follow the question

**Files:**
- Modify: `backend/src/repositories/explanation.repository.ts`, `backend/src/services/explanation.service.ts`, `backend/src/services/explain-chat.service.ts`, `backend/src/services/explanation-feedback.service.ts`
- Test: `backend/test/question-bank-explanation-db.test.ts`

**Interfaces — Produces (same names, wider meaning):** `explanationRepository.find` returns the row's own explanation, else one saved for a row of the same bank question with the same answer. `hasPurchased(userId, examId, number)` and `purchasedNumbers(userId, examId)` count purchases and exam unlocks of any row of the same bank question. `bundleQuote` therefore prices only questions not owned.

- [ ] **Step 1: Failing tests:** an explanation generated in exam 1 is returned in exam 2 without calling AI; after buying in exam 1, exam 2 lists the number as purchased and `explain` charges 0; unlocking exam 1 makes its shared questions free in exam 2 and lowers exam 2's bundle price; two simultaneous `explain` calls on exam 1 and exam 2 of one bank question charge at most once (the service takes the user row lock before checking ownership); a question with different answers is not shared.
- [ ] **Step 2:** Run them, they fail. **Step 3:** Implement; no new table. **Step 4:** Tests, existing explanation tests, typecheck pass.
- [ ] **Step 5: Commit** `feat: share explanations and purchases per bank question`.

### Task 5: Admin sees and confirms shared answers

**Files:**
- Modify: `frontend/src/features/admin/content/ExamEditPage.tsx`, `frontend/src/features/admin/content/exam-edit/QuestionCard.tsx`

Behaviour: saving a change to a question with `examCount > 1` asks `Đáp án câu {n} sẽ áp dụng cho {examCount} đề` (the page's confirm dialog pattern, one dialog listing all such questions). A card with `needsReview` has a button `Duyệt đáp án` that sends the shown answer with the normal save endpoint.

- [ ] **Step 1:** Implement using existing dialog and button components.
- [ ] **Step 2:** `npx tsc --noEmit -p . && npm run build` pass.
- [ ] **Step 3: Commit** `feat: warn and confirm shared answers in exam editor`.

### Task 6: Cutover command

**Files:**
- Create: `backend/src/utils/bank-history.ts` (pure remap), `backend/src/services/question-bank-cutover.service.ts`
- Modify: `backend/scripts/question-bank.ts` (`cutover [--dry-run] [--report=<f>]`, `cutover-verify --report=<f>`)
- Test: `backend/test/question-bank-history.test.ts`, `backend/test/question-bank-cutover-db.test.ts`

**Interfaces — Produces:**
```ts
remapLetters(chosen: string[], map: LetterMap): string[]          // unknown letters stay
remapAttemptDetails(details, maps: Map<number, LetterMap>)         // chosen and correct; outcome untouched
remapAnswersJson(answers: Record<string,string[]>, maps)           // practice sessions
bankImagePath(subject: string, id: number, md5: string): string    // bank/<SUBJECT>/<id>-<md5 first 8>.webp
```

Per bank question: copy its picture to `bankImagePath` (flag `wx`; existing identical file is fine) and store the new path. Then one transaction per exam over its linked rows with `applied_at IS NULL`: for rows whose letter map is not the identity, rewrite `exam_attempts.details`, `practice_sessions.answers`, `exam_question_votes.answers`, bodies of `auto_vote` comments (`"A, C"` form) and `PENDING` `answer_reports`; delete that row's explanation (also when only the row's answer changes); set the row's `image_path`, answer (bank answer when status `OK` and not empty, else its own answer rewritten) and topic (bank topic when set); set `applied_at`. Refuses to start when `bank verify` has problems. The report records, per attempt, correct/wrong counts and the chosen option texts before the change; `cutover-verify` recomputes them from the new letters and the bank options and lists differences.

- [ ] **Step 1: Failing tests:** pure remaps (identity, swap, multi-letter, comment body); DB: two exams with reversed options, attempts, a session, a vote and an auto comment: after cutover both show the bank path and answer, exam 2's history letters are swapped, outcomes unchanged, `cutover-verify` clean; second run changes nothing; a run interrupted after exam 1 finishes exam 2 only; `--dry-run` writes no row and no file; a `NEEDS_REVIEW` question keeps each row's own answer.
- [ ] **Step 2:** Run them, they fail. **Step 3:** Implement. **Step 4:** Tests and typecheck pass.
- [ ] **Step 5: Commit** `feat: cut exams over to the question bank`.

### Task 7: Note on comments of reordered questions

**Files:**
- Modify: `backend/src/repositories/question-bank.repository.ts`, `backend/src/services/exam.service.ts` (`getDetail`), `frontend/src/features/practice/types.ts`, the comment panel in `frontend/src/features/exam-comments/`
- Test: `backend/test/question-bank-cutover-db.test.ts`

**Interfaces — Produces:** optional question field `optionsReordered?: true` on the exam detail: the row has an applied merge log whose letter map is not the identity.

- [ ] **Step 1:** Failing test: after cutover the reordered exam's question has the field, the other exam's does not. **Step 2:** Run, fails.
- [ ] **Step 3:** Implement; the comment panel shows `Thứ tự đáp án của câu này đã thay đổi, bình luận cũ có thể ghi theo thứ tự trước` above the comments of such a question.
- [ ] **Step 4:** Tests, typecheck, frontend build pass. **Step 5: Commit** `feat: note reordered options above old comments`.

### Task 8: Exam sync carries the bank

**Files:**
- Modify: `backend/scripts/sync-exams.ts`, `backend/scripts/lib/exam-bundle.ts`
- Test: `backend/test/exam-bundle.test.ts`, `backend/test/question-bank-sync-db.test.ts`

Behaviour: the bundle holds the bank questions used by the exported exams (without ids) and, per linked question, its bank key `(subjectCode, matchKey)` and merge log fields. Import copies the `bank/` files (never overwriting), finds each bank question by that key or creates it, then links the new rows and writes their logs; an existing target bank question is not changed. Old bundles import as today.

- [ ] **Step 1:** Failing tests: export from one throwaway database and import into another that already holds an unrelated bank question with the same id: rows link to the right bank question, a second import adds nothing, `bank verify` is clean. **Step 2:** Run, fails. **Step 3:** Implement. **Step 4:** Pass. **Step 5: Commit** `feat: carry the question bank in exam sync`.

### Task 9: Run on the local data

**Files:** none in git.

- [ ] **Step 1:** Ask the user to stop the dev server. Dump the local database to the tool folder (`work/bank/before-cutover.sql.gz`, ends with `Dump completed`). `npx prisma migrate deploy && npx prisma generate`.
- [ ] **Step 2:** Re-run export, grouping, `apply`, `verify` (expected 0 problems).
- [ ] **Step 3:** `bank -- cutover --dry-run`; report counts (rows repointed, rows with changed letters, attempts touched).
- [ ] **Step 4:** `cutover`, then `cutover-verify` (expected no differences), `verify`, and cutover again (expected no change). Every linked row's picture file exists.
- [ ] **Step 5:** Full backend suite and frontend build. Ask the user to start the server and check in the browser: an exam with reordered questions, the admin badge and confirm button, a shared question's picture as a non-admin.
- [ ] **Step 6:** Report counts, what was not checked, and how to roll back (restore the dump; old pictures are still in place).
