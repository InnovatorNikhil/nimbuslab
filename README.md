# NimbusLab — Cloud Infrastructure Simulation Platform
**Cloud Hackathon 2026 — Problem 1 · ABES Engineering College**

NimbusLab is a full-stack Infrastructure-as-a-Service (IaaS) simulator built with **Next.js App Router**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, **Recharts**, **Sonner**, and **MongoDB Atlas (Mongoose)**. It deploys from a single repository to **Vercel** with zero separate Express servers.

---

## Key Capabilities

### Core IaaS Features
- **Centralized Configuration (`src/config/systemConfig.ts`)**: Single source of truth for 4 hosts, 16 physical cores, 1.5× CPU overcommit (24 vCPU/host), 32 GB RAM/host (overcommit disabled), placement policies, and INR billing rates (`₹3/vCPU-hr`, `₹0.50/GB-hr`).
- **Real Host Management**: Tracks physical/virtual CPU, RAM, allocated/available capacity, utilisation %, power state, and live fleet metrics from MongoDB Atlas.
- **Role-Based Auth & Tenant Isolation**: `ADMIN` and `TENANT` roles using `bcryptjs` password hashes, `jose` HS256 JWT tokens in `HttpOnly` cookies, and server-side DB verification on every API handler (`tokenVersion` rotation supported). Zero hardcoded admin credentials.
- **OS Image Catalogue**: Ubuntu 24.04 LTS, Ubuntu 22.04 LTS, Debian 12, and Rocky Linux 9.
- **VM Lifecycle Engine**: `RUNNING`, `STOPPED`, `TERMINATED` with atomic MongoDB transactions, exact diagnostic rejection messages (e.g., `"No host has 12 GB available RAM."`), and auto-migration on restart (configurable).
- **Genuine Placement Algorithms**: Persistent admin-switchable `BEST_FIT` (default) and `FIRST_FIT` with deterministic tie-breakers and human-readable explanations.
- **Transactional Live Migration**: Admin-only move of `RUNNING` VMs across distinct powered-on hosts with ACID rollback safety against concurrent capacity races.
- **Append-Only Event Logging**: Tracks all 12 required lifecycle/infrastructure event types as the source of truth for auditing and billing.
- **Event-Sourced Billing**: Computes exact `RUNNING` intervals in UTC (never from creation time, never charging stopped time, zero double counting). Displays in user's local timezone.

### Bonus Features
- **A. Consolidation**: First-Fit Decreasing bin-packing with Dry Run preview, multi-pass safe migration execution, empty-host power-off, and estimated energy/cost savings.
- **B. Auto-Scaling**: Template-based scaling groups monitoring average cluster CPU utilisation with cooldown and capacity-safe scale-out.
- **C. Host Utilisation Heatmap**: Persistent utilisation snapshots captured automatically on VM/host operations plus manual/cron trigger (`POST /api/analytics/snapshot`).
- **D. AI Sizing Assistant**: Natural-language VM recommender (rule-based zero-key engine + optional OpenAI-compatible LLM adapter) that never bypasses validation or auto-creates VMs.

---

## Core Algorithms (Viva Reference)

### `BEST_FIT` Placement
1. Exclude powered-off hosts and any host with `availableCpu < reqCpu` or `availableRam < reqRam`.
2. Rank eligible hosts ascending by:
   - `remainingRamAfter = availableRam - reqRam` *(tightest RAM fit)*
   - `remainingCpuAfter = availableCpu - reqCpu` *(tie-breaker)*
   - `hostId` lexicographically *(deterministic tie-breaker)*
3. Pick rank 0 and return the exact explanation string.

### `FIRST_FIT` Placement
1. Sort hosts deterministically by `hostId` (`host-01` → `host-04`).
2. Return the first powered-on host satisfying both CPU and RAM.

### Event-Sourced Billing Formula
For each chronological VM running interval $[t_{\text{start}}, t_{\text{end}}]$ opened by `VM_CREATED`/`VM_STARTED` and closed by `VM_STOPPED`/`VM_TERMINATED` (or `now` if still running):

$$\text{hours} = \frac{t_{\text{end}} - t_{\text{start}}}{3{,}600{,}000}$$

$$\text{cost} = (\text{vCPU} \times \text{hours} \times 3) + (\text{RAM}_{\text{GB}} \times \text{hours} \times 0.50)$$

Duplicate start events are ignored via `seenStartEventIds` and a unique `startEventId` index on `billing_records`.

