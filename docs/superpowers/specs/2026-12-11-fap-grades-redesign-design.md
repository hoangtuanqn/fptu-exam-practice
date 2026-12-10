# Điểm FAP: dự đoán trung thực và tự tính điểm

Approved by the owner on 2026-12-11. Two independent PRs, in this order. The reward for good students was dropped by the owner on 2026-12-11.

## Why

- The "Dự kiến" score on the Điểm FAP page looks like "you will pass" even with no evidence: a missing FE is filled with the average of the other columns, missing columns with the current average, and with nothing graded the pass mark (5) is used.
- FEPass mock-exam results (mode `EXAM`, last 5 per subject) do feed the FE prediction, but only inside a collapsed section. The headline "Cần ≥ X" ignores them, so the two numbers can disagree.
- Students want a calculator where they type their own scores (nothing saved on the server).

## Goals / non-goals

- Goals: one formula behind every number on the page; FEPass evidence visible on the course card; a stateless calculator.
- Non-goals: any reward for good grades; saving manual scores in the database; changing the GPA or tier rules (`gpa.ts`); an admin approval screen (can come later).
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

## Left to the builder

Exact copy of the UI text (Vietnamese) and the changelog entry.
