# NimbusLab — Vercel & MongoDB Atlas Deployment Guide

NimbusLab deploys as a **single Next.js App Router repository** on Vercel with **MongoDB Atlas**—no separate Express server and no custom `vercel.json` required.

---

## 1. Prerequisites

- GitHub account & repository
- [Vercel](https://vercel.com) account (Hobby or Pro)
- [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (M0 Free Tier works; **Atlas uses replica sets by default**, which enables full ACID transactions automatically)

---

## 2. Configure MongoDB Atlas

1. Create a Cluster (e.g., region closest to your Vercel region, such as `ap-south-1` Mumbai).
2. Under **Database Access**, create a dedicated database user with a strong random password and **Read and write to any database** (or scoped to `nimbuslab`).
3. Under **Network Access**, click **Add IP Address** → **Allow Access from Anywhere (`0.0.0.0/0`)**. *(Required because Vercel serverless functions use dynamic egress IP addresses; traffic remains encrypted with TLS and authenticated via strong credentials.)*
4. Copy the connection string (**Drivers → Node.js**):
   ```text
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/nimbuslab?retryWrites=true&w=majority
   ```
   *(Make sure the database name `nimbuslab` is included before `?retryWrites=true`.)*

---

## 3. Push Repository to GitHub

*(Only perform when you are ready to initialize/push your repo; verify `.env.local` is never staged!)*

```bash
git init
git status                  # Confirm .env.local, node_modules, and .next are NOT listed
git add .
git commit -m "feat: production-ready NimbusLab cloud IaaS platform"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

---

## 4. Import Project into Vercel

1. Go to **Vercel Dashboard → Add New → Project** and select your GitHub repository.
2. Verify Vercel auto-detects:
   - **Framework Preset:** `Next.js`
   - **Build Command:** `npm run build`
   - **Install Command:** `npm install`
   - **Output Directory:** default (`.next`)
   - **Node.js Version:** `20.x` or `22.x` (`package.json` specifies `"node": ">=20.0.0"`)
   - **Production Branch:** `main`
3. Open **Environment Variables** and add (for **Production** and **Preview** as desired):
   - `MONGODB_URI` = your Atlas connection string
   - `JWT_SECRET` = strong random secret (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)
   - `STUDENT_ROLL_NUMBER` = your exact ABES roll number
   - `ADMIN_NAME` = `NimbusLab Administrator`
   - `ADMIN_EMAIL` = your administrator email
   - `ADMIN_PASSWORD` = strong password (≥ 8 chars)
   - *(Optional)* `CRON_SECRET`, `AI_API_URL`, `AI_API_KEY`, `AI_MODEL`
   - **Do NOT set** `VERCEL_GIT_COMMIT_SHA` manually — Vercel supplies it automatically.
4. Click **Deploy** and monitor the build logs for zero TypeScript/ESLint/compile errors.

---

## 5. Seed the Production Database (Run Once)

Run the idempotent seed script locally pointing at your Atlas URI (or in a one-off secure shell) to create the initial `ADMIN` account, 4 physical hosts, 4 OS images, and global settings:

```bash
# PowerShell (temporary env vars for this command only)
$env:MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/nimbuslab?retryWrites=true&w=majority"
$env:ADMIN_NAME="NimbusLab Administrator"
$env:ADMIN_EMAIL="admin@yourdomain.com"
$env:ADMIN_PASSWORD="UseAStrongUniquePassword!"
npm run seed
```

*(Note: The 4 hosts, 4 OS images, and `SystemSettings` also auto-seed idempotently on the first authenticated/API request without overwriting existing production data.)*

---

## 6. Post-Deployment Smoke Test

1. Visit `https://<your-vercel-domain>/health` → confirm HTTP `200` and exact JSON:
   ```json
   {
     "roll_no": "<YOUR_ROLL_NUMBER>",
     "problem": 1,
     "commit": "<REAL_VERCEL_GIT_COMMIT_SHA>"
   }
   ```
2. Visit `https://<your-vercel-domain>/api/health` → confirm `"database": "connected"`.
3. Register a student account at `/register`, create a VM (`python-lab-01`, `4 vCPU`, `12 GB`, `Ubuntu 24.04 LTS`), stop it, restart it, check billing (`₹18/hr` running rate), and verify `/admin` controls with your seeded admin account.
4. Verify an unauthenticated request to `/api/vms` returns `401` and a `TENANT` request to `/api/tenants` returns `403`.
