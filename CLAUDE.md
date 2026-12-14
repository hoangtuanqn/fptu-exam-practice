# FEPass (practice-fe-fptu)

Web app for FPT University students to practise FE exams: exam bank, AI answers/explanations, scoring, spaced-repetition review, topic reports, Pro plan, credit wallet.

- `backend/`: Express + Prisma (MySQL), PM2 on a VPS. Layers: `routes -> controllers -> services -> repositories -> prisma`, validators in `rules/requests`, shared pieces in `middlewares/`, `utils/`, `constants/`.
- `frontend/`: Next.js (App Router) + React + Tailwind, Material 3 classes (`md-*`). Routes in `src/app` (`page.tsx`), one folder per feature in `src/features/<name>` (pages + `<name>.api.ts`), shared code in `src/shared` (`ui`, `hooks`, `api`, `utils`, `layout`). Alias `@/` = `src/`.
- `tools/`: internal Chrome extensions (FLM syllabus) + `tools/HUONG-DAN.md`.
- `deploy/`: VPS scripts. `chrome-extension/`: the public extension.

## Rules that always apply

1. Every task = a new branch from an up-to-date `main`, then the smallest possible commits. Follow the `git-workflow` skill. Commit messages and branch names are in English.
2. Never add `Co-Authored-By` or "Generated with Claude" lines to commits or PR bodies.
3. Do not merge a PR, deploy, or touch production (SSH, prod DB) unless the user asks for it in that message.
4. User-facing text (UI, emails, changelog) is Vietnamese. Code, commits, PRs, branch names are English.
5. Never put secrets, IPs, credentials, internal limits or infra details in committed files, changelog or UI text.
6. Before saying a change is done, run the checks in the `verify-changes` skill and report honestly what was and was not verified (the project has no automated tests yet).
7. Reuse before writing: check `frontend/src/shared` and `backend/src/utils|middlewares` first (see `fepass-conventions`).
8. Frontend and backend ship separately: keep API changes additive (see `architecture-rules`).
9. Question bank: only FE multiple-choice exams with 20 or more questions go into it. English reading/writing/listening subjects (ENG, ENH, ENM, ENT, ENW), PE, quizzes and smaller exams never do. The one source of this rule is `backend/src/constants/question-bank.ts`; change it only when the owner asks, then run `npm run bank -- release` and `verify`.
10. New exams: an upload keeps its own folder and joins the bank only when the owner asks ("gộp đề mới vào kho") — then follow the `bank-merge` skill step by step, no shortcuts.
11. Question bank code: answers and topics of linked questions are written only through `question-bank-write.service`; bank pictures are never overwritten or deleted, old exam pictures only with the owner's approval; explanation purchases and unlocks count per exam.
12. An explanation depends on its answer: when you change the answer of a question on request, regenerate its AI explanation in the same task (saving only deletes the old one), read it to check it matches the new answer, and do it in every database you changed.
13. Importing exam folders: FE, RE and TE only, never quizzes (or PE), titles in the standard format of existing exams, full exams (50+) only renumbered, short ones filled from the bank of the same subject (then renumber) — follow the `exam-import` skill.
14. When the owner asks to push exams to the VPS, run the whole flow without waiting to be told each step, unless they say a step is not needed: import locally (`exam-import`), solve the missing answers (`bank-resolve`), merge into the question bank (`bank-merge`), push exams, answers, pictures and bank links to production, then check both sides. That request counts as the ask of rules 3 and 10, for the exams being pushed only.
15. This project never reads text out of question pictures (no OCR, no model transcription): it only imports. That job belongs to the sibling folder `../tool-normalize-practice-fepass`; its scripts and outputs live there, never here. When a step here needs question text (bank merge, search hints), use what that folder holds, and if it is missing, produce it there first with that folder's rules.

## Skills in `.claude/skills`

| Skill | Use when |
|---|---|
| `git-workflow` | any change: branch, commit, PR |
| `verify-changes` | before reporting done: type-check, build, how to test backend/frontend |
| `prisma-migration` | schema or migration changes |
| `fepass-conventions` | writing backend/frontend code, folders, shared components, UI copy |
| `bank-merge` | the owner asks to merge new exams into the question bank ("gộp đề mới vào kho"), or asks how new exams join it |
| `exam-import` | importing normalized exam folders ("import đề mới"), or counting exams not imported yet |
| `sql-performance` | writing or reviewing a repository query, list endpoint or batch job; anything slow (indexes, EXPLAIN, N+1, pagination) |
| `architecture-rules` | new module/endpoint/feature folder, changes across layers, API shape changes, AI/external calls, money flows |
| `marketing-psychology` | designing upsell, pricing, deposit or onboarding prompts. Project rules win over it: only real scarcity, no fake counters, always dismissible, never on exam screens while the timer runs |
| `question-fix` | a question has text errors or a broken picture ("sửa đề lỗi chữ"), before touching bank pictures or their text |
| `bank-resolve` | the owner asks to re-solve bank answers subject by subject with the curriculum ("giải lại đề"), or to list doubtful answers |
| `lesson-writing` | writing or revising "Bí Kíp FE" lessons ("soạn bài", "viết bài giảng"), adding a subject, or checking lessons are understandable |
| `changelog-entry` | a user-visible feature ships |
| `deploy-checklist` | the user asks to deploy or import data on the VPS |

## Index

CodeGraph is indexed in `.codegraph/` (local, git-ignored). Prefer `codegraph_explore` over grep for "how does X work" questions; run `codegraph sync` after big changes.

## Harness: feature delivery

**Goal:** build tasks that span backend and frontend with separate implementer and reviewer agents.

**Invoke:** when a request touches both `backend/` and `frontend/` (or is large enough to review separately), use the `fepass-feature` skill. Agents live in `.claude/agents` (`backend-engineer`, `frontend-engineer`, `qa-reviewer`). Small single-file fixes and questions are answered directly.

**Change history:**
| Date | Change | Target | Reason |
| --- | --- | --- | --- |
| 2026-11-11 | Initial harness (Harness v2) | all | - |
