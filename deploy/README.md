# Deployment

JB Inventory is one Next.js application that deploys to two platforms with no code
changes between them. Which server the app talks to is decided by a single variable:
`DATABASE_URL`.

| | Render | Vercel |
|---|---|---|
| Runtime | Long-running Node server (`next start`) | Serverless functions |
| Config file | `render.yaml` (repo root) | `vercel.json` (repo root) |
| Build command | `npm install && npm run db:migrate && npm run build` | `npm run db:migrate && npm run build` |
| Migrations | Applied during every build | Applied during every build |
| Database | Any hosted Postgres via `DATABASE_URL` | Neon Postgres via `DATABASE_URL` (pooled string) |
| Health check | `GET /api/health` (configured in `render.yaml`) | `GET /api/health` (call it manually or from a monitor) |
| Example env template | [`render.env.example`](./render.env.example) | [`vercel.env.example`](./vercel.env.example) |

Both configs live at the repository root because the platforms only read them there.
The `deploy/` folder holds the documentation and env templates around them.

## Required environment variables

| Variable | Render | Vercel | Notes |
|---|---|---|---|
| `DATABASE_URL` | Required | Required | Hosted Postgres connection string. On Vercel use the **pooled** Neon string (host contains `-pooler`). |
| `SEED_ADMIN_NAME` | Required for first seed | Optional | Only used by `npm run db:seed`. |
| `SEED_ADMIN_EMAIL` | Required for first seed | Optional | Only used by `npm run db:seed`. |
| `SEED_ADMIN_PASSWORD` | Required for first seed | Optional | Only used by `npm run db:seed`. |
| `TZ` | Set by `render.yaml` (`Asia/Kolkata`) | Optional | Keeps server-side date logic on IST. |
| `NODE_VERSION` | Set by `render.yaml` (`22`) | Not needed | Vercel reads `engines.node` from `package.json`. |

`DATABASE_URL` must be set on **both** platforms. In production the app refuses to
start without it — embedded PGlite is a development convenience only, because its
data lives on an ephemeral filesystem and would be lost on every redeploy.

## First deploy

Migrations run automatically on every build, but the **first admin account** is
created by the seed script, which is not part of the build. Run it once per database:

- **Render:** open the service's Shell tab and run `npm run db:seed` (it reads the
  `SEED_ADMIN_*` variables set in the dashboard).
- **Vercel:** from your own machine, with the production connection string in
  `.env.local` (or exported in the shell), run `npm run db:seed`.

The seed is idempotent — running it again is safe and changes nothing.

## Day-to-day deploys

Push to the connected branch. Both platforms rebuild, apply pending migrations from
`db/migrations`, and start the new build. No manual steps are needed unless a new
migration requires attention.

## Troubleshooting

- **Build fails at `db:migrate`** — `DATABASE_URL` was not available to the build.
  On Vercel, add it under Project → Settings → Environment Variables with
  **Production and Preview** both selected (build-time visibility).
- **`/api/health` returns 500** — the app cannot reach the database. Check the
  connection string, the database host's IP allowlist, and that the database is awake.
- **Login does not work on a fresh database** — the seed script has not run yet;
  see *First deploy* above.