---

## Environment Variables

Copy `.env.example` to `.env.local` for local development and configure the same keys in **Vercel Project Settings → Environment Variables**:

| Variable | Description |
| :--- | :--- |
| `MONGODB_URI` | MongoDB Atlas replica-set connection string (required for transactions) |
| `JWT_SECRET` | Random secret ≥ 32 chars used to sign HTTP-only session cookies |
| `STUDENT_ROLL_NUMBER` | Returned in `GET /health` and `GET /api/health` |
| `ADMIN_NAME` | Initial admin display name (used by `npm run seed`) |
| `ADMIN_EMAIL` | Initial admin email (used by `npm run seed`) |
| `ADMIN_PASSWORD` | Initial admin password, ≥ 8 chars (used by `npm run seed`) |
| `CRON_SECRET` | Optional bearer secret for `POST /api/analytics/snapshot` |
| `AI_API_URL` / `AI_API_KEY` / `AI_MODEL` | Optional OpenAI-compatible endpoint for AI sizing (falls back automatically to rule-based engine) |

---

## Local Development Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local with your MongoDB Atlas URI, JWT_SECRET, STUDENT_ROLL_NUMBER, and ADMIN_* credentials

# 3. Seed 4 hosts, 4 OS images, global settings, and initial ADMIN account (idempotent)
npm run seed

# 4. Start development server
npm run dev
```

### Verification Commands
```bash
npm run test       # Run Vitest suite (placement, billing, RBAC/validation, consolidation, AI)
npm run typecheck  # TypeScript strict check
npm run lint       # ESLint check
npm run build      # Production Next.js build
```

---

## Vercel Deployment Checklist

1. **MongoDB Atlas**:
   - Create a cluster (M0 free tier works; Atlas uses replica sets by default so ACID transactions are supported).
   - Under **Network Access**, allow `0.0.0.0/0` (required for Vercel serverless egress IPs) with a strong database password.
2. **Push Repository to GitHub** (verify `.env.local` is gitignored).
3. **Import into Vercel**:
   - Add all environment variables from `.env.example`.
   - `VERCEL_GIT_COMMIT_SHA` is automatically provided by Vercel and surfaced by `GET /health`.
4. **Seed Production Database Once**:
   - Run `npm run seed` locally pointed at your Atlas URI to create the initial `ADMIN` user (hosts/OS images/settings also seed idempotently on first request).
5. **Verify Health Endpoint**:
   - Visit `https://<your-vercel-domain>/health` → returns:
     ```json
     {
       "roll_no": "YOUR_ROLL_NUMBER",
       "problem": 1,
       "commit": "<git-commit-sha>"
     }
     ```

---

## REST API Summary

| Method | Endpoint | Access |
| :--- | :--- | :--- |
| `GET` | `/health` | Public (`{ roll_no, problem: 1, commit }`) |
| `GET` | `/api/health` | Public (includes DB health) |
| `POST` | `/api/auth/register` · `/login` · `/logout` | Public / Any |
| `GET` | `/api/auth/me` | Authenticated |
| `PATCH` | `/api/auth/password` | Authenticated |
| `GET` | `/api/hosts` | Authenticated |
| `PATCH` | `/api/hosts/[id]` | Admin (power ON/OFF) |
| `GET` | `/api/images` | Authenticated |
| `GET` / `POST` | `/api/vms` | Authenticated (tenant-scoped) |
| `GET` / `PATCH` | `/api/vms/[id]` | Owner or Admin (`start`, `stop`, `terminate`, Admin-only `migrate`) |
| `GET` | `/api/tenants` | Admin |
| `GET` | `/api/tenants/[id]/bill` | Owner (`me` or matching ID) or Admin |
| `GET` | `/api/billing/summary` | Admin |
| `GET` | `/api/events` | Authenticated (tenant-scoped) |
| `GET` / `PATCH` | `/api/settings` | Auth read / Admin update |
| `GET` | `/api/dashboard/summary` | Authenticated (role-scoped) |
| `POST` | `/api/consolidation` | Admin (dry-run / execute) |
| `GET` / `POST` | `/api/autoscaling` | Authenticated |
| `POST` | `/api/autoscaling/[id]/evaluate` | Owner or Admin |
| `GET` | `/api/analytics/heatmap` | Admin |
| `POST` | `/api/analytics/snapshot` | Admin or `CRON_SECRET` |
| `POST` | `/api/ai/recommend` | Authenticated |
