# Practice per lesson part: plan

Spec: ../specs/2026-12-03-lesson-learning-design.md, "Sửa đổi lần 2". Execution: native.

1. Backend: uuid lesson ids (edit unpushed migration 0107, add `lesson_questions.graded`), routes `/lessons/:id`, `/:id/practice`, `/:id/questions/:number/{answer,image}`; drop check and chapter-practice routes. Test `examsAsking`.
2. Frontend: `/learn` routes, reading-only lesson page, batched practice page with saved progress.
3. Content: put the 3 doubtful questions back into parts with an empty answer, reload locally.

Review focus: locked lesson on every route; number out of range; ungraded question never reveals letters; batch end with ungraded questions; saved progress after the lesson gained or lost questions.
