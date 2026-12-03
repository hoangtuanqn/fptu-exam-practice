# 0021. File storage on Cloudflare R2

**Context.** Uploaded and generated files lived on the server's disk. Production keeps them in a private object bucket instead; development keeps using local disk.

**Decision.**
- Every stored file goes through `backend/src/utils/storage.ts` (instance in `configs/storage.ts`). Keys are the relative paths stored in the database, so rows and API responses do not change.
- R2 is used when `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET` are all set. Setting only some of them stops the server at start.
- The bucket stays private. The backend streams objects, so access checks, watermarks, response headers and Range requests stay where they were.
- In R2 mode a removal moves each object to `trash/<date>/<key>` and deletes the original only after the copy succeeded. The app never reads or serves `trash/`. A bucket lifecycle rule, set outside the code, expires it after 30 days.
- Temporary upload folders stay on local disk. Scripts that need real files (`audit:exams`, `audit:group-answers`, `convert:page-exams`, `bank solve-export`) fail in R2 mode.

**Consequences.** New code must not touch `storageDir` directly. Serving a file costs R2 requests and passes through the server. The lifecycle rule must exist, or `trash/` grows without limit.
