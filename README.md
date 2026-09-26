# Ascend

Ascend is a dark, mobile-first workout and body-tracking PWA for a single owner. It keeps training plans, active workouts, exercise history, body metrics, goals, nutrition, timers, and backups in one local SQLite database.

## Run with Docker

Docker Compose is the recommended deployment method:

```bash
docker compose up -d --build
```

Open `http://localhost:3000`. The image applies Drizzle migrations during startup and stores the database in the named `ascend-data` volume at `/data/ascend.db`.

To follow startup logs:

```bash
docker compose logs -f ascend
```

To stop the app without deleting its data:

```bash
docker compose down
```

Do not add `--volumes` unless you intentionally want to delete the persisted database. Ascend has no built-in authentication in the initial release; place it behind an authenticated reverse proxy or VPN before exposing it beyond a trusted network.

## Back up data

Use **More → Settings → Data → Export Ascend Backup** for a portable JSON backup. Keep a recent export before upgrades or restoring older data.

For a host-level backup, copy the SQLite database from the Docker volume while the container is stopped, or snapshot the complete `ascend-data` volume with your normal backup tooling.

## Local development

Requirements:

- Node.js 22
- pnpm 10.23.0 through Corepack

Install and start the development server:

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

The development database defaults to `local.db` in the project root. Override it with `DATABASE_URL=/absolute/path/to/ascend.db`.

## Quality checks

Run all local checks before committing:

```bash
pnpm check
pnpm lint
pnpm test
pnpm build
```

Database migrations are generated with `pnpm db:generate`. Production must use committed migrations; do not use `db:push` against a real personal database.

## Project decisions

The full product specification and delivery rules live in [`ascend.md`](./ascend.md). In particular:

- the app is dark-only for the initial release;
- UI primitives come from shadcn-svelte;
- Docker is the deployment unit;
- the initial release has no account, PIN, or unlock screen;
- completed slices use Conventional Commits.
