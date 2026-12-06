# Next.js migration: checklist and baseline

Inventory of the Vite app before the migration (`src/app/App.tsx`, `src/features/admin/admin.routes.tsx`). Tick a row after clicking through it on the Next build. Keep the URLs, the trailing slash behaviour and the Vietnamese text unchanged.

Guard: `none` = public, `guest` = `GuestOnly`, `auth` = `RequireAuth`, `admin` = `RequireAuth role="ADMIN"`.
Layout: `own` = the page draws its own header and footer, `account` / `admin` = `PanelLayout`.

Ticks (2026-12-05, `.superpowers/sdd/2026-12-05-nextjs-migration/e2e-report.md`, `seo-audit.md`, `free-lessons-report.md`): a ticked row loaded on the Next production build against a local backend with no errors (direct, reload, Back/Forward), as guest, member or admin as its guard says. The actions inside a row (payments, AI, uploads, saves, deletes, real providers) were mostly not exercised: see "Owner to verify by hand" at the end. Unticked rows were not proven.

Guard rules:
- `auth`: signed out goes to `/login` (replace) and remembers path plus query; back there after login.
- `admin`: signed out as above; signed in without the role goes to `/account`.
- `guest`: signed in goes to the remembered page, else `/admin` (admin), `/` (on `/register`), `/account` (otherwise).
- While the session is being checked, guarded pages show the page skeleton.

## Routes

### Practice and exam

| Done | Path | Guard | Layout | Click through |
|---|---|---|---|---|
| [x] | `/` | none | own | guest landing (pick exam, latest exams, extension bar, offers, popup); member subject picker; folder upload and drag-drop; extension import opens the exam; guest trial and trial-ended dialog |
| [x] | `/exam/:examId` | none | own | same page instance as `/`; non-UUID id ignored; mode dialog, practice and exam mode; `?mode=`, `?session=`, `?t=`, `?next=`; cancel dialog goes back; timer, submit, result; answers, explanation, image zoom, shortcuts; fullscreen guard, leave warning; reload resumes |
| [x] | `/exam/:examId/preview` | none | own | pages, attachments, download all, lightbox; `?target=`, `?comment=`, `#<n>`; comments and answer poll |
| [x] | `/exam/:examId/trial` | auth | own | locked exam, quote, unlock; unknown exam message |
| [x] | `/attempts/:id/review` | auth | own | reopen a finished attempt with chosen answers, reference dialog |

### Public pages

| Done | Path | Guard | Layout | Click through |
|---|---|---|---|---|
| [x] | `/features` | none | own | feature groups, links |
| [x] | `/kho-de` | none | own | subject browser, overview, exam list; guest sent to register; member opens exam |
| [x] | `/mon/:code` | none | own | subject info, chapters, frequent questions, exam list; unknown code |
| [x] | `/flashcard` | none | own | subject list, search, sorting |
| [ ] | `/flashcard/:code` | auth | own | cards, show answer, arrow keys, locked panel |
| [x] | `/learn` | none | own | landing, subject list |
| [x] | `/learn/:code` | none | own | outline, locked and learned marks, buy pass (guest sent to login) |
| [x] | `/learn/lessons/:id` | auth | own | lesson content, figures, next steps |
| [x] | `/learn/lessons/:id/practice` | auth | own | part practice, answer, submit, help |
| [ ] | `/learn/lessons/:id/chapter-practice` | auth | own | whole chapter practice |
| [x] | `/changelog` | none | own | web / extension tabs, `?tab=` |
| [x] | `/chinh-sach` | none | own | list of the legal documents |
| [x] | `/dieu-khoan` | none | own | document, back link |
| [x] | `/bao-mat` | none | own | document, back link |
| [x] | `/thanh-toan-hoan-tien` | none | own | document, back link |
| [x] | `/pro` | none | own | prices, offers, tickets, upgrade and activate dialogs; `?buy`, `?later`; guest buy goes to login and returns |
| [x] | `/deposit/:code` | none | own | public view of a deposit order, QR, status, login link back to the order |

### Auth and email links

| Done | Path | Guard | Layout | Click through |
|---|---|---|---|---|
| [ ] | `/login` | guest | own | email login, captcha dialog, Google, GitHub, return to previous page |
| [ ] | `/register` | guest | own | register, `?ref=`, signup gift, social login |
| [x] | `/forgot-password` | guest | own | send reset mail |
| [x] | `/auth/github/callback` | none | popup | closes and signs in the opener |
| [x] | `/reset-password` | none | own | works while signed in; missing token message |
| [x] | `/verify-email` | none | own | verify from the mail link |
| [x] | `/unsubscribe` | none | own | `?c`, `?t` |

