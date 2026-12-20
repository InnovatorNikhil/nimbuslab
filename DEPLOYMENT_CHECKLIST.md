# NimbusLab — Production Deployment Checklist

Use this checklist before and immediately after deploying NimbusLab to Vercel.

---

## Pre-Deployment (Local / GitHub)

- [ ] `.env.local` is excluded by `.gitignore` and **never committed**.
- [ ] No hardcoded credentials, URIs, `localhost` URLs, or `localStorage` persistence in `src/`.
- [ ] `npm run lint` passes with zero errors/warnings.
- [ ] `npx tsc --noEmit` passes with zero errors.
- [ ] `npm run test` passes all unit tests.
- [ ] `npm run build` succeeds cleanly.
- [ ] Git repository initialized and pushed to GitHub (`main` branch).

## Vercel & MongoDB Atlas Configuration

- [ ] MongoDB Atlas cluster created (replica set enabled for ACID transactions).
- [ ] Strong DB user credentials created; Network Access allows `0.0.0.0/0` (TLS enforced).
- [ ] All required env vars set in Vercel (`MONGODB_URI`, `JWT_SECRET`, `STUDENT_ROLL_NUMBER`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
- [ ] Vercel Node.js version set to `20.x` or `22.x`.
- [ ] `npm run seed` executed once against Atlas URI (creates 4 hosts, 4 OS images, settings, initial `ADMIN`).

## Live Production Verification (Post-Deploy)

- [ ] `GET /health` returns HTTP `200` with real `roll_no`, `problem: 1`, and real `commit` SHA.
- [ ] `GET /api/health` returns HTTP `200` with `"database": "connected"`.
- [ ] Homepage (`/`) redirects cleanly to `/login` (or active role dashboard).
- [ ] Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`) present on HTTPS responses.
- [ ] Student registration (`/register`) creates `TENANT` user in Atlas with bcrypt hash and `HttpOnly; Secure` cookie.
- [ ] Login & logout work; password change invalidates prior sessions.
- [ ] Admin login (`/admin`) loads all 4 hosts, real metrics, charts, tenants, billing, and event logs.
- [ ] Student login (`/dashboard`) shows only tenant-owned VMs, billing, and events.
- [ ] VM creation assigns a host via active placement policy (`BEST_FIT` / `FIRST_FIT`) and sets status `RUNNING`.
- [ ] VM stop releases host resources and pauses billing; VM start re-allocates (or auto-migrates / rejects with exact deficit).
- [ ] VM terminate releases running resources while preserving event and billing history.
- [ ] Admin live migration transfers resources atomically between distinct hosts and logs `VM_MIGRATED`.
- [ ] Billing charges strictly `₹3/vCPU-hr` + `₹0.50/GB-hr` across `RUNNING` intervals only (no double counting).
- [ ] Tenant accessing `/api/tenants` or another tenant's VM/bill returns `403 Forbidden`.
- [ ] Bonus views work: Consolidation dry-run/execute, Auto-Scaling group evaluate, Analytics heatmap, AI Sizing Assistant.
- [ ] Zero references to `localhost` in production URLs, logs, or API calls.
