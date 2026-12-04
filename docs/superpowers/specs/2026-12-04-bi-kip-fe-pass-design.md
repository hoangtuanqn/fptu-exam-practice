# Bí Kíp FE: per-subject pass

## Intent
Sell the lesson feature per subject. Rename "Hiểu Là Giải" to "Bí Kíp FE". This replaces the access rule of `2026-12-03-lesson-learning-design.md`.

## Owner decisions
- Name: Bí Kíp FE. Many subjects, with its own landing page.
- 69,000 credit per subject, valid 180 days, bought again after it expires.
- Chapter 1 is a preview. Other chapters stay listed with a lock.
- Pro does not open Bí Kíp FE.

## Approaches
1. **Pay from the wallet, one pass row per user and subject (chosen).** Reuses the Pro purchase pattern (locked, transactional charge). No new payment code.
2. Direct bank payment per subject: a second payment flow to build and reconcile.
3. Pro includes it: rejected by the owner, per-subject sales would mostly stop.

## Builder calls (owner may change)
- Buying while the pass is active adds 180 days to the current end date.
- A subject can be bought only when it has a published lesson. Others show "Sắp có".
- Login is still required to read the free chapter. Admins open everything.
- The buy dialog states the price, the balance after, and the end date. Not enough credit leads to deposit.
- No refunds, discounts, gift codes, expiry reminders or referral commission in this version.

## Parts
- Data: `SubjectPass` (userId, subjectCode, expiresAt; unique per user and subject), removed with the account. New wallet type `LESSON_CHARGE`.
- Backend: price and duration constants; read pass state with the subject outline; purchase endpoint that takes the expected price; `canOpenLesson` becomes chapter 1, admin, or active pass.
- Wallet type must also appear in the admin history filter, the user notice and the status badge.
- Frontend: `/learn` is the landing page (pitch, price, subject list); `/learn/:code` shows locks, the buy button and the days left; a menu link; the Pro page says Bí Kíp FE is sold separately.

## Landing copy (draft)
> **Bí Kíp FE: học thuộc một cách thông minh**
> Đề hỏi gì, bạn học đúng cái đó. Không lan man, không nhồi kiến thức thừa.
> Hiểu từng phần, luyện ngay câu của phần đó. Vừa thuộc bài, vừa hiểu thật.
> 69k một môn, dùng 180 ngày. Chương 1 học thử miễn phí.

No promise of passing or of predicting exam questions.

## Checks
Tests for the access rule and the renewal date; purchase with too little credit changes nothing; two purchases at once charge twice and add 360 days.

## Open before selling (not code)
Most lesson figures come from a copyrighted textbook. Lessons are drafts and some answers are not settled.