### Account (all `auth`, `account` layout, with promo bar, notice bell, bottom nav)

| Done | Path | Click through |
|---|---|---|
| [x] | `/account` | resume list, readiness, streak, recent attempts and transactions, first-run checklist |
| [x] | `/account/attempts` | history list, link to reports |
| [x] | `/account/attempts/:id` | per-question result, filters, reveal answer |
| [x] | `/account/deposit` | create order, suggestions, recent orders |
| [x] | `/account/deposit/:code` | QR, status, credit arrives |
| [x] | `/account/exams` | my exams and by-subject tabs, `?tab=subject&subject=`, `?tab=chapters`, filters, unlock |
| [x] | `/account/frequent` | pick subject, frequent questions, chapter stats, lightbox |
| [x] | `/account/materials` (hidden from menu) | upload slide, quota, list |
| [x] | `/account/materials/:id` | chapter summaries, missing result message |
| [x] | `/account/review` | wrong-question book, progress, topics, remove, open exam |
| [x] | `/account/review/practice` | due questions, `?all`, `?subject`, `?topic`; no promo bar, no bottom nav |
| [x] | `/account/saved` | saved questions, filter by subject, large image |
| [x] | `/account/reports` | my answer reports |
| [x] | `/account/contribute` | upload exam photos, my contributions |
| [x] | `/account/grades` | FAP grades, schedule, sync card |
| [x] | `/account/referral` | code, link, claim, stats |
| [x] | `/account/giftcode` | redeem, redeemed codes, expiring credit |
| [x] | `/account/transactions` | transaction table |
| [x] | `/account/nhan-luot` | claim a free turn, `?t` |
| [x] | `/account/coursera` | course lookup, order form, order history |
| [x] | `/account/profile` | info, avatar, email, password, marketing mail, reminders, delete account |
| [x] | `/account/badges` | badges, progress, pin |
| [x] | `/account/notifications` | list, mark read |

### Admin (all `admin`, `admin` layout, with guide, notice bell and review badges)

| Done | Path | Click through |
|---|---|---|
| [x] | `/admin` | stats, shortcuts, recent deposits |
| [x] | `/admin/coursera` | course catalogue, orders |
| [x] | `/admin/users` | search, role and status filters |
| [x] | `/admin/users/:id` | edit, balance, sessions, password reset, impersonate |
| [x] | `/admin/purchases` | explanation purchases and unlocks |
| [x] | `/admin/online` | online members and guests |
| [x] | `/admin/referrals` | summary, settings, list |
| [x] | `/admin/account-settings` | signup gift |
| [x] | `/admin/link-rewards` | settings, figures |
| [x] | `/admin/notifications` (not in menu) | filter, read, delete read |
| [x] | `/admin/system-notices` | send to everyone |
| [x] | `/admin/subjects` | filter, edit subject, clear inferred chapters |
| [x] | `/admin/promotions` | promo and deposit bonus settings |
| [x] | `/admin/marketing` | overview, campaigns, broadcasts, logs, preview |
| [x] | `/admin/season` | toggle Christmas theme |
| [x] | `/admin/wallet` | balance history, filters |
| [x] | `/admin/crawl-jobs` | open price, job history |
| [x] | `/admin/attempts` | attempts, filters |
| [x] | `/admin/badges` | badge stats |
| [x] | `/admin/deposits` | orders, filters |
| [x] | `/admin/bank-transactions` | matched / unmatched |
| [x] | `/admin/gift-codes` | create, toggle, delete, redemptions |
| [x] | `/admin/sepay` | config, sync |
| [x] | `/admin/exams` | search, filters, download zip, AI report |
| [x] | `/admin/exams/:id` | edit questions, answers, title, attachments, paste, delete |
| [x] | `/admin/exam-upload` | single and batch folder upload, job progress |
| [x] | `/admin/exam-gaps` | missing images or answers, upload |
| [x] | `/admin/reports` | review answer reports |
| [x] | `/admin/explanation-feedback` | review feedback |
| [x] | `/admin/contributions` | review contributions |
| [x] | `/admin/exam-comments` | approve, reject, delete, bulk |
| [x] | `/admin/ai` | AI config |
| [x] | `/admin/chatbot` | config, key, reindex, clear cache |
| [x] | `/admin/funnel` | funnel, prompts, period |
| [x] | `/admin/quality` | doubtful questions and exams |

