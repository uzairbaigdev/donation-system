# Donation Manager database guide

## Landing page illustration data

Run `npm run migrate:landing-demo-data` for existing databases. It creates or
refreshes six explicitly illustrative city metrics in
`landing_demo_collection_metrics`. The landing-page chart reads only this
demo-only table; these figures are not real donation records and are never
included in collection reporting.

## Public leaderboard demo data

Run `npm run migrate:public-leaderboard-demo` for existing databases. It creates
or refreshes six clearly illustrative partner rankings in
`public_leaderboard_demo_metrics`. The public leaderboard combines these
demo-only metrics with verified real partner totals. The demo rows are
separate from partners, boxes, and collections and must never be used for
operational reporting.

## Enforced Rider state transitions

Existing databases run `npm run migrate:rider-workflow-guards` after the workflow
and notification migrations. Fresh `schema.sql` includes the same guards.
Scheduled collections cannot jump to completion or insert real cash without an
assigned task at counting stage, denomination counts matching the amount, and a
field visit before task completion. Notification reads cannot complete tasks.

`recover-invalid-rider-tasks.mts` is a narrowly scoped maintenance tool for
Rider-reported departure-side-effect records. It defaults to a rolled-back dry
run. It refuses counted, linked, reviewed or settled collections. Applying it
retains the original row and amount as Voided, preserves full before/after audit,
and restores the task. Voided amounts are excluded from operational totals.

## Rider notifications

Run `npm run migrate:rider-notifications` for an existing database. Task rows
store `notification_read_at` and `notification_created_at`; new assignments
default to unread. Existing task assignment timestamps remain unknown rather
than being invented. The Rider-scoped notification API returns open tasks only,
and opening the bell saves read status for that authenticated Rider's tasks.

## City-wide Rider assignment

Run `npm run migrate:rider-city-scope` on an existing database when deploying
city-wide Rider assignment. Riders are linked to their city only and can receive
work from any area or branch in that city. The migration clears Rider area and
branch membership rows and sets their display zone to `Citywide`. It preserves
Rider accounts, tasks, box ownership, collections, cash records, and audit
history. Fresh databases use the same default in `schema.sql`.

## Rider collection workflow

Run `npm run migrate:rider-workflow` against an existing database before deploying
the Rider workflow. New databases get the same fields from `schema.sql`.
The migration is additive and repeatable; historical tasks keep their status and
do not receive invented departure/arrival timestamps.

Collection tasks advance through assigned → departed → arrived → counting →
submitted. `rider_tasks.workflow_events` stores server timestamps and visit notes.
Rider submissions accept denomination quantities rather than a manually entered
amount. The server calculates coins, notes and total, and atomically saves the
collection, cash breakdown, field log, completed task and audit entry. The unique
`collections.rider_task_id` index prevents duplicate collection records per task.
Handover and deposit start as Pending; submitting a collection does not confirm
that cash was received or deposited.

This folder contains a readable PostgreSQL schema and local demo data. These
scripts are for development only; do not load the demo credentials or seed into
production.

## What each table is for

Riders are created by a City Admin inside that Admin's city and receive one
active branch and one active area served by that branch. The branch is stored
on `team_members.branch_id`; the Rider-to-area relation is stored in
`rider_area_assignments`. `riders.assigned_area` and `riders."assigned-branch"`
mirror those saved assignments for convenient table viewing. The legacy
`riders.assigned_zone` field is kept for compatibility and defaults to
`Unassigned`; it is not the Rider assignment.
Inquiry Officers use the `inquiry_officer` role and their City Admin controlled
area links are stored in `inquiry_area_assignments`.

