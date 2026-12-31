# Ascend

Ascend is a dark, mobile-first workout and body-tracking PWA for a single owner. It keeps training plans, active workouts, exercise history, body metrics, goals, nutrition, timers, and backups in one local SQLite database.

## Run on your phone (Android APK — no server needed)

Ascend can run completely standalone inside a native Android wrapper (Capacitor) with **no VPS or backend server**. Your SQLite database, progress photos, and daily rolling backups are stored natively on the phone, and rest timer notifications fire offline on the lock screen via Android local notifications.

### Install & auto-update `ascend.apk`

- **Download latest signed release (recommended):** Grab `ascend.apk` directly from [**GitHub Releases**](https://github.com/catinrage/ascend/releases/latest) (`https://github.com/catinrage/ascend/releases/latest/download/ascend.apk`) and open it on your Android phone.
- **Automated SemVer releases & in-app updates:** Every user-facing push to `main` automatically computes the next Semantic Version from Conventional Commits, updates `CHANGELOG.md`, builds a signed release APK (`ANDROID_KEYSTORE_*`), and publishes a GitHub Release. Installed Android apps automatically check GitHub Releases in the background (and under **More → Settings → About this install → App updates**), stream and verify the new APK's SHA-256 checksum, and launch Android's system package updater in-place without touching your on-device database.
- **Local Docker build (no Android Studio needed):**

```bash
pnpm mobile:apk:docker
adb install -r ascend.apk
```

- **Android Studio:**

```bash
pnpm mobile:sync
pnpm mobile:open
```

- **Serverless browser dev server (SQLite WASM + IndexedDB):**

```bash
pnpm mobile:dev
```

### Migrate off an existing VPS

1. On your VPS web app, open **More → Settings → Data → Full backup → Export** to download your JSON backup (includes all training history and progress photos).
2. Install `ascend.apk` on your phone, open **More → Settings → Data → Restore from backup**, and pick that JSON file.

> Note: AI settings (OpenRouter API key) are intentionally excluded from backups. In the mobile app, OpenRouter requests go directly from your phone (or through your phone's active VPN) — SOCKS5 proxy settings are not used.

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

Do not add `--volumes` unless you intentionally want to delete the persisted database. Keep remote deployments behind an authenticated reverse proxy or VPN and use HTTPS.

## App lock

Open **More → Settings → App lock** to choose four case-sensitive letters or digits. There is no default code. Use **Lock now** to lock immediately. Ascend also locks after 15 minutes without interaction. Enter the current code to change or remove it. Five failed attempts start a 30-second delay that increases with further failures.

On the web, the server checks sessions before allowing data access. The verifier lives in a separate `.lock.json` file next to the database. Restarting the server expires sessions. On Android the lock guards the app interface on that installation. The app lock does not encrypt the database, device storage or backup files. Store backups securely. Restoring a backup keeps the destination’s lock settings.

## Track habits

Open **More → Habits → New habit**. Choose **Build a habit** or **Avoid a habit**. Check in on **Today** or tap a date in **Streaks & history** to correct an earlier entry. Use **Manage** to install a template, rearrange habits, enable reminders or pause selected routines for a vacation.

- Use quantities, minutes, counts, ranges or task lists for measurable goals. Mini goals count as partial progress. Weekly targets count distinct days from Monday through Sunday.
- For avoidance, choose **Stayed clear** or **Had a slip**. Record the day's total slip count and an optional trigger. A slip ends the clean streak immediately. An unlogged scheduled day ends it at midnight without adding a slip. Tap a history date to correct either outcome.
- Automatic habits read completed workouts, warm-ups, weigh-ins, progress photos, protein or calories from Ascend. Calorie budgets settle after midnight and require a food log. Nutrition goals use the target in effect on the logged day.
- Scheduled completions add one to the streak. Off days, recovery and vacation days preserve it. Earn a freeze every seven completions and hold up to two. Use one on a missed day from history. Challenges count successful days toward a goal.
- Each completion earns 10 XP, a perfect day earns 15 extra, and seven consecutive perfect days earn 50 extra. Habit badges contribute to the existing level. Corrections recalculate rewards. **Insights** shows the last 12 weeks, recent patterns and a link to ask the configured assistant for suggestions.
- Android schedules the next 14 days of local alerts, refreshing when you open Ascend or change data. Web reminders use existing web push subscriptions and require the server to be running. Available notification buttons depend on the device. Open a habit’s options to snooze for 15, 30 or 60 minutes.

Each habit shows its current streak, best streak, total check-ins and percentage of scheduled days completed over the last 30 days, including today. Schedule edits apply from today forward. Archive a habit to pause it, then restore it from **Archived**. Habit history travels with your full backup.

### Android home screen

Open **Habits → Manage → Add to home screen**, or long-press an empty area on your home screen and choose **Widgets → Ascend Habits**. Resize vertically to see up to three habits. Tap the header to open all habits, or tap a row to check in. Unfinished habits appear first.

The widget refreshes when Ascend opens or saves changes. It keeps two weeks of upcoming dates on the device so it can roll forward while the app is closed. Open Ascend to refresh streaks. Enabling a passcode hides names and progress on the widget, even while Ascend is unlocked.

## Back up data

Use **More → Settings → Data → Export Ascend Backup** for a portable JSON backup. Keep a recent export before upgrades or restoring older data.

Ascend also saves the same backup on its own once a day, in a `backups` folder next to the database (inside the `ascend-data` volume), and keeps the last 14. Download one from **More → Settings → Data → Automatic backups** and restore it with **Restore from backup**. Set `BACKUP_DIR` to save them elsewhere (for example a mounted NAS folder), `BACKUP_KEEP` to keep a different number, or `BACKUP_AUTOMATIC=off` to stop them.

For a host-level backup, copy the SQLite database from the Docker volume while the container is stopped, or snapshot the complete `ascend-data` volume with your normal backup tooling.

## Lock-screen rest alerts

**More → Settings → Workout → Lock-screen alerts** sends a notification when a rest ends, even with the phone locked. It uses web push, so Ascend must be served over HTTPS (your reverse proxy), and on iPhone it must be opened from the home screen. The signing keys are created on first use and stored in the database. Push services ask for a sender contact; set `PUSH_CONTACT` to a `mailto:` or `https:` address of your own if you like.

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
