# NimbusLab — Initial Production Readiness Audit

**Date:** 2026-12-20  
**Target Platform:** Vercel (Next.js App Router) + MongoDB Atlas  
**Inspected Directory:** `C:\Users\dubey\Cloud project`

---

## 1. Architecture & Configuration Inventory

| Area | Status | Findings |
| :--- | :--- | :--- |
| Framework | Next.js `15.5.31`, React `19.0.0`, TypeScript `5.8.2` | Compatible with Vercel auto-detection (no `vercel.json` required). |
| Routing | App Router (`src/app/`) | 46 routes (24 API/health routes, 12 Admin pages, 7 Student pages, Login/Register, Root). |
| Database | MongoDB via `mongoose` `8.12.1` | 9 models with indexes & unique constraints (`users`, `hosts`, `os_images`, `virtual_machines`, `events`, `system_settings`, `billing_records`, `utilisation_snapshots`, `auto_scaling_groups`). |
| Connection Caching | `src/lib/db.ts` | Global cached Mongoose promise (`maxPoolSize: 10`, `bufferCommands: false`, `serverSelectionTimeoutMS: 5000`). Supports ACID transactions on replica sets (MongoDB Atlas) and conditional atomic guards + compensating rollbacks on standalone local MongoDB. |
| Authentication | `bcryptjs` + `jose` HS256 JWT | `HttpOnly`, `SameSite=Lax`, `Secure` (in `production`), `tokenVersion` revocation, server-side DB verification on every API handler. |
| Central Config | `src/config/systemConfig.ts` | Single source of truth (4 hosts, 16 pCPU, 1.5× overcommit → 24 vCPU/host, 32 GB RAM/host, `BEST_FIT` default, ₹3/vCPU-hr, ₹0.50/GB-hr). |
| Middleware | `src/middleware.ts` | Edge-compatible (imports only `jose` via `src/lib/jwt.ts` and `systemConfig.ts`, never `mongoose` or `bcryptjs`). |
| Health Endpoints | `/health` & `/api/health` | `/health` returns exact `{ roll_no, problem: 1, commit }`. `/api/health` reports DB status without exposing credentials. |
| Git State | Not initialized (`.git` missing) | `BUILD_GIT_COMMIT_SHA` falls back to `'unavailable'` locally; Vercel injects `VERCEL_GIT_COMMIT_SHA` automatically on deploy. |
| Local Env | `.env.local` exists (gitignored) | Configured for local `127.0.0.1:27017` standalone MongoDB + random `JWT_SECRET`. Production must use MongoDB Atlas. |

---

## 2. Specific Checks (Phase 1 Checklist)

| # | Check | Result | Notes |
| :---: | :--- | :--- | :--- |
| 1 | Broken imports | **None** | Verified via `tsc --noEmit` & `next build`. |
| 2 | Missing dependencies | **None** | All imported packages present in `package.json`. |
| 3 | Unused dependencies | **Found (5)** | `@radix-ui/react-select`, `@radix-ui/react-separator`, `@radix-ui/react-switch`, `@radix-ui/react-tabs`, `@radix-ui/react-tooltip` are installed but not imported (native `<select>` and Tailwind components are used). |
| 4 | Invalid configurations | **None** | `next.config.ts`, `tsconfig.json`, `tailwind.config.ts`, `postcss.config.mjs` valid. |
| 5 | Development-only code | **Low** | Local standalone transaction fallback in `src/lib/db.ts` is topology-gated (`hello.setName`), so MongoDB Atlas automatically runs full ACID transactions. |
| 6 | Hardcoded `localhost` URLs | **None** | Zero matches in `src/` (all fetches use relative `/api/...` paths). |
| 7 | Hardcoded credentials / secrets | **None** | Zero hardcoded passwords, URIs, or secrets; `scripts/seed.ts` reads `ADMIN_*` from env vars. |
| 8 | In-memory persistent app data | **None** | All application state persists in MongoDB. (Planned auth rate limiter uses per-instance Map as defense-in-depth, documented clearly.) |
| 9 | Unsupported Node.js APIs | **None** | Client bundle uses Web Crypto (`globalThis.crypto`); `serverExternalPackages: ['mongoose']` set; no API route forces Edge Runtime. |
| 10 | SSR / Error Boundary issues | **Gap found** | Missing `src/app/error.tsx` and `src/app/global-error.tsx` for graceful recovery on transient DB/runtime outages. |
| 11 | Build errors | **None** | `next@15.5.31` builds cleanly. |
| 12 | TypeScript errors | **None** | `tsc --noEmit` passes with strict mode. |
| 13 | Auth rate limiting | **Gap found** | `/api/auth/login`, `/api/auth/register`, and `/api/auth/password` lacked throttling. |
| 14 | Security headers | **Partial** | Missing `Strict-Transport-Security` (HSTS) header. |
| 15 | `.gitignore` hygiene | **Partial** | Missing explicit `logs/`, `*.log`, `tmp/`, `*.tmp`, `.env.production` notes (covered partially by `.env*`). |
| 16 | `engines` field in `package.json` | **Gap found** | Adding `"engines": { "node": ">=20.0.0" }` documents Vercel Node runtime requirement explicitly. |
| 17 | Dependency vulnerabilities | **6 advisories** | Direct `next@15.3.5` CVEs were fixed in `next@15.5.31`. Remaining: `sharp` (non-breaking fix), transitive `postcss` inside `next@15` (breaking `next@16`), `mongodb` inside `mongoose@8` (breaking `mongoose@9`), `zod@3` (breaking `zod@4`). |

---

## 3. Planned Production Hardening Actions
1. Add `src/lib/rateLimit.ts` (sliding-window limiter) and wire into `/api/auth/login`, `/api/auth/register`, and `/api/auth/password` returning `429` + `Retry-After`.
2. Add `src/app/error.tsx` and `src/app/global-error.tsx` with clean recovery UI (no stack traces exposed to users).
3. Add HSTS header in `next.config.ts` and `"engines": { "node": ">=20.0.0" }` in `package.json`.
4. Harden `.gitignore` with explicit `logs/`, `*.log`, `tmp/`, `*.tmp`.
5. Keep `src/lib/db.ts` clean, serverless-cached, and Atlas transaction-ready (never falling back to mock data).
6. Run non-breaking `npm audit fix` (for `sharp`) only if clean, without `--force`.
7. Remove unused Radix packages only if confirmed unused, then re-verify lint, typecheck, tests, and production build.
8. Generate `DEPLOYMENT_GUIDE.md`, `ENVIRONMENT_VARIABLES.md`, `SECURITY_AUDIT.md`, `DEPLOYMENT_CHECKLIST.md`, and update `TEST_REPORT.md`.