### Redirects, fallback, dev

| Done | From | To |
|---|---|---|
| [x] | `/fetch` (auth) | `/account/exams` |
| [x] | `/exam/:examId/view` | `/exam/:examId/preview`, `?q=N` becomes `?target=N`, other query kept |
| [x] | `/account/catalog` (auth) | `/account/exams?tab=subject`, keeps `subject` |
| [x] | `/account/chapters` (auth) | `/account/exams?tab=chapters` |
| [x] | `/account/pe` (auth) | `/` |
| [x] | `/admin/settings` (admin) | `/admin/sepay` |
| [x] | `/admin/crawler` (admin) | `/admin/crawl-jobs` |
| [x] | `/admin/fuo-sources` (admin) | `/admin/exam-upload` |
| [x] | any other path | 404 page "Trang bạn tìm không tồn tại." |
| [x] | `/dev/m3` (dev server only) | component gallery |

## Global widgets and behaviour

| Done | Item | Check |
|---|---|---|
| [x] | Chat widget | hidden on `/admin*`, `/exam/*`, `/pro`, `/features`, and when the server turns it off; conversation kept per tab |
| [ ] | Bottom nav (phone width) | on `/`, `/kho-de`, `/flashcard`, `/pro`, `/learn`, `/features`, `/changelog`, `/mon`, `/account`; hidden in review practice, lessons and while doing an exam; guest and member tabs; "Thêm" drawer |
| [x] | Notice bell | account and admin bars, site header when signed in; unread count, realtime |
| [ ] | Daily check-in popup | opens once a day for verified users, not on `/exam/*`; reopen from the user menu |
| [ ] | Free-turn notice | daily toast for expiring or expired free turns |
| [ ] | Season layer | Christmas theme from the server flag, cached; decor can be turned off |
| [x] | Theme | saved light/dark applied before first paint |
| [ ] | Google Tag Manager | production domain only; `route_change` on every navigation |
| [ ] | Presence reporter | page reported on navigation with ids stripped |
| [ ] | Guest sync | guest exams and last attempt claimed after login |
| [ ] | Grade bridge | extension sync, `?sync=on\|off` confirmation |
| [x] | Global search | Ctrl/Cmd+K, arrows, Enter |
| [x] | Impersonation banner | shows while impersonating, "Thoát" signs out of it |
| [x] | Page meta | title, description, canonical, robots follow the route |
| [ ] | Scroll to top | on path change only, not on query or `#` changes |
| [ ] | Error boundary | resets on navigation |
| [ ] | Lazy page preloading | no blank gap when switching pages |
| [ ] | Search focus watcher | `watchSearchFocus` in `main.tsx` |
| [ ] | PWA | manifest, install, service worker (production only), offline reopen, upgrade from the old worker |
| [ ] | Static files | `robots.txt`, `sitemap.xml` (with subject pages), `llms.txt`, Google verification file, `extension-version.json`, icons, share image |

Navigation that carries router `state` (must keep working): the auth guard, `PublicDepositView`, `DiscussionPanel`, `ExamDiscussion`, `useCommentList`, `PublicExamList` (through `ExamRow`), `BuyPassDialog`, `PlanPage`. `PracticePage` also reads `history.state.idx` (set by react-router) to decide whether "cancel" can go back.

## Baseline

Measured 2026-12-05 on a local production build (`VITE_API_URL=` empty `npm run build`, then `vite preview`), never against production. No backend or database was running.

Method: Lighthouse 12.8.2 through `npx` (not a project dependency), default mobile preset, installed Chrome headless, 3 runs per page; the median run by performance is shown with all three scores. Title, canonical and robots come from the served HTML and from the DOM after JavaScript (Chrome `--dump-dom`).