| Table                    | Simple purpose                                                                                                                                                                                                                 | Key columns to recognize                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `roles`                  | Defines app permission roles, including City Admin, Branch Admin, Inquiry Officer, and Rider.                                                                                                                                  | `role_id`, `role_key`, `display_name`                                                                                                    |
| `team_members`           | Stores people and login accounts. Rider city and branch assignments are stored on this account row. Deleted accounts retain their row and references with `deleted_at` set. | `team_id`, `full_name`, `email`, `phone`, `city_id`, `branch_id`, `role_id`, `identity_type`, `account_status`, `password_hash`, `deleted_at` |
| `cities`                 | One shared list of cities used by the other records.                                                                                                                                                                           | `city_id`, `city_name`, `province`                                                                                                       |
| `branches`               | Branches within a city.                                                                                                                                                                                                        | `branch_id`, `city_id`, `branch_name`, `status`                                                                                         |
| `managed_areas`          | Active city areas and their primary branch.                                                                                                                                                                                    | `area_id`, `city_id`, `branch_id`, `area_name`, `status`                                                                                |
| `area_branch_assignments` | Additional branches serving a managed area.                                                                                                                                                                                     | `area_id`, `city_id`, `branch_id`                                                                                                        |
| `rider_area_assignments` | Assigns a Rider to an active area in their city.                                                                                                                                                                                | `rider_id`, `area_id`, `city_id`, `assigned_by_team_id`                                                                                |
| `partners`               | Organizations or locations that host/support donation boxes.                                                                                                                                                                   | `partner_id`, `partner_name`, `city_id`, `contact_person`, `email`, `partnership_status`                                                 |
| `riders`                 | Rider-only employment details and a readable copy of the assigned area and branch; the rider's name and contact details live in `team_members`.                                                                                       | `rider_id`, `team_id`, `employment_status`, `assigned_area`, `assigned-branch`, legacy `assigned_zone` (defaults to `Unassigned`)           |
| `donation_boxes`         | Register of boxes, their locations, custodian, partner, assigned rider, and current status.                                                                                                                                    | `box_id`, `qr_code`, `city_id`, `custodian_team_id`, `partner_id`, `assigned_rider_id`, `box_status`                                     |
| `collections`            | Main record of money collected from a box, with verification and cash handover/deposit details.                                                                                                                                | `collection_id`, `box_id`, `rider_id`, `collection_date`, `collection_amount_pkr`, `collection_status`, `recorded_by_team_id`            |
| `rider_tasks`            | Work assigned to a rider for a box on a date.                                                                                                                                                                                  | `task_id`, `rider_id`, `box_id`, `task_date`, `task_type`, `task_status`                                                                 |
| `field_collection_logs`  | Detailed record of a rider's field visit, cash count, box condition, and verification.                                                                                                                                         | `field_collection_id`, `task_id`, `box_id`, `rider_id`, `collection_date`, `total_cash_counted_pkr`, `collection_status`                 |
| `cash_handover_deposits` | Tracks cash moving from a rider to a receiver and then to a bank/deposit.                                                                                                                                                      | `handover_id`, `from_rider_id`, `received_by_team_id`, `amount_declared_pkr`, `amount_received_pkr`, `handover_status`, `deposit_status` |
| `box_inspections`        | Inspection snapshots for box condition, lock, seal, safety, and follow-up.                                                                                                                                                     | `inspection_id`, `box_id`, `inspected_by_team_id`, `inspection_date`, `box_condition`, `follow_up_required`                              |
| `box_status_history`     | Audit trail of each box status change.                                                                                                                                                                                         | `history_id`, `box_id`, `previous_status`, `new_status`, `changed_by_team_id`, `changed_on`                                              |
| `security_incidents`     | Reports damage, tampering, theft, or other box/security incidents.                                                                                                                                                             | `incident_id`, `box_id`, `reported_by_team_id`, `incident_date`, `severity`, `incident_status`                                           |
| `operational_costs`      | Monthly operating expenses for a city.                                                                                                                                                                                         | `cost_record_id`, `city_id`, `month`, `cost_category`, `cost_amount_pkr`                                                                 |
| `branch_operational_costs` | Operating expenses recorded directly against a branch; city-level amounts are never allocated automatically.                                                     | `cost_record_id`, `city_id`, `branch_id`, `month`, `cost_category`, `cost_amount_pkr`, `recorded_by_team_id` |

