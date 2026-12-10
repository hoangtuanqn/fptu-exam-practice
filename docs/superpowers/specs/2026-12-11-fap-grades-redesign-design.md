# Điểm FAP: dự đoán trung thực, tự tính điểm, thưởng sinh viên giỏi

Approved by the owner on 2026-12-11. Three independent PRs, in this order.

## Why

- The "Dự kiến" score on the Điểm FAP page looks like "you will pass" even with no evidence: a missing FE is filled with the average of the other columns, missing columns with the current average, and with nothing graded the pass mark (5) is used.
- FEPass mock-exam results (mode `EXAM`, last 5 per subject) do feed the FE prediction, but only inside a collapsed section. The headline "Cần ≥ X" ignores them, so the two numbers can disagree.
- Students want a calculator where they type their own scores (nothing saved on the server), and a reward for good semesters.

## Goals / non-goals

- Goals: one formula behind every number on the page; FEPass evidence visible on the course card; a stateless calculator; a once-per-term credit reward.
- Non-goals: saving manual scores in the database; rewarding manual scores; changing the GPA or tier rules (`gpa.ts`); an admin approval screen (can come later).
- Anti-goal: a prediction that says "pass" without data.

## PR1 – honest prediction (backend `grade-advice.ts` + `GradesPage.tsx`)

1. `neededFinal` and the "Dự kiến" value use the same inputs (including mock stats).
2. Course card shows the FEPass line on the surface: "Thi thử FEPass: n bài, TB x" next to "Cần ≥ X".
3. No mock exam and FE not taken: no predicted number and no "Dự kiến qua" badge; only "Cần ≥ X" plus a link to do mock exams. The course counts as unpredicted in the term GPA.
4. No FAP column graded but at least 2 mock exams: predict from the mocks, labelled "ước tính thô".

## PR2 – calculator (new stateless endpoint + new tab on the page)

- Real FAP column names come first: collect distinct `group/name` from synced `UserGrade.components` (read-only), or read them from FAP in the owner's logged-in Chrome. Syllabus `assessments` drive the form; FAP names are the fallback.
- `POST /grades/calc` runs `adviseGrade` and `buildGpaReport` on the request body and returns the result. It writes nothing. Additive API, rate limited.
- Frontend keeps the typed rows in `localStorage` only (my call; drop if the owner wants nothing stored).

## PR3 – reward (decided: automatic after checks)

- Eligible term: from synced FAP data, `buildGpaReport` term `tier` is not null (term finished, no failed course, at least 12 credits).
- Amount: Giỏi 5000 credit, Xuất sắc 10000 credit, constants in `backend/src/constants`.
- User presses "Nhận thưởng"; one reward per user per term (unique `userId + termName`); credit through `walletService.applyChange` with new transaction type `GRADE_REWARD`, same transaction as the reward row.
- Manual (calculator) data never reaches this code path.
- Sync payload checks before it can count: subject exists, weights match the syllabus, `average` equals the weighted columns within 0.1, plausible FAP course id and term name.
- Admin switch to turn the reward off. UI text must not reveal limits or checks.
- Known residual risk: a forged sync payload that passes the checks earns credit. Accepted by the owner.

## Left to the builder

Exact copy of the UI text (Vietnamese), changelog entry, migration for the reward table and enum value, labels for the new transaction type in the wallet history.