| Path | HTTP | Perf (3 runs) | SEO | FCP | LCP | TBT | CLS | JS transferred, KB (requests) |
|---|---|---|---|---|---|---|---|---|
| `/` | 200 | 34 (31, 34, 36) | 100 | 5.4 s | 6.6 s | 3,310 ms | 0 | 335 (79) |
| `/features/` | 200 | 37 (36, 37, 40) | 100 | 4.9 s | 5.9 s | 2,280 ms | 0 | 337 (79) |
| `/kho-de/` | 200 | 55 (36, 55, 57) | 100 | 5.2 s | 6.2 s | 400 ms | 0 | 340 (79) |
| `/learn/` | 200 | 37 (35, 37, 37) | 69 | 5.0 s | 5.6 s | 2,320 ms | 0 | 341 (79) |
| `/pro/` | 200 | 42 (41, 42, 47) | 100 | 4.7 s | 5.5 s | 1,480 ms | 0.001 | 351 (79) |
| `/flashcard/` | 200 | 42 (36, 42, 65) | 100 | 6.4 s | 8.3 s | 710 ms | 0 | 340 (79) |
| `/changelog/` | 200 | 66 (65, 66, 67) | 100 | 4.7 s | 5.5 s | 140 ms | 0 | 339 (79) |
| `/chinh-sach/` | 200 | 64 (54, 64, 68) | 100 | 4.7 s | 5.4 s | 230 ms | 0 | 341 (80) |
| `/dieu-khoan/` | 200 | 67 (61, 67, 67) | 100 | 4.5 s | 5.2 s | 170 ms | 0 | 341 (80) |
| `/bao-mat/` | 200 | 66 (65, 66, 66) | 100 | 4.5 s | 5.2 s | 220 ms | 0 | 341 (80) |
| `/thanh-toan-hoan-tien/` | 200 | 67 (54, 67, 68) | 100 | 4.8 s | 5.5 s | 100 ms | 0 | 341 (80) |
| `/register/` | 200 | 64 (60, 64, 64) | 100 | 4.7 s | 5.5 s | 210 ms | 0 | 335 (79) |
| `/login/` | 200 | 63 (57, 63, 66) | 100 | 5.0 s | 5.6 s | 210 ms | 0 | 335 (79) |
| `/mon/pro192/` | 200 | 66 (66, 66, 67) | 100 | 4.7 s | 5.6 s | 160 ms | 0 | 342 (79) |
| `/mon/khong-co/` | 200 | 66 (59, 66, 67) | 66 | 4.8 s | 5.6 s | 120 ms | 0 | 342 (79) |
| `/khong-co/` | 200 | 63 (46, 63, 67) | 66 | 5.4 s | 7.0 s | 60 ms | 0 | 539 (79) |

| Path | Title | Canonical | Robots after JS | `<h1>` in served HTML / after JS |
|---|---|---|---|---|
| `/` | FEPass: Luyện thi FE FPTU có đáp án và giải thích AI | https://fepass.top/ | index, follow | no / yes |
| `/features/` | Tính năng nổi bật của Luyện thi FE FPTU \| FEPass | https://fepass.top/features/ | index, follow | no / no |
| `/kho-de/` | Kho đề thi FE của mọi môn, có đáp án AI \| FEPass | https://fepass.top/kho-de/ | index, follow | no / yes |
| `/learn/` | Bí Kíp FE: học thuộc một cách thông minh \| FEPass | https://fepass.top/learn/ | noindex, nofollow | no / yes |
| `/pro/` | Gói Pro trọn kỳ, không giới hạn lượt \| FEPass | https://fepass.top/pro/ | index, follow | no / no |
| `/flashcard/` | Flashcard ôn thi FE theo từng môn FPTU \| FEPass | https://fepass.top/flashcard/ | index, follow | no / yes |
| `/changelog/` | Có gì mới: lịch sử cập nhật web và tiện ích \| FEPass | https://fepass.top/changelog/ | index, follow | no / yes |
| `/chinh-sach/` | Chính sách của FEPass \| FEPass | https://fepass.top/chinh-sach/ | index, follow | no / yes |
| `/dieu-khoan/` | Điều khoản sử dụng \| FEPass | https://fepass.top/dieu-khoan/ | index, follow | no / yes |
| `/bao-mat/` | Chính sách bảo mật \| FEPass | https://fepass.top/bao-mat/ | index, follow | no / yes |
| `/thanh-toan-hoan-tien/` | Thanh toán và hoàn tiền \| FEPass | https://fepass.top/thanh-toan-hoan-tien/ | index, follow | no / yes |
| `/register/` | Đăng ký tài khoản, nhận credit miễn phí \| FEPass | https://fepass.top/register/ | index, follow | no / yes |
| `/login/` | Đăng nhập Luyện thi FE FPTU \| FEPass | https://fepass.top/login/ | index, follow | no / yes |
| `/mon/pro192/` | Đề thi FE PRO192: Object-Oriented Programming \| FEPass | https://fepass.top/mon/pro192/ | index, follow | no / yes |
| `/mon/khong-co/` | FEPass: Luyện thi FE FPTU có đáp án và giải thích AI (after JS: Không tìm thấy trang \| FEPass) | https://fepass.top/ (after JS: https://fepass.top/mon/khong-co/) | noindex, nofollow | no / no |
| `/khong-co/` | FEPass: Luyện thi FE FPTU có đáp án và giải thích AI (after JS: Không tìm thấy trang \| FEPass) | https://fepass.top/ (after JS: https://fepass.top/khong-co/) | noindex, nofollow | no / no |