The key columns above are a quick guide, not the complete column list. For
example, `collections` and `field_collection_logs` also have cash breakdown,
seal, witness, handover, deposit, and notes columns.

## Demo sign-in credentials

All mock login accounts share this local-only password: **`DemoOnly@123`**.
Each account has a different salted scrypt hash in PostgreSQL; the plaintext
password is not stored in the seed SQL or database.

| Role         | Email 1                       | Email 2                       | Password       |
| ------------ | ----------------------------- | ----------------------------- | -------------- |
| Super Admin  | `user0089@demo.sadqabox.test` | `user0213@demo.sadqabox.test` | `DemoOnly@123` |
| City Admin   | `user0007@demo.sadqabox.test` | `user0011@demo.sadqabox.test` | `DemoOnly@123` |
| Branch Admin | `user0013@demo.sadqabox.test` | `user0039@demo.sadqabox.test` | `DemoOnly@123` |
| Rider        | `user0015@demo.sadqabox.test` | `user0021@demo.sadqabox.test` | `DemoOnly@123` |

These are seeded database identities. Sign-in checks their active status and
password hash in `team_members`, then reads the role from `roles`. Inactive mock Rider
accounts cannot sign in. Super Admin can create additional City Admin accounts
from the dashboard; those accounts are saved in `team_members` with the City Admin role.

Dashboard operational screens read cities, team members, partners, riders, boxes,
collections, tasks, handovers, inspections, incidents, and costs from these
PostgreSQL tables. KPI definitions, the field dictionary, and research notes
remain documentation in the project data files because they are not operational
database tables.

## Apply scripts

### Canonical account table: `team_members`

Existing installations with a physical `users` table should run
`node scripts/migrate-team-members.mjs` (or `migrate_team_members.sql`). This
transaction renames the original table without copying accounts or creating a
`users` alias. The runner verifies every account field, physical table identity,
foreign-key references and report totals before committing, and checks that the
migration is repeatable. Conflicting account tables stop the migration.
Legacy `user_id`/`*_user_id` columns are renamed to `team_id`/`*_team_id`, and
the generated account row key is `team_record_id`. Identifier values are retained.

The canonical primary reference is `team_id` on team_members and related
tables, including Riders and financial/audit records. Existing session account
IDs, passwords and permission scopes remain valid. All runtime SQL, fresh
schema, seeds and maintenance scripts use `team_members`. Prior reverse-name
and compatibility-view migrations have been retired.

Verify against a running local server with
`node scripts/verify-account-schema.mjs http://127.0.0.1:3000`.

Run these files in order against a development database:

1. `schema.sql`
2. `seed_demo.sql`
3. `migrate_monthly_reports.sql`
4. `migrate_report_uploads.sql`
5. `migrate_copilot.sql`
6. `migrate_app_admins.sql` (only when moving legacy accounts; safely does nothing if `app_admins` is absent)
7. `migrate_team_account_deletion.sql` (required on an existing database before using account deletion)
8. `migrate_activity_audit_log.sql` (required for rider task updates, collection submission, and collection review)
9. `migrate_inquiry_officer_areas.sql` (required for managed areas and Inquiry Officer assignments)
10. `migrate_rider_single_type.sql` (required on existing databases to remove the obsolete Rider subtype column)
11. `migrate_multi_branch_team_assignments.sql` (required for assigning Riders and Branch Admins to multiple branches)
12. `migrate_area_branch_assignments.sql` (required for multiple branches to be linked to managed areas and Inquiry Officer branch creation)
13. `migrate_inquiry_route_planner.sql` (required to assign ordered map routes to Inquiry Officers and link route stops to Rider tasks)
14. `migrate_branch_operational_costs.sql` (required for the Super Admin branch cost and net contribution comparison)

