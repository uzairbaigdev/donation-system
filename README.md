<<<<<<< HEAD
# Donation Manager

**Current data mode:** monthly reports use imported source workbooks for their
reported history and verified, non-demo Rider collections for the current
month's Branch total. The live month starts at zero on the 1st and updates after
verification. Read [REAL_DATA.md](REAL_DATA.md) for reconciliation, import rules,
city scoping and operational reporting details.
=======
# Saylani Donation Manager

**Current data mode:** the main dashboards now use the supplied real monthly
donation and expense workbook. Read [REAL_DATA.md](REAL_DATA.md) for its meaning,
source reconciliation, safe import commands, city scoping and operational routes.
Older demo setup and historical limits below do not describe the current reporting views.
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd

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

1. Open Terminal in the project folder.
2. Install the project packages:

   ```bash
   npm install
   ```

3. Make a local settings file:

   ```bash
   cp .env.example .env.local
   ```

4. Open `.env.local`. Set `DATABASE_URL` to your PostgreSQL connection URL. Set `AUTH_SECRET` to a long random value. On Mac, you can make one with:

   ```bash
   openssl rand -base64 32
   ```

   Copy the generated value into `AUTH_SECRET`. Keep `.env.local` private. Do not commit it or send its values in chat.

5. Set up a **development** database as described below.
6. Start the app:

   ```bash
   npm run dev
   ```

7. Open [http://localhost:3000](http://localhost:3000).

<<<<<<< HEAD
The database check is at [http://localhost:3000/api/health/database](http://localhost:3000/api/health/database). It should return `{"status":"connected"}` when using this project's local API routes.

To route the web app's `/api/*` requests through the shared API service, set
`API_BASE_URL` in `.env.local` to the API origin. In Vercel, add the same
variable to the web project's environment and redeploy. Requests keep the web
host in the browser; this setting does not configure the separate Rider app.
The API project's `WEB_ALLOWED_ORIGINS` must also include the exact web origin
when the API is called directly from a browser. Calls through this web app's
same-origin proxy validate the browser origin and forward the API origin.
Keep `AUTH_SECRET` identical in the web and API deployments so signed sessions
can be verified. Leave the API's `SESSION_COOKIE_DOMAIN` unset when the web and
API use separate `vercel.app` domains.

Check the API service's `/api/health/database` endpoint before using the web
app: it must return `{"status":"connected"}`. At the time this configuration
was added, the supplied service returned HTTP 503 with
`{"status":"unavailable"}`, so database-backed web API calls will not work
until that deployment's database connection is restored.

## Rider app integration

This repository includes a Rider mobile app at `rider-mobile/mobile/` and a Manager backend copy at `backend/` with the native mobile authentication APIs. The root folder remains the main Manager web application. The Rider app calls the backend over HTTPS and does not connect directly to PostgreSQL.

For local mobile development:

1. Configure `backend/.env.local` from `backend/.env.example` with the development database URL and a unique `AUTH_SECRET`. Keep credentials out of mobile configuration and Git.
2. Set `rider-mobile/mobile/.env` with `EXPO_PUBLIC_API_URL`, using the backend's LAN URL for Expo Go or its deployed HTTPS origin.
3. Run `npm ci` in `backend/` and `rider-mobile/mobile/`.
4. Start the backend from `backend/` with `npm run dev`; start the app from `rider-mobile/mobile/` with `npx expo start --go --lan`.

The mobile login flow requires the additive migration `backend/database/migrate_mobile_sessions.sql`. It is not applied automatically. Apply it only to an approved development or staging database after verifying the target. Do not run the demo seed on production. Mobile login and Rider workflow acceptance still require a safe test account and target environment.

For an Android preview APK, configure the EAS production environment with `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_PRIVACY_POLICY_URL`, and `EXPO_PUBLIC_EAS_PROJECT_ID`, link the app to the owner's EAS project, then run `npx eas-cli build --platform android --profile preview` from `rider-mobile/mobile/`. A cloud build and EAS credentials are required. The app provides authenticated in-app task notifications; remote push delivery is not integrated.
=======
The database check is at [http://localhost:3000/api/health/database](http://localhost:3000/api/health/database). It should return `{"status":"connected"}`.

## Rider app integration

The companion Rider app is in `../saylani-rider-app`. It runs its own Node API and frontend, and shares the manager's PostgreSQL data so rider accounts, assigned tasks, collections, workflow updates, and box-condition reports stay in one source of truth. Its local `.env.local` uses a dedicated restricted database login; keep that file private and do not replace it with the manager's database-owner URL. Start its API with `npm run api` and its Vite frontend with `npm run dev` from the Rider app folder. Rider collection and workflow changes are written to the shared database and appear in the manager app's operational records.

For another environment, provision a restricted Rider database role on the same database used by this manager app, apply the Rider app's `ops/create-box-condition-table.sql` if the table is missing, and set the Rider service's `DATABASE_URL` to that role's connection URL. Set a unique `AUTH_SECRET` and the correct `WEB_ORIGINS` for that environment. Do not expose either database URL in browser code or commit `.env.local` files.
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd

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
- **Rider** uses `/dashboard/rider` and sees their own tasks and records.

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

## Current limits

- City Admin and Branch Admin operations are view-only. Editing, assigning, verifying, and reconciling operational records are not implemented yet.
- Riders can view their tasks and records but cannot update tasks or submit collections.
- Successful password sign-in and account create/delete need a separate acceptance test with safe test accounts.
- The public leaderboard is open to visitors. Review it before using real organization data.

## What Git should ignore

`.gitignore` excludes local secrets such as `.env.local`, dependency folders, build output, test reports, logs, local database files/backups, and operating-system/editor files. `.env.example` stays in Git because it contains placeholders, not real credentials. Keep source files such as SQL schemas and migrations tracked.