Notes:
- No page has a robots tag in the served HTML; it is added by JavaScript. No served HTML has an `<h1>`.
- `/learn/` loses SEO points only on `is-crawlable` (noindex today). `/mon/khong-co/` and unknown paths answer 200 (soft 404); the served HTML of `/mon/khong-co/` carries the home title and canonical.
- A path without the trailing slash (`/pro`) gets the home page HTML from `vite preview`. The production web server may differ.
- All `/api` calls returned 500 (no backend). Needs the API, so re-measure with data: Perf, LCP, TBT, CLS and `<h1>` on `/`, `/kho-de/`, `/learn/`, `/pro/`, `/flashcard/`, `/mon/pro192/`, `/register/`, `/login/`; the other pages only call shared endpoints (season, chat config). Status, title, canonical and JS size do not depend on it, except extra chunks that data would load.
- JS transferred includes the chunks preloaded when the browser is idle. Google Tag Manager does not load on localhost, so production transfers more.
- Performance scores vary between runs on this machine; compare before and after on the same machine.
- Not measured: `/learn/:code`, and every guarded page.

## After: Next.js

Measured 2026-12-05 at `ae42dc17`: clean `npm run build` (`NEXT_PUBLIC_SITE_URL=https://fepass.top`, `NEXT_PUBLIC_API_URL=http://localhost:8000`), `next start` on port 5198, local backend with the local database and no cron jobs. Same machine, Lighthouse 12.8.2, same preset, 3 runs, median by performance. The two 404 pages also needed `--ignore-status-code`.

Not like for like: the baseline had no backend (every `/api` call returned 500, so pages rendered little data), and the browser now calls the API cross-origin (with preflights). Turnstile and GTM keys were not set in this build.

Each cell is `before -> after`. JS is all script transferred; where a third-party script is included, own-host KB is in brackets.

