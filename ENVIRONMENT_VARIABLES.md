# NimbusLab — Environment Variables Reference

Only variables **actually read** by the NimbusLab codebase (`src/` and `scripts/`) are listed below. None of the private secrets use the `NEXT_PUBLIC_` prefix.

---

## Required in Production (Vercel) & Local (`.env.local`)

| Variable | Required | Used By | Format / Notes |
| :--- | :---: | :--- | :--- |
| `MONGODB_URI` | **Yes** | `src/lib/db.ts`, `src/app/api/health/route.ts`, `scripts/seed.ts` | MongoDB Atlas SRV URI (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/nimbuslab?retryWrites=true&w=majority`). Replica set enables full multi-document ACID transactions automatically. |
| `JWT_SECRET` | **Yes** | `src/lib/jwt.ts` | Random secret string (minimum 16 chars; **recommended ≥ 32–64 hex chars**). Generate via `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Never commit or prefix with `NEXT_PUBLIC_`. |
| `STUDENT_ROLL_NUMBER` | **Yes** | `src/app/health/route.ts`, `src/app/api/health/route.ts` | Exact university roll number returned by `GET /health`. |

## Required Once for Initial Admin Seeding (`npm run seed`)

| Variable | Required | Used By | Notes |
| :--- | :---: | :--- | :--- |
| `ADMIN_NAME` | Recommended | `scripts/seed.ts` | Display name for initial `ADMIN` account (defaults to `NimbusLab Administrator`). |
| `ADMIN_EMAIL` | **Yes (seed)** | `scripts/seed.ts` | Email for the initial administrator account. Never hardcoded in source. |
| `ADMIN_PASSWORD` | **Yes (seed)** | `scripts/seed.ts` | Strong initial password (≥ 8 characters). Hashed with `bcryptjs` before insertion. |

## Automatically Provided by Vercel / Optional

| Variable | Required | Used By | Notes |
| :--- | :---: | :--- | :--- |
| `VERCEL_GIT_COMMIT_SHA` | Auto (Vercel) | `next.config.ts`, `src/app/health/route.ts`, `src/app/api/health/route.ts` | Injected automatically by Vercel builds. Do not set manually in Vercel. |
| `BUILD_GIT_COMMIT_SHA` | Auto (Build) | `next.config.ts`, health routes | Computed safely via `git rev-parse HEAD` at build time when `VERCEL_GIT_COMMIT_SHA` is absent. Returns `'unavailable'` if `.git` is missing (never a fake hash). |
| `CRON_SECRET` | Optional | `src/app/api/analytics/snapshot/route.ts` | Bearer token allowing scheduled Vercel Cron calls to capture utilisation snapshots (`Authorization: Bearer $CRON_SECRET`). |
| `AI_API_URL` | Optional | `src/services/aiRecommendService.ts` | OpenAI-compatible chat completions endpoint. If unset, falls back automatically to the deterministic rule-based sizing engine. |
| `AI_API_KEY` | Optional | `src/services/aiRecommendService.ts` | API key for `AI_API_URL`. Never prefix with `NEXT_PUBLIC_`. |
| `AI_MODEL` | Optional | `src/services/aiRecommendService.ts` | Model name passed to `AI_API_URL` (defaults to `gpt-4o-mini`). |
| `NODE_ENV` | Auto | `src/lib/auth.ts` | Controls `Secure` cookie flag (`true` in production HTTPS). |

---

## Local vs Production Separation

- **Local:** `.env.local` (gitignored). Can point to local MongoDB or a dedicated Atlas **dev** database.
- **Production:** Configure directly in **Vercel Project Settings → Environment Variables** pointing to your production **MongoDB Atlas** cluster with a separate strong `JWT_SECRET`.
- **Missing variable behavior:**
  - `GET /api/health` gracefully reports `"database": "unconfigured"` when `MONGODB_URI` is missing.
  - API routes return `503 SERVER_CONFIG_ERROR` without exposing secret names/values or stack traces when `MONGODB_URI` or `JWT_SECRET` is missing.
