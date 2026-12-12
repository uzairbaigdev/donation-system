# Donation Manager

**Current data mode:** monthly reports use imported source workbooks for their
reported history and verified, non-demo Rider collections for the current
month's Branch total. The live month starts at zero on the 1st and updates after
verification. Read [REAL_DATA.md](REAL_DATA.md) for reconciliation, import rules,
city scoping and operational reporting details.

This app helps a team manage donation boxes, collections, riders, partners, cash handovers, inspections, and incidents. The included sample data is for development only. It is not live financial information.

## What you need

- Node.js 20.9 or newer
- npm
- A PostgreSQL database (Neon is supported)

Check your versions:

```bash
node --version
npm --version
```

## Run the app on your computer

1. Open PowerShell or a terminal in this folder (the one containing this
   `package.json`).
2. Install the exact dependencies recorded in the lockfile:

   ```bash
   npm ci
   ```

3. Make a local settings file:

   ```bash
   Copy-Item .env.example .env.local
   ```

4. Open `.env.local`. Set `DATABASE_URL` to your PostgreSQL connection URL. Set `AUTH_SECRET` to a long random value. On Mac, you can make one with:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
   ```

   Copy the generated value into `AUTH_SECRET`. Keep `.env.local` private. Do not commit it or send its values in chat.

5. Set up a **development** database as described below.
6. Start the app:

   ```bash
   npm run dev
   ```

7. Open [http://localhost:3000](http://localhost:3000).

The database check is at [http://localhost:3000/api/health/database](http://localhost:3000/api/health/database). It should return `{"status":"connected"}` when using this project's local API routes. If `npm run dev` reports that `next` is not recognized, install dependencies with `npm ci` from this folder, then retry.

To proxy web app `/api/*` requests to the shared API service, set `API_BASE_URL`
to its origin in `.env.local` and in the web deployment environment. Leave it
blank to use this app's local API routes. The API deployment must be healthy
and configured with the web origin where required. Keep `AUTH_SECRET` the same
in both deployments so signed sessions can be verified. This setting does not
configure the Rider mobile app.

## Rider app integration

This repository includes a Rider mobile app at `rider-mobile/mobile/` and a Manager backend copy at `backend/` with the native mobile authentication APIs. The root folder remains the main Manager web application. The Rider app calls the backend over HTTPS and does not connect directly to PostgreSQL.

For local mobile development:

1. Configure `backend/.env.local` from `backend/.env.example` with the development database URL and a unique `AUTH_SECRET`. Keep credentials out of mobile configuration and Git.
2. Set `rider-mobile/mobile/.env` with `EXPO_PUBLIC_API_URL`, using the backend's LAN URL for Expo Go or its deployed HTTPS origin.
3. Run `npm ci` in `backend/` and `rider-mobile/mobile/`.
4. Start the backend from `backend/` with `npm run dev`; start the app from `rider-mobile/mobile/` with `npx expo start --go --lan`.

The mobile login flow requires the additive migration `backend/database/migrate_mobile_sessions.sql`. It is not applied automatically. Apply it only to an approved development or staging database after verifying the target. Do not run the demo seed on production. Mobile login and Rider workflow acceptance still require a safe test account and target environment.

For an Android preview APK, configure the EAS production environment with `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_PRIVACY_POLICY_URL`, and `EXPO_PUBLIC_EAS_PROJECT_ID`, link the app to the owner's EAS project, then run `npx eas-cli build --platform android --profile preview` from `rider-mobile/mobile/`. A cloud build and EAS credentials are required. The app provides authenticated in-app task notifications; remote push delivery is not integrated.

## Set up the database

In Neon, create or choose a development branch, then copy its connection URL into `.env.local`. Check the selected project, branch, and database before running SQL.

For a new development database, use Neon’s SQL Editor and run these files in order:

1. `database/schema.sql`
2. `database/seed_demo.sql`
3. `database/migrate_monthly_reports.sql`
4. `database/migrate_report_uploads.sql`
5. `database/migrate_copilot.sql`

The reporting and analytics pages require these migrations even when their
tables have no imported records yet. To populate monthly reports, follow the
authoritative workbook import steps in [REAL_DATA.md](REAL_DATA.md). The workbook
is not included in the repository, so report totals remain empty until it is
available and imported.

For a local seeded development database, `npm run import:demo-reports` can fill
the report views from verified sample collections and explicitly illustrative
costs. The pages label these aggregates as demo data; they are not real financial
reports. The command is restricted to the `sadqa_manager` development database
and refuses to run if actual report rows already exist.

Only if you are moving old accounts from an existing `app_admins` table, also run `database/migrate_app_admins.sql`.

For an older database that does not have `users.deleted_at`, run `database/migrate_team_account_deletion.sql`. A new database created from the current schema already has this column.

For an existing database, run `database/migrate_activity_audit_log.sql` before using rider task updates, collection submission, or collection review.

**Do not run the demo seed on production data.** The seed adds sample records and does not update records that already exist.

The demo sign-in accounts and their local-only password are documented in [database/README.md](database/README.md). Use them only in a development database.

## Roles and account management

- **Super Admin** uses `/dashboard`. It can create City Admin, Branch Admin, and Rider accounts, and remove those roles.
- **City Admin** uses `/dashboard/admin`. It can create or remove Branch Admin and Rider accounts in its assigned city.
- **Branch Admin** uses `/dashboard/manager`. It can create or remove Rider accounts in its assigned city.
- **Inquiry Officer** uses `/dashboard/inquiry`. It can view assigned area reports, create branches and Riders within assigned areas, and plan map-based Rider routes with ordered stops.
- **Rider** uses `/dashboard/rider` for assigned work, task updates, and
  collection submission.

The Inquiry Officer route planner builds ordered stop assignments and Google Maps directions links. It does not embed a map or require a Google Maps API key. To keep links compatible with mobile browsers, routes are split into legs with up to five stops, and consecutive legs share an endpoint.

Removing a team account takes two confirmations. It disables sign-in and keeps old collection and audit records. Super Admin accounts cannot be removed from Team Accounts. There is no dashboard option to create another Super Admin; an authorized owner must provision one through the database.

To reset an existing Super Admin password, run this in the project Terminal:

```bash
npm run reset:super-admin-password -- superadmin@example.com
```

Type a new password when prompted. The input stays hidden. The script updates the matching Super Admin in the same database the app uses. Sign in with the new password, not the generated hash.

## Check the project

Run lint and TypeScript checks:

```bash
npm run lint
npx tsc --noEmit
```

Build the production app:

```bash
npx next build --webpack
```

Run the smoke checks after a successful build:

```bash
npm run test:smoke -- http://127.0.0.1:3100
```

The smoke command starts and stops the local production app itself. It checks public pages, dashboard access rules for all four roles found in the database, collection and field-log API permissions, city limits, database health, invalid sign-in, and logout. It does not create or delete accounts. It does not test a successful password sign-in or account changes.

## Current scope and limitations

- Rider task and collection workflows are implemented in the Manager web app;
  the separate Expo client is in `rider-mobile/mobile/` and uses the Manager
  backend. See the Rider integration section for setup and migration needs.
- Database-backed pages require a reachable PostgreSQL database, the current
  schema, and any feature migrations listed in [database/README.md](database/README.md).
- Monthly history stays empty until the authoritative source workbook is
  provided and imported. See [REAL_DATA.md](REAL_DATA.md).
- The public leaderboard is accessible to visitors. Review its displayed data
  before using real organization information.

## What Git should ignore

`.gitignore` excludes local secrets such as `.env.local`, dependency folders, build output, test reports, logs, local database files/backups, and operating-system/editor files. `.env.example` stays in Git because it contains placeholders, not real credentials. Keep source files such as SQL schemas and migrations tracked.
