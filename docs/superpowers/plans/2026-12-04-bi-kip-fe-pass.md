# Bí Kíp FE pass: implementation plan

**Spec:** `docs/superpowers/specs/2026-12-04-bi-kip-fe-pass-design.md`. Branch `feat/bi-kip-fe` (on top of `feat/lessons`). Executed in this session.

1. Migration `0108_subject_passes`: table `subject_passes` (user_id, subject_code, expires_at; primary key user + subject; cascade on user), enum value `LESSON_CHARGE`.
2. Access rule: `canOpenLesson(lesson, user, hasPass)`; `passExpiry(current, now)` adds 180 days to the later of the two. Tests in `backend/test/lesson.test.ts`.
3. API (additive): `GET /lessons/subjects`, `pass` in the subject outline, `POST /lessons/subjects/:code/purchase { expectedPrice }`. New wallet type in notice, admin filter, status badge.
4. Web: `/learn` landing page, lock and buy dialog on the outline, menu and footer links, rename, Pro page note.
5. Verify: tests, type-check, build; purchase against the local database with a throwaway user.
