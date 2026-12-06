# Next.js Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move `frontend/` from Vite + react-router to Next.js App Router with server-rendered public pages, with no feature, URL or login change.

**Architecture:** Same `frontend/` folder and `src/features` layout. A small `@/shared/router` module over `next/navigation` replaces react-router, so feature files only change an import. Public pages are server prerendered and receive initial data from the server; private pages load with `ssr: false`, so their code stays as it is.

**Tech Stack:** Next.js 16.5.x (App Router), React 19, TypeScript, Tailwind 4 (`@tailwindcss/postcss`), React Compiler, `node:test` via `tsx`.

**Spec:** `docs/superpowers/specs/2026-12-05-nextjs-migration-design.md`

## Global Constraints

- `next` >= 16.5.0; `npm audit --omit=dev` shows no high or critical issue (check in Task 1 and Task 10).
- No change to how login works (tokens, refresh cookie, OAuth, guard rules). Same `localStorage`/`sessionStorage` keys.
- Same URLs, trailing slash kept (`trailingSlash: true`). Same Vietnamese text and look.
- No `react-router-dom` or `vite` left at the end. No `src/pages/` folder (Next would treat it as a router).
- Backend changes are additive. No secrets, IPs or limits in committed files.
- Integration branch `feat/nextjs` from up-to-date `main`; task branches merge into it; small commits `<type>: <subject>`, no AI attribution lines. No merge to `main`, no deploy without the owner asking.
- Dev server stays on port 5173, API proxied at `/api`.
- Each task ends with `npx tsc --noEmit` and `npm run build` passing, unless the task says otherwise.

## Review Focus

1. `useSearchParams` in a prerendered page without a `Suspense` boundary in the right place empties the HTML. Public pages must contain their text with JavaScript off (Task 7 smoke test).
2. A signed-in user reloading a private page must not be sent to `/login` (Task 4).
3. Doing an exam, then URL moving between `/` and `/exam/:id`, or browser Back: answers and timer survive (Task 5).
4. API down or slow while rendering: no cached empty page or false 404 (Task 7).
5. A browser with the old service worker and cache gets the new site without a blank screen (Task 9).

---

### Task 0: Inventory and baseline

**Files:** Create `docs/superpowers/plans/nextjs-checklist.md`

- [ ] List every route from `src/app/App.tsx` and `src/features/admin/admin.routes.tsx`: path, guard (none/guest/auth/admin), layout, features to click through. Include the redirects and global widgets (chat, bottom nav, notice bell, check-in popup, season, GTM, presence, guest sync, grade bridge, search, impersonation banner, PWA).
- [ ] With the current build, record per public page: HTTP status, title, canonical, robots, Lighthouse mobile SEO/Performance, JS transferred.
- [ ] Commit: `docs: add migration checklist and baseline`

### Task 1: Next scaffold

**Files:** Create `frontend/next.config.ts`, `postcss.config.mjs`, `src/app/layout.tsx`, `src/app/manifest.ts`; modify `package.json`, `tsconfig.json`, `brand.config.ts`, `src/shared/brand/brand.ts`, `src/vite-env.d.ts` (delete), `.env.example`

**Produces:** `brand` (same export); env names `NEXT_PUBLIC_<same suffix as VITE_>`; server-only `API_INTERNAL_URL`.

- [ ] Install `next@^16.5.0 react@^19 react-dom@^19 @tailwindcss/postcss`; React 19 types. Run `npm audit --omit=dev`.
- [ ] `next.config.ts`: `output: "standalone"`, `trailingSlash: true`, `reactCompiler: true`, `images: { unoptimized: true }`; dev rewrite `/api/:path*` to `http://localhost:8000`. Scripts: `dev` = `next dev -p 5173`; `build` = `node scripts/check-seo.mjs && next build && node scripts/pack-extension.mjs`.
- [ ] Rename env reads. `NEXT_PUBLIC_*` must be written out one by one (Next does not inline a whole env object). `import.meta.env.DEV/PROD` becomes `process.env.NODE_ENV`.
- [ ] Check that `trailingSlash` does not redirect `/api/...` calls through the dev rewrite (POST and socket.io included); if it does, use `skipTrailingSlashRedirect` and redirect page URLs yourself.
- [ ] Root layout: `lang="vi"`, the theme script from `index.html`, every `<head>` tag from `index.html` as `metadata`/`viewport`, Inter via `next/font/google` (`display: "optional"`, weights 400-700, italic, subsets `latin`, `vietnamese`), import `index.css`.
- [ ] `manifest.ts` returns the object now built in `vite.config.ts`; keep the URL `/manifest.webmanifest`.
- [ ] Verify: `npm run dev` serves a placeholder page with brand title and styles. Type errors from not yet migrated files are expected until Task 6; record the count.
- [ ] Commit: `build: add next.js scaffold`