The current fresh schema already includes the account-deletion and activity-audit
columns/tables. The two migrations remain repeatable for older installations.
Fresh installs include the managed-area and officer-area assignment tables in
`schema.sql`; existing installations should apply `migrate_inquiry_officer_areas.sql`
before deploying the updated team-account screens (`npm run migrate:inquiry-areas`). Existing Riders are retained
as Riders; City Admins can assign multiple active areas to Inquiry Officers from Team Accounts.
Existing installations should apply `migrate_rider_single_type.sql` before deploying
the single Rider role (`npm run migrate:rider-single-type`).
Existing installations should also apply `migrate_multi_branch_team_assignments.sql`
before deploying multi-branch Rider and Branch Admin account creation
(`npm run migrate:multi-branch-team-assignments`).
Existing installations should apply `migrate_area_branch_assignments.sql`
before enabling Inquiry Officer branch creation (`npm run migrate:area-branches`).
Existing installations should apply `migrate_inquiry_route_planner.sql`
(`npm run migrate:inquiry-route-planner`) before deploying Inquiry Officer route planning.
Existing installations should apply `migrate_branch_operational_costs.sql`
(`npm run migrate:branch-operational-costs`) before opening the Super Admin branch finance page.
Apply `migrate_pakistan_geography_catalog.sql` and run
`npm run import:pakistan-geography` to load the city and named-area reference catalog.
The import is additive and repeatable: existing `cities` IDs and operational
`managed_areas` are retained. City Admins can activate a directory area by
creating it in Area Management; directory entries do not grant officer access
until assigned through the existing Inquiry Officer area workflow.

The bundled snapshot contains 79 curated urban cities and 3,953 named areas.
It is a community-maintained urban reference dataset, not a complete census
gazetteer or a list of Saylani service points. Dataset provenance, attribution,
and license terms are in `database/data/PAKISTAN_GEOGRAPHY_ATTRIBUTION.md` and
`database/data/PAKISTAN_GEOGRAPHY_LICENSE-DATA.txt`.
Monthly report pages need the report tables even before report data is imported.
To load authoritative workbook data, follow [REAL_DATA.md](../REAL_DATA.md).
For local interface preview only, `npm run import:demo-reports` aggregates
verified seeded collections and costs explicitly marked illustrative. Report
pages display a demo warning, and the importer refuses to run outside the
`sadqa_manager` development database or when actual report rows exist.

The scripts are additive and repeatable. They preserve the existing numeric
`team_members.team_record_id`, do not delete the legacy `app_admins` table or existing rows, and
use a unique text `team_members.team_id` for the mock IDs referenced by source data.
The migration copies the existing legacy accounts into `team_members`; keep the
legacy table until the new login flow is verified.

## Expected row counts

Counts below are for a fresh demo seed plus the two legacy `app_admins` rows
that existed in the connected development database when migration was applied.

| Table                    |                                        Rows |
| ------------------------ | ------------------------------------------: |
| `roles`                  |                                           4 |
| `team_members`           | 250 mock + 2 migrated legacy accounts = 252 |
| `cities`                 |                                           5 |
| `partners`               |                                           9 |
| `riders`                 |                                          45 |
| `donation_boxes`         |                                         572 |
| `collections`            |                                       1,600 |
| `rider_tasks`            |                                         300 |
| `field_collection_logs`  |                                         250 |
| `cash_handover_deposits` |                                         100 |
| `box_inspections`        |                                         120 |
| `box_status_history`     |                                         150 |
| `security_incidents`     |                                          30 |
| `operational_costs`      |                                          15 |

The mock people include 65 login accounts (2 Super Admin, 8 City Admin, 10 Branch Admin, 45 Rider)
and 185 Field Staff/Partner identities. The latter have no
role or password hash and are kept because operational records refer to them.

node -e 'const {scrypt,randomBytes}=require("node:crypto"); const p=process.argv[1]; const s=randomBytes(16).toString("base64url"); scrypt(p,s,64,(e,k)=>{if(e)throw e; console.log(`${s}.${Buffer.from(k).toString("base64url")}`)})' 'USMAN12345'

To Generate Password in Hash
