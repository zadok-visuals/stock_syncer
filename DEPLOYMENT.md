# Deployment and configuration

Where StockSync runs, what every environment variable is for, where to get its
value, and how to rotate secrets.

## Where things run

| Piece | Host | Notes |
| --- | --- | --- |
| Frontend | Vercel — project `stock-syncer` | Built from `frontend/`. Needs `VITE_API_URL`. |
| Backend | Render — `stocksync-backend-epw1.onrender.com` | `node server.js` from `backend/`. All secrets live here. |
| Database | Supabase — project `byeuqlclfhaodzqbencz` (eu-west-1) | Reached directly with `pg`. Supabase Auth and the Data API are **not** used. |
| Job queue | Render Key Value (Redis), optional | Only the daily digest uses it. |

The nightly licence check has **two independent triggers**:

- `backend/src/jobs/cron.js` runs it in-process at **07:05 UTC**. No secret involved.
- Supabase `pg_cron` POSTs to `/api/cron/trigger-license-check` at **01:00 UTC**. This one needs `CRON_SECRET`.

The second exists because Render can idle a service to sleep, and a sleeping
service never fires its own timer.

## Backend environment variables (Render)

Render → `stocksync-backend` → Environment. Saving restarts the service, so
make all your edits and save once.

| Variable | Where the value comes from | If unset |
| --- | --- | --- |
| `PORT` | Render sets this automatically | — |
| `DATABASE_URL` | Supabase → **Connect** → **Transaction pooler** tab (port 6543, user `postgres.<ref>`). **Not** the Direct connection string — `db.<ref>.supabase.co` is IPv6-only and Render's egress is IPv4. Do not append `?sslmode=require`; node-postgres reads it as `verify-full` and it fails on the self-signed pooler chain. | Every query fails with a 500 |
| `JWT_SECRET` | You generate it (see below). Nothing external issues it. | Falls back to a dev default — **never deploy without it** |
| `RESEND_API_KEY` | Resend → API Keys | Emails are logged to stdout instead of sent |
| `FLW_SECRET_KEY` | Flutterwave → Settings → API Keys | Payment verification and auto-renew fail |
| `FLW_ENCRYPTION_KEY` | Same page | — |
| `FLW_WEBHOOK_HASH` | **You choose it**, then set the same string in Flutterwave → Settings → Webhooks → "Secret hash" | Falls back to `FLW_SECRET_KEY`, which will not match the dashboard — webhooks get rejected |
| `CRON_SECRET` | You generate it. **Also goes into the Supabase job** — see below. | `/api/cron/trigger-license-check` returns 500 and the 01:00 trigger stops. The 07:05 in-process run is unaffected. |
| `FRONTEND_URL` | Vercel → `stock-syncer` → Domains | Every emailed link points at `http://localhost:5173` |
| `REDIS_URL` | Render → Key Value → **Internal** connection URL | Digests send inline without retries. Harmless. |
| `DATABASE_SSL` | Optional. `false` only for a local non-TLS Postgres. | TLS is negotiated, which is what you want |
| `DATABASE_SSL_STRICT` | Optional. `true` only alongside `NODE_EXTRA_CA_CERTS`. | Certificate verification stays relaxed — Supabase's pooler presents a self-signed chain and strict verification fails outright |

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### `CRON_SECRET` lives in two places

The secret is also baked into the scheduled job inside Supabase, as the
`Authorization` header of the `net.http_post` call. Both copies must match.

Inspect what is currently scheduled, in the Supabase SQL editor:

```sql
select jobid, jobname, schedule, active, command from cron.job;
```

To re-register it after changing the secret, set `CRON_SECRET` in your local
`backend/.env` and run:

```bash
node backend/scripts/schedule_cron.js
```

That unschedules the old job and writes a new one with the current secret.

### `FLW_WEBHOOK_HASH`

Flutterwave's `verif-hash` header is a **static shared secret you configure**,
not an HMAC of the request body. There is nothing to compute — pick a random
string, put it in the dashboard's "Secret hash" field and in Render, and the
backend compares the two in constant time.

Confirm the webhook URL on that same page is:

```
https://stocksync-backend-epw1.onrender.com/api/payments/webhook
```

To test, use Flutterwave's retry/test button and watch the Render logs. `401`
means the two values differ; `200` means you are set.

## Frontend environment variables (Vercel)

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `https://stocksync-backend-epw1.onrender.com/api` |
| `VITE_FLW_PUBLIC_KEY` | Flutterwave → Settings → API Keys → public key |

These are compiled into the bundle at build time, so changing one needs a
redeploy. Anything in a `VITE_`-prefixed variable is **public** — never put a
secret key there.

## Rotating secrets

`backend/.env` was committed to this repository before it was untracked, so
every value it held is readable in the git history. Untracking does not rewrite
history. Rotate all of them:

| Secret | How to rotate | Side effect |
| --- | --- | --- |
| `DATABASE_URL` | Supabase → `/settings/database` → Reset database password, then copy the **Transaction pooler** string from **Connect** (port 6543). Copying the Direct connection string instead takes the site down — it is IPv6-only. | Brief connection failures during the restart |
| `FLW_SECRET_KEY` | Flutterwave → Settings → API Keys → regenerate | None if Render is updated in the same sitting |
| `FLW_ENCRYPTION_KEY` | Same page | None |
| `RESEND_API_KEY` | Resend → API Keys → create new, delete old | None |
| `JWT_SECRET` | Generate locally — no provider involved | **Signs every user out**, and invalidates unsubscribe links in already-sent emails (they carry an HMAC of the old secret). Do it last, at a quiet hour. |

Supabase's own **JWT Keys** page is unrelated. It signs tokens for Supabase
Auth, the Data API and Realtime, none of which this app uses — it connects
straight to Postgres. Leave those keys alone.

Update both Render and your local `backend/.env` for each rotation.

## Database schema

`schema.sql` is additive and safe to re-run — it only adds missing columns and
tables. Apply it with:

```bash
node backend/scripts/run_schema.js
```

One change in it is not additive and is called out in the file:
`products.vendor_id` had its `NOT NULL` dropped. That column is the legacy
single-vendor field; the real relationship lives in `product_vendors`, and the
Product Matching screen assigns vendors after products exist. With the
constraint in place, `addProduct`, the bulk upload and the smart import all
failed whenever no vendor was supplied. The revert statement is in `schema.sql`.

## Local development

```bash
cp backend/.env.example backend/.env   # then fill in real values
npm install --prefix backend
npm install --prefix frontend

npm run dev --prefix backend           # http://localhost:5000
npm run dev --prefix frontend          # http://localhost:5173
```

`backend/.env` is gitignored. Keep it that way.

`backend/scripts/` holds one-off migration and debug scripts and is also
gitignored. Several of them mutate production data when run — read before
running.