### Task 2: Router module

**Files:** Create `src/shared/router/index.tsx`, `src/shared/router/navState.ts`, `src/shared/router/navState.test.ts`; modify every file importing `react-router-dom` (import path only)

**Produces** (same call shapes as react-router, so callers do not change):
`Link({to: string, replace?, state?, ...a})`, `NavLink({to, end?, className?: string | ((s:{isActive:boolean})=>string), children})`, `Navigate({to, replace?, state?})`, `useNavigate(): (to: string | number, opts?: {replace?: boolean; state?: unknown}) => void`, `useLocation(): {pathname; search; hash; state; key}`, `useParams<T>()`, `useSearchParams(): [URLSearchParams, (next, opts?: {replace?: boolean}) => void]`, `matchPath` only if a caller needs it.
`navState.ts`: `putState(path: string, state: unknown): void`, `readState(path: string): unknown` (sessionStorage, silent when blocked).

- [ ] Test first:

```ts
test("state is returned for the same path", () => { putState("/login", { from: "/pro" }); assert.deepEqual(readState("/login"), { from: "/pro" }); });
test("state is not returned for another path", () => assert.equal(readState("/register"), null));
test("navigating without state clears it", () => { putState("/login", undefined); assert.equal(readState("/login"), null); });
```

- [ ] Run `npx tsx --test src/shared/router/navState.test.ts`: fails; implement; passes.
- [ ] Implement the module. `pathname` has no trailing slash (except `/`), as today. Query-only changes use `window.history.replaceState/pushState`; no scroll jump. `navigate(-1)` = `history.back()`. `key` is `"default"` only on the first entry of the tab: check how `PracticePage` decides `canGoBack` and match it.
- [ ] Replace imports. `Outlet`, `Routes`, `Route`, `BrowserRouter` are removed in Tasks 3-6.
- [ ] Commit: `refactor: replace react-router with a next navigation module`

### Task 3: App shell and providers

**Files:** Create `src/app/providers.tsx`, `src/app/AppShell.tsx` (client), `src/app/not-found.tsx`; modify `ThemeContext.tsx`, `SeasonContext.tsx`, `ExtensionBar.tsx`, `PanelLayout.tsx`, `src/shared/seo/` ; create `src/shared/seo/metadata.ts`

**Produces:** `pageMetadata(pathname: string): Metadata` built from `seoFor`/`fullTitle` (title, description, canonical with trailing slash, OG, Twitter, robots). `PanelLayout` takes `children` instead of `<Outlet/>`.

- [ ] Providers in the same order as `main.tsx`; AppShell holds the global widgets from `App.tsx`, `SearchProvider`, `ErrorBoundary resetKey={pathname}`, `watchSearchFocus()`. Widgets that read the browser during render load with `ssr: false`.
- [ ] Theme, season, extension state: first render uses the server value, stored value is read in a layout effect.
- [ ] `PageMeta` is deleted; every page exports `metadata`. `routePages` preloading is dropped (Next prefetches links).
- [ ] Commit: `feat: add next app shell and metadata`

### Task 4: Auth startup and guards (the only login change)

**Files:** Modify `src/features/auth/AuthContext.tsx`, `guards.tsx`; create `src/app/(guest)/layout.tsx`, `src/app/(auth)/layout.tsx`, pages for login, register, forgot/reset password, verify email, unsubscribe, GitHub callback

**Produces:** `RequireAuth({role?, children})`, `GuestOnly({children})`.