| Path | HTTP | Perf | Perf runs after | SEO | FCP | LCP | TBT | CLS | JS KB | JS requests |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` | 200 -> 200 | 34 -> 41 | 39, 41, 49 | 100 -> 100 | 5.4 s -> 2.1 s | 6.6 s -> 7.7 s | 3,310 ms -> 3,270 ms | 0 -> 0 | 335 -> 402 | 79 -> 25 |
| `/features/` | 200 -> 200 | 37 -> 49 | 50, 45, 49 | 100 -> 100 | 4.9 s -> 1.5 s | 5.9 s -> 6.0 s | 2,280 ms -> 1,820 ms | 0 -> 0 | 337 -> 274 | 79 -> 18 |
| `/kho-de/` | 200 -> 200 | 55 -> 45 | 43, 45, 45 | 100 -> 100 | 5.2 s -> 1.7 s | 6.2 s -> 6.1 s | 400 ms -> 3,800 ms | 0 -> 0.019 | 340 -> 233 | 79 -> 19 |
| `/learn/` | 200 -> 200 | 37 -> 49 | 48, 49, 63 | 69 -> 100 | 5.0 s -> 1.5 s | 5.6 s -> 5.5 s | 2,320 ms -> 2,040 ms | 0 -> 0 | 341 -> 217 | 79 -> 18 |
| `/pro/` | 200 -> 200 | 42 -> 47 | 51, 45, 47 | 100 -> 100 | 4.7 s -> 2.0 s | 5.5 s -> 5.3 s | 1,480 ms -> 2,380 ms | 0.001 -> 0 | 351 -> 231 | 79 -> 19 |
| `/flashcard/` | 200 -> 200 | 42 -> 46 | 46, 46, 44 | 100 -> 100 | 6.4 s -> 1.5 s | 8.3 s -> 5.8 s | 710 ms -> 4,010 ms | 0 -> 0 | 340 -> 277 | 79 -> 18 |
| `/changelog/` | 200 -> 200 | 66 -> 51 | 50, 70, 51 | 100 -> 100 | 4.7 s -> 1.5 s | 5.5 s -> 5.3 s | 140 ms -> 2,210 ms | 0 -> 0 | 339 -> 213 | 79 -> 18 |
| `/chinh-sach/` | 200 -> 200 | 64 -> 50 | 66, 50, 49 | 100 -> 100 | 4.7 s -> 1.5 s | 5.4 s -> 5.5 s | 230 ms -> 2,820 ms | 0 -> 0 | 341 -> 275 | 80 -> 20 |
| `/dieu-khoan/` | 200 -> 200 | 67 -> 53 | 53, 52, 53 | 100 -> 100 | 4.5 s -> 1.5 s | 5.2 s -> 5.5 s | 170 ms -> 1,630 ms | 0 -> 0 | 341 -> 275 | 80 -> 18 |
| `/bao-mat/` | 200 -> 200 | 66 -> 50 | 49, 50, 62 | 100 -> 100 | 4.5 s -> 1.5 s | 5.2 s -> 5.6 s | 220 ms -> 2,290 ms | 0 -> 0 | 341 -> 275 | 80 -> 18 |
| `/thanh-toan-hoan-tien/` | 200 -> 200 | 67 -> 51 | 51, 52, 50 | 100 -> 100 | 4.8 s -> 1.5 s | 5.5 s -> 5.6 s | 100 ms -> 2,050 ms | 0 -> 0 | 341 -> 275 | 80 -> 18 |
| `/register/` | 200 -> 200 | 64 -> 45 | 51, 45, 43 | 100 -> 100 | 4.7 s -> 1.5 s | 5.5 s -> 7.1 s | 210 ms -> 2,570 ms | 0 -> 0 | 335 -> 382 (277 own) | 79 -> 20 |
| `/login/` | 200 -> 200 | 63 -> 44 | 46, 44, 37 | 100 -> 100 | 5.0 s -> 1.5 s | 5.6 s -> 7.2 s | 210 ms -> 2,950 ms | 0 -> 0 | 335 -> 378 (277 own) | 79 -> 21 |
| `/mon/pro192/` | 200 -> 200 | 66 -> 48 | 45, 68, 48 | 100 -> 100 | 4.7 s -> 1.5 s | 5.6 s -> 5.9 s | 160 ms -> 2,340 ms | 0 -> 0 | 342 -> 284 | 79 -> 21 |
| `/mon/khong-co/` | 200 -> 404 | 66 -> 58 | 57, 58, 59 | 66 -> 54 | 4.8 s -> 3.1 s | 5.6 s -> 5.5 s | 120 ms -> 610 ms | 0 -> 0 | 342 -> 266 | 79 -> 17 |
| `/khong-co/` | 200 -> 404 | 63 -> 59 | 59, 61, 57 | 66 -> 54 | 5.4 s -> 1.5 s | 7.0 s -> 4.2 s | 60 ms -> 1,720 ms | 0 -> 0 | 539 -> 264 | 79 -> 15 |
| `/learn/osg202/` | not measured -> 200 | not measured -> 60 | 69, 48, 60 | not measured -> 100 | not measured -> 1.5 s | not measured -> 5.5 s | not measured -> 730 ms | not measured -> 0 | not measured -> 219 | not measured -> 18 |

| Path | `<h1>` in served HTML, before -> after | `<h1>` after JS | Title | Canonical | Robots in served HTML |
|---|---|---|---|---|---|
| `/` | no -> yes | yes | same | same | index, follow |
| `/features/` | no -> yes | yes | same | same | index, follow |
| `/kho-de/` | no -> yes | yes | same | same | index, follow |
| `/learn/` | no -> yes | yes | same | same | index, follow |
| `/pro/` | no -> yes | yes | same | same | index, follow |
| `/flashcard/` | no -> yes | yes | same | same | index, follow |
| `/changelog/` | no -> yes | yes | same | same | index, follow |
| `/chinh-sach/` | no -> yes | yes | same | same | index, follow |
| `/dieu-khoan/` | no -> yes | yes | same | same | index, follow |
| `/bao-mat/` | no -> yes | yes | same | same | index, follow |
| `/thanh-toan-hoan-tien/` | no -> yes | yes | same | same | index, follow |
| `/register/` | no -> no | yes | same | same | index, follow |
| `/login/` | no -> no | yes | same | same | index, follow |
| `/mon/pro192/` | no -> yes | yes | same | same | index, follow |
| `/mon/khong-co/` | no -> no | no | same | - | noindex |
| `/khong-co/` | no -> no | no | same | - | noindex |
| `/learn/osg202/` | not measured -> yes | yes | not measured | not measured | index, follow |

Regressions:
- Performance score is lower on `/kho-de/`, `/changelog/`, `/chinh-sach/`, `/dieu-khoan/`, `/bao-mat/`, `/thanh-toan-hoan-tien/`, `/register/`, `/login/`, `/mon/pro192/`, `/mon/khong-co/` and `/khong-co/`. Total blocking time is much higher on most of these; Total blocking time is also higher on `/pro/` (1,480 -> 2,380 ms) and `/flashcard/` (710 -> 4,010 ms) although their score rose. FCP improved everywhere measured. Runs vary a lot on this machine (up to about 20 points).
- `/` transfers more JS (335 -> 402 KB). `/register/` and `/login/` transfer more in total (335 -> 382 and 378 KB) because Google sign-in (102 KB) now loads, as the backend returns its config; own-host JS there is 277 KB.
- LCP is clearly higher on `/` (6.6 -> 7.7 s), `/register/` (5.5 -> 7.1 s) and `/login/` (5.6 -> 7.2 s); a few other pages are up by 0.1 to 0.4 s.
- SEO score on the two unknown pages is 66 -> 54: they now answer a real 404, which Lighthouse counts as one more failed audit. Intended.
- `/login/` and `/register/` still have no `<h1>` or page text in the served HTML (as before). `/mon/khong-co/` serves an empty body and shows its message after JS.

Better: `/learn/` is indexable (SEO 69 -> 100); the other measured public pages stay at 100, with title and canonical in the served HTML and an `<h1>` on all except login and register.

JavaScript on public pages: no admin page or chart library chunk was loaded (checked by string search of the loaded chunks). Small admin pieces do ship: the admin role label and impersonation exit (shared chunk, all pages), and the exam comment moderation API calls (`/`). Not refactored.

Checks: `smoke.mjs` passed. Guest click-through in headless Chrome (desktop and phone width): console errors only `401 /events/prompt` on `/kho-de/` (the page reports a prompt for guests, the endpoint needs login; same code on `main`), `422` for an unknown deposit code and `404` for unknown pages. Signed-in pages were not checked.

## Owner to verify

Not checked in this task: they need real accounts, a backend with data, or the production domain.

- [ ] Email, Google and GitHub login; register; expired session; impersonation start and exit.
  Checked locally in Task 4 against a stub API only: guard redirects, return after login, register to `/`, admin to `/admin`, expired-session toast, impersonation exit.
- [ ] Reload `/account` while signed in stays there; signed out `/account/saved` goes to `/login` and back after login (once the account pages exist).
- [ ] Google login and GitHub popup login with the real providers (the GitHub callback URL now gains a trailing slash through a redirect).
- [ ] Start impersonation from `/admin/users/:id`, then exit.
- [ ] Signed in, reload `/`: no flash of the guest header or guest subject list.
- [ ] Every `account` and `admin` row above with a real account and data.
- [ ] Deposit and bank matching, Pro purchase, gift code, referral reward.
- [ ] Mail links: verify email, reset password, unsubscribe.
- [ ] Chrome extension: exam import, FAP grade sync.
- [ ] Google Tag Manager events and Search Console on the production domain.
- [ ] PWA install on a real phone and upgrade from the currently installed version.
- [x] Measurements with the backend running (see After: Next.js; the old build was not re-measured with data). Item was: repeat the measurements with the backend running (see the notes under Baseline).

## Performance follow-up: old and new on the same machine

Measured 2026-12-05. `main` (Vite, `vite preview`) built in a temporary copy and run alternately with the Next build, same backend code and local database, Lighthouse 12.8.2 mobile preset, 5 runs, median. The machine had background load and runs spread widely (TBT of one page ranged 100 to 4,800 ms), so single numbers are rough. These replace the "before -> after" comparison above for TBT and LCP, whose two sides were measured under different conditions.

| Path | TBT old -> Next | LCP old -> Next | FCP old -> Next |
|---|---|---|---|
| `/` | 2,688 -> 4,209 ms | 7.5 -> 7.6 s | 5.9 -> 2.1 s |
| `/kho-de/` | 2,375 -> 4,218 ms | 6.6 -> 6.1 s | 5.3 -> 1.7 s |
| `/changelog/` | 1,214 -> 1,865 ms | 5.6 -> 5.2 s | 4.8 -> 1.5 s |
| `/dieu-khoan/` | 130 -> 1,968 ms | 5.7 -> 5.5 s | 5.1 -> 1.5 s |
| `/mon/pro192/` | 1,786 -> 1,887 ms | 6.1 -> 5.8 s | 6.1 -> 1.5 s |
| `/login/` (with the fix) | 506 -> 937 ms | 6.5 -> 6.6 s (before fix 7.2) | 4.8 -> 3.0 s |
| `/register/` (with the fix) | 265 -> 1,616 ms | 6.7 -> 6.6 s (before fix 7.0) | 4.7 -> 3.0 s |

Why Lighthouse TBT is higher: TBT only counts blocking after first paint. The old app painted nothing until its JavaScript had run, so that work was not counted; the Next pages paint server HTML first, so it is. Blocking over the whole load, measured in Chrome with 4x CPU throttling and no network throttling (5 runs, median):

| Path | Blocking, whole load, old -> Next | LCP, old -> Next |
|---|---|---|
| `/` | 915 -> 1,019 ms | 3.4 -> 2.0 s |
| `/kho-de/` | 519 -> 713 ms | 1.6 -> 0.7 s |
| `/changelog/` | 382 -> 577 ms | 2.2 -> 0.6 s |
| `/dieu-khoan/` | 312 -> 574 ms | 1.7 -> 0.6 s |
| `/mon/pro192/` | 534 -> 613 ms | 1.7 -> 0.6 s |

So Next does run more JavaScript (about 100 to 260 ms more blocking at 4x CPU: React 19, the App Router runtime and hydration). This is not fixed.

Fixed: login, register and forgot-password loaded their form as a second chunk only after hydration. Time until the form exists (Slow-4G-like network, 4x CPU, cold cache, 7 runs, median):

| Path | Old | Next before fix | Next after fix |
|---|---|---|---|
| `/login/` | 4.7 s | 8.9 s | 6.1 s |
| `/register/` | 5.3 s | 8.2 s | 5.7 s |

## Owner to verify by hand

Not covered by the e2e run (no real accounts, keys, network or devices). Tick when done on the production domain after deploy.

- [ ] Google login and GitHub popup login with the real providers; the captcha dialog on login; register with `?ref=` and signup gift.
- [ ] Mail links: verify email, reset password, unsubscribe (with a real token), and the mails themselves.
- [ ] Payments: deposit with real bank matching, SePay sync, Pro purchase, lesson pass purchase, buying an exam, gift code success, referral reward, Coursera order.
- [ ] Everything that calls AI: explanations, chat messages, material upload, exam upload and AI solve.
- [ ] Uploads: avatar, contribution photos, attachments, comment files.
- [ ] Admin actions that write: save, delete, approve, broadcast, gift code create, exam edit and delete.
- [ ] Exam timeout auto-submit, fullscreen violation counting and leave warning.
- [ ] Flashcard card flip and arrow keys on a subject that has cards, and the locked panel.
- [ ] Daily check-in claim, free-turn toast, Christmas toggle, grade bridge `?sync=`.
- [ ] A real phone (bottom nav, drawer, keyboard) and a second browser (Safari, Firefox).
- [ ] PWA: install on a real phone, upgrade from the currently installed old worker, offline reopen (known issue: the worker answers other addresses with the home page).
- [ ] Chrome extension: exam import and FAP grade sync against the new web.
- [ ] Google Tag Manager events and Search Console on the production domain; `llms.txt`, Google verification file and icons served.
- [ ] Linux standalone start: `node server.js` from `release/web` on the VPS (the e2e ran `next start`, which warns it does not match `output: standalone`).
- [ ] After deploy, crawl the sitemap once: no 5xx or 429 on `/mon/` pages (see `deploy/README.md`, section "Thứ tự deploy").
