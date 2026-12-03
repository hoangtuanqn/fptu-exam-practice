# Hiểu Là Giải (lesson learning) Plan

Spec: docs/superpowers/specs/2026-12-03-lesson-learning-design.md. Execution: native.

Constraints: additive API; Vietnamese UI copy; login required; chapter 1 free, other chapters Pro or admin;
unpublished lessons visible to admin only; answers never sent before the learner checks; lesson files are
git-ignored (public repo).

1. Backend: `utils/lesson.ts` (parse file, access rule, answer match) with `test/lesson.test.ts`;
   migration 0107 `lessons`, `lesson_questions`; repository/service/routes under `/lessons`;
   `scripts/lessons.ts export|load`.
2. Frontend: `features/lesson` list and lesson pages, routes, entry on the subject page and nav.
3. Content: chapter 1 of OSG202 written by one Sonnet agent, solved blind by a second, loaded unpublished locally.

Review focus: locked lesson checked on the server for read AND check; unpublished hidden from non-admins;
load refuses answer mismatch; question moved between lessons on reload; multi-answer questions.