- [ ] `loading` starts `true`; on mount, no token sets it `false`, a token calls `authApi.me()` as today. Grep `loading` consumers of `useAuth` and make sure no public text is hidden while it is `true`.
- [ ] No flash for signed-in users: inline script in the root layout sets `data-authed` on `<html>` when a token exists; blocks marked `data-guest-only` are `visibility:hidden` while `data-authed` is set and the user is not yet loaded.
- [ ] Guards keep their rules and redirects; layouts wrap children with them. Auth pages load with `ssr: false` and export metadata.
- [ ] Manual check, all must pass: reload `/account` signed in stays; signed out `/account/saved` goes to `/login` and returns after login; register goes to `/`; admin goes to `/admin`; expired token shows the toast; impersonation start and exit; Google and GitHub login.
- [ ] Commit: `feat: move auth pages and guards to next`

### Task 5: Practice screen

**Files:** Create `src/app/(practice)/layout.tsx`, `(practice)/page.tsx`, `(practice)/exam/[examId]/page.tsx`; modify `PracticePage.tsx` only if needed

- [ ] The layout renders one client `PracticePage` reading `useParams().examId` (with `isUuid`), as `PracticeRoute` does; both pages return `null`. This keeps one instance across the two URLs.
- [ ] `/` must prerender the guest landing (so no `ssr: false` here, and `useSearchParams` gets its `Suspense` around the smallest part).
- [ ] Manual check: Review Focus 3, plus `?mode=exam`, `?start=exam`, `?next=`, fullscreen guard, leave warning, folder upload, guest trial, reload resumes the session.
- [ ] Commit: `feat: move practice screen to next`

### Task 6: Private pages

**Files:** Create pages under `src/app/` for every route left in the Task 0 checklist (exam preview/trial, attempt review, flashcard subject, lesson pages, deposit, `/account/**`, `/admin/**`, dev `/dev/m3`); delete `App.tsx`, `main.tsx`, `index.html`, `vite.config.ts`; move `admin.routes.tsx` navigation data to `admin.nav.ts`; rewrite `scripts/check-seo.mjs` to read `src/app/**/page.tsx`

- [ ] Each page is `metadata` plus the existing component loaded with `ssr: false` and `PageSkeleton` as fallback. Account and admin layouts use `PanelLayout` inside the guard.
- [ ] Redirects (`/fetch`, `/account/chapters`, `/account/pe`, `/admin/settings`, `/admin/crawler`, `/admin/fuo-sources`) go in `next.config.ts` `redirects()` with `permanent: false`. `/account/catalog` and `/exam/:id/view` keep their query rewriting as client redirect pages.
- [ ] Remove `react-router-dom`, `vite`, `@vitejs/plugin-react`, `react-compiler-runtime`. `npx tsc --noEmit` and `npm run build` pass; `check-seo` reports every route.
- [ ] Go through the account and admin part of the checklist.
- [ ] Commit per area: `feat: move account pages to next`, `feat: move admin pages to next`, `chore: remove vite and react-router`

### Task 7: Server rendering of public pages

**Files:** Create `src/shared/api/server.ts`, `scripts/smoke.mjs`, public pages under `src/app/`; modify `src/shared/hooks/useApi.ts` and the public page components

**Produces:** `serverGet<T>(path: string): Promise<T>` (server only; `API_INTERNAL_URL`, `next: { revalidate: 300 }`; 404 calls `notFound()`, other failures throw). `useApi(fetcher, deps, initial?: T)`: with `initial`, the first render shows it and does not report loading.

- [ ] Write `smoke.mjs <baseUrl>` first: for each public path assert status 200, one `<title>`, a canonical ending in `/`, the `<h1>` text present in raw HTML; `/mon/pro192/` HTML contains an exam title; `/mon/khong-co/` is 404; `/account/` has `noindex`; signed-out HTML contains no per-user data. Run: fails.
- [ ] Server pages fetch and pass initial data, components keep refetching for signed-in users:
  - `/mon/[code]`: `/subjects/{code}`, `/lessons/subjects/{code}`, `/catalog/exams?subject=`; `generateStaticParams` returns `[]`; unknown code (not in the API subject list) is `notFound()`.
  - `/kho-de`: `/catalog/subjects`, `/catalog/overview`, and `/catalog/exams` when `?subject=`.
  - `/learn`, `/learn/[code]`: `/lessons/subjects`, `/lessons/subjects/{code}`. `/flashcard`: `/flashcards/subjects`.
  - `/pro`: the price and offer calls `PlanPage` makes without a token. `/`: `/catalog/latest` if the landing shows it.
  - `/features`, `/changelog`, four legal pages: static.
