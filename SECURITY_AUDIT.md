# NimbusLab — Production Security Audit

**Date:** 2026-12-20  
**Scope:** Full-stack authentication, authorization, tenant isolation, input validation, headers, dependencies, and secrets review.

---

## 1. Security Controls Verified

| Control | Implementation | Status |
| :--- | :--- | :--- |
| Password hashing | `bcryptjs` (salt rounds `10`), `passwordHash` marked `select: false` in `User` schema, stripped by `toSafeUserDTO()` | **PASS** |
| Session cookies | HS256 JWT via `jose` (`24h` expiry), `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` when `NODE_ENV === 'production'`, cleared with `Max-Age=0` on logout | **PASS** |
| Server-side verification | `getCurrentSession()` checks JWT signature **and** queries MongoDB for `isActive` and matching `tokenVersion` on every API route handler | **PASS** |
| Session revocation | Changing password increments `tokenVersion`, immediately invalidating all prior cookies | **PASS** |
| Role escalation prevention | `registerSchema` strips unknown fields; `POST /api/auth/register` hardcodes `role: 'TENANT'` (verified live with injected `"role": "ADMIN"` → returned `TENANT`) | **PASS** |
| Admin authorization | `requireAdmin()` enforced on `PATCH /api/hosts/[id]`, `GET /api/tenants`, `GET /api/billing/summary`, `PATCH /api/settings`, `POST /api/consolidation`, `GET /api/analytics/heatmap`, and `PATCH /api/vms/[id]` (`action: 'migrate'`) | **PASS** |
| Tenant isolation & IDOR | `listVmsForSession`, `getVmByIdForSession`, `stopVm`, `startVm`, `terminateVm`, `GET /api/tenants/[id]/bill`, and `GET /api/events` strictly scope or verify `tenantId === session.userId` for `TENANT` | **PASS** |
| Input validation | Strict Zod schemas on all endpoints; malformed JSON `SyntaxError` maps to `400 INVALID_JSON` | **PASS** |
| Secrets management | Zero hardcoded credentials, URIs, or secrets in `src/` or `scripts/`. Private vars never use `NEXT_PUBLIC_`. `.env*` gitignored except `.env.example` | **PASS** |
| Error sanitization | `handleApiError()` and React error boundaries (`src/app/error.tsx`, `src/app/global-error.tsx`) never leak stack traces, DB URIs, or secrets to clients | **PASS** |
| Auto-scaling spoofing guard | `POST /api/autoscaling/[id]/evaluate` restricts `observedAvgCpuPct` override strictly to `ADMIN` | **PASS** |
| Invalid tenant filter safety | `listEvents()` rejects invalid `tenantId` with `400 INVALID_TENANT_ID` rather than dropping the filter | **PASS** |
| HTTP security headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Strict-Transport-Security` (HSTS) configured in `next.config.ts` | **PASS** |
| Auth rate limiting | Sliding-window limiter (`src/lib/rateLimit.ts`) applied to `/api/auth/login` (15/15m), `/api/auth/register` (10/15m), and `/api/auth/password` (10/15m) returning `429` + `Retry-After` | **PASS** |
| CSRF mitigation | `SameSite=Lax` + `HttpOnly` cookies on all state-changing endpoints; JSON `Content-Type` APIs only | **PASS** |

---

## 2. Issues Identified & Fixed Across Audits

1. **Upgraded `next` & `eslint-config-next` (`15.3.5` → `15.5.31`)** — Patched critical Next.js CVE advisories including CVE-2025-66478.
2. **Closed auto-scaling CPU spoofing vulnerability** — Restricted `observedAvgCpuPct` override to `ADMIN` only.
3. **Hardened `listEvents()` tenant filter** — Rejects malformed `tenantId` with `400` instead of silently ignoring it.
4. **Sanitized malformed JSON & missing env errors** — `400 INVALID_JSON` and `503 SERVER_CONFIG_ERROR` without leaking internals.
5. **Added HSTS header & graceful Error Boundaries** — `src/app/error.tsx` and `src/app/global-error.tsx`.
6. **Added auth rate limiting** — `src/lib/rateLimit.ts` protecting login, registration, and password changes.

---

## 3. Residual Risks & Recommended Hardening

- **Per-instance rate limiting:** `src/lib/rateLimit.ts` stores counters in-process. On multi-instance Vercel deployments, add **Vercel Firewall** or **Upstash Redis** for globally distributed enforcement.
- **Dependency major advisories:** After upgrading to `next@15.5.31`, `npm audit --omit=dev` still flags transitive `postcss` inside `next@15` (fixed in breaking `next@16`), `mongodb` driver inside `mongoose@8` (fixed in breaking `mongoose@9`), and `zod@3` (fixed in breaking `zod@4`). Plan these upgrades deliberately with full live Atlas regression testing.
- **Shared host telemetry:** Authenticated tenants can read aggregate host capacity via `GET /api/hosts` to power the Create VM availability panel (intentional for this IaaS simulator).