- [ ] Data pages call `await connection()` so `next build` needs no API.
- [ ] A new subject added in the backend must get a page without rebuild: read the subject name from the API, keep `seo.subjects.json` only as fallback.
- [ ] Stop the API, reload a rendered page: cached content stays; an unrendered one shows the error page with status 500, not 404.
- [ ] `node scripts/smoke.mjs http://localhost:3000` passes against `next start`. Commit per page group: `feat: server render <group> pages`

### Task 8: SEO and backend support

**Files:** Create `src/app/sitemap.ts`, `src/app/robots.ts`, `src/shared/seo/JsonLd.tsx`, `backend/src/utils/internal-call.ts` and its test; modify `seo.config.ts`, `backend/src/middlewares/rateLimit.middlewares.ts`; delete `public/sitemap.xml`, `public/robots.txt`

**Produces:** `isInternalCall(ip: string | undefined, forwardedFor: string | undefined, production: boolean): boolean`.

- [ ] Backend test first: production + `127.0.0.1`, `::1` or `::ffff:127.0.0.1` without forwarded header is `true`; with a forwarded header, a public address, or not production is `false`. `makeLimiter` skips when `true`, keeping any `skip` already passed. Commit: `feat(backend): let the web server read public data without rate limit`
- [ ] `/learn` and `/learn/:code` become `index: true` with per-subject title and description (`Bí Kíp FE <code>: <name>`); lesson pages stay noindex.
- [ ] `sitemap.ts`: indexable public pages, `/mon/<code>/`, `/learn/<code>/`. `robots.ts`: the rules now in `robots.txt`.
- [ ] JSON-LD: `Organization` and `WebSite` on `/`; `BreadcrumbList` on subject and lesson outline pages; escape `<` as `<`.
- [ ] Extend `smoke.mjs` for sitemap, robots, JSON-LD parsing. Commit: `feat: add sitemap, robots and structured data`

### Task 9: PWA, headers, GTM, release

**Files:** Modify `public/sw.js`, `public/.htaccess` (delete), `next.config.ts`, `scripts/release.mjs`, `deploy/` (add `nginx-web.conf`, update `README.md`, `deploy.sh`), `backend/ecosystem.config.cjs`, project `CLAUDE.md` and `.claude` docs that mention Vite

- [ ] `sw.js`: cache name `fepass-v2`, static prefix `/_next/static/`; register only in production.
- [ ] `headers()` reproduces the `.htaccess` cache rules (`no-cache` for `sw.js`, `manifest.webmanifest`, `extension-version.json`; one week for images).
- [ ] Release builds the standalone bundle with `static` and `public` copied in; PM2 app `fepass-web` bound to localhost; nginx site for the web domain with www and TLS notes. Verify the bundle starts on Linux; if a Windows build does not, build on the server.
- [ ] Deploy guide covers: free RAM check, swap, Cloudflare purge, DNS switch, rollback to the old hosting.
- [ ] Check: install as PWA; upgrade from the old service worker (Review Focus 5); GTM page views; Google verification file and `llms.txt` served.
- [ ] Commits: `fix: update service worker for next`, `ci: add next release and deploy files`, `docs: describe the next frontend`

### Task 10: Optimise and final review

- [ ] For each endpoint Task 7 calls: log queries, remove N+1 and unused columns, `EXPLAIN` the heavy ones. A new index follows the `prisma-migration` skill. Response shapes do not change.
- [ ] Server pages fetch in parallel; check the bundle for admin or chart code reaching public pages.
- [ ] Repeat the Task 0 measurements and add before/after to the checklist. SEO score must not drop and page text must be in HTML.
- [ ] Full checklist pass, `npm audit --omit=dev`, `smoke.mjs`, add a `changelog-entry` if something is visible to users.
- [ ] Commit: `perf: ...` per change. Open the PR to `main`; do not merge.
