# IndexedDB

How the application stores its data in the browser: the database, the stores, the
rules that keep the data and its audit record consistent, the configuration seed, the
schema versions and what happens when the storage fails.

The stores and the fields of their records are listed in
[database-schema.md](database-schema.md).

## 1. The database

| Item           | Value                                                                                                                                                                            |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database name  | `SBDMA-LabCalibration`                                                                                                                                                           |
| Library        | Dexie 4 (`dexie`, `dexie-react-hooks`)                                                                                                                                           |
| Schema version | 2 (`DB_SCHEMA_VERSION`)                                                                                                                                                          |
| Seed version   | 3 (`SEED_VERSION`)                                                                                                                                                               |
| Stores         | 19                                                                                                                                                                               |
| Location       | IndexedDB of the browser profile of the workstation; the origin is the address the application is opened from (the deployed site, or `http://localhost:4173` on the workstation) |

One Dexie instance (`src/core/db/database.ts`, exported as `db`) is shared by every
repository. No other code opens the database.

There is no server: the database exists only in the browser of the workstation. It is
included in full in a backup file (see [backup-restore.md](backup-restore.md)).

## 2. Stores

| Group           | Stores                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Laboratory data | `devices`, `calibration_sessions`, `calibration_tests`, `raw_readings`, `calculated_results`, `calibration_graphs`, `approval_records`, `reference_equipment` |
| Configuration   | `acceptance_criteria`, `reference_documents`, `calibration_methods`, `application_settings`                                                                   |
| Identity        | `users`, `roles`, `permissions`                                                                                                                               |
| Traceability    | `audit_events`, `database_migrations`, `backup_records`                                                                                                       |
| Files           | `attachments`                                                                                                                                                 |

The tables are normalized: a session owns tests, a test owns readings, results and
graphs, and every child record carries `sessionId` so that a whole session can be read
with indexed queries. Only the fields that are searched or sorted on are indexed; the
complete record is the value.

`attachments` stores the binary content of a file (an `ArrayBuffer`) inside IndexedDB
so that the application keeps working without a network. A file is limited to 50 MB
and must be a PDF.

## 3. Opening, seeding and migrations

`DatabaseGate` (`src/app/providers/DatabaseGate.tsx`) runs before any feature is
rendered:

1. `db.open()`;
2. `ensureSeeded()`;
3. `ensureMigrationsRecorded()`.

Nothing is shown until all three succeed, so no page can read from a half-initialized
store. If one of them fails, the error screen is shown with a "retry" button that
runs the three steps again.

### 3.1 Configuration seed

`ensureSeeded()` (`src/core/db/seed.ts`) runs in one transaction over the settings,
permissions, roles, users, documents, methods, criteria and audit tables. The seed
adds configuration only — 3 users, 3 roles, 20 permissions, 14 acceptance criteria,
the reference documents and the calibration methods. **It never creates laboratory
data**: there are no devices, sessions, readings or results in a fresh installation.

The applied seed version is stored in `application_settings` under `seedVersion`. The
seed is idempotent: it does nothing when the stored version is the current one. When
the version is raised, it refreshes only what the laboratory has not touched:

| Record              | On a fresh installation                                         | When the seed version is raised                                                                                                                   |
| ------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permissions, roles  | written                                                         | rewritten (code-owned)                                                                                                                            |
| Users               | added                                                           | only missing profiles are added; a renamed or deactivated profile is kept                                                                         |
| Reference documents | added                                                           | descriptive fields refreshed; an attached file is preserved                                                                                       |
| Methods             | added                                                           | only missing methods are added                                                                                                                    |
| Acceptance criteria | added (a criterion whose code already exists is not duplicated) | an untouched seed criterion (revision 1, not superseded, pending or not configured) is corrected; an approved or revised criterion is never reset |

The seed writes one audit event with action `SEED`.

### 3.2 Schema versions

Dexie applies schema upgrades itself. The `database_migrations` store is a log of the
versions that were applied, with the application version and the time, shown in
Settings → About.

| Version | Name                       | Change                                                                                                                                                                                                                                                             |
| ------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1       | Initial schema             | The 19 stores                                                                                                                                                                                                                                                      |
| 2       | Review and approval fields | Adds the overall reasons, the raw-data archive location, the attachment references and the reviewer of a session, and the decision reasons of a test. No index changed; existing records received the defaults of the new fields; no laboratory value was touched. |

A future version must keep the existing stores and indexes, add its changes in a new
`this.version(n).upgrade(...)` block, describe it in `MIGRATION_CATALOG`
(`src/domain/migrations/migrationsService.ts`) and raise `DB_SCHEMA_VERSION`.

A backup file that was written by a newer schema version is refused on restore.

## 4. Transactions

Every write that touches more than one table runs inside `db.transaction(...)`, and
the audit event of the change is written in the same transaction. A data change and
its audit record are therefore committed together or not at all. Examples:

| Operation                       | Tables in the transaction                                                |
| ------------------------------- | ------------------------------------------------------------------------ |
| Save raw data                   | sessions, tests, raw readings, results, graphs, audit                    |
| Run calibration                 | sessions, tests, raw readings, results, graphs, criteria, devices, audit |
| Submit, review, approve, reject | sessions, tests, approval records, devices, audit                        |
| Create or update a device       | devices, audit                                                           |
| Restore a backup                | all 19 stores, audit                                                     |

A transaction that fails in the middle rolls back completely: a calculation that
cannot be stored leaves no partial results, and a restore that fails leaves the
database as it was. This is proven by the unit tests in
`src/domain/calibration/storageFailures.test.ts` and by `e2e/resilience.e2e.ts`.

## 5. Reactive reads

The pages do not load data into local state. They use `useLiveQuery` from
`dexie-react-hooks`, which re-runs the query whenever IndexedDB changes. A hook
returns `undefined` while it is loading, so a page can show a loading state instead
of an empty table. The consequences:

- a change made on one page is visible on every other page without a refresh;
- a change made by a restore or by another tab is picked up as well;
- there is no cache to invalidate, and no stale list after a delete.

`useLiveQuery` observes the stores that the query reads. The audit history page reads
the `audit_events` table and filters in memory; it stays responsive with 20,000 events
(about 170 ms to display the table).

## 6. Identifiers and time

- Identifiers are UUID v4 values generated in the browser (`newId()`), or stable seed
  identifiers (`user-engineer`, `HPLC-01-FLOW-ABS-DEV`, …).
- Child records have deterministic identifiers so that a recalculation replaces them
  exactly: a raw reading is `<testRecordId>::<rowKey>`, a result is
  `<testRecordId>::<parameterKey>::<scopeKey>`, a graph is
  `<testRecordId>::<graphKey>`.
- `calibrationId` (`CAL-2026-0001`) is unique and is the identifier used in reports
  and certificates.
- Timestamps are ISO-8601 in UTC, produced by `nowIso()`. Dates entered by the user
  are calendar dates `YYYY-MM-DD`.

## 7. Storage limits and failures

IndexedDB is limited by the quota that the browser grants to the origin. Settings →
Storage shows the usage and the quota (`navigator.storage.estimate()`).

- **Quota exceeded.** A write that exceeds the quota fails and the transaction rolls
  back; the user sees an error notice and the previous state is kept. The next save
  succeeds once space is available. Proven by `e2e/resilience.e2e.ts`.
- **Database blocked or unavailable.** If the database cannot be opened (private
  browsing, a blocked upgrade because another tab holds an older version, a corrupted
  store), the error screen explains it and offers a retry.
- **Large files.** An attachment is limited to 50 MB and a backup file to 256 MB, so
  that a single file cannot exhaust the memory of the workstation.
- **Deleting the database** removes every record. The test helper `resetDatabase()`
  empties every table for the same effect; there is no such action in the user
  interface. A replacement is made through a backup restore in REPLACE mode, which is
  recorded in the audit trail.

## 8. Tests

| Suite            | File                                             | What it proves                                                                        |
| ---------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Database         | `src/core/db/database.test.ts`                   | schema, indexes, unique `calibrationId`, rollback of a failed multi-table transaction |
| Seed             | `src/domain/criteria/seed.test.ts`               | idempotence, no laboratory data, upgrade behaviour, protection of touched records     |
| Storage failures | `src/domain/calibration/storageFailures.test.ts` | quota failure, rollback, tampered and invalid backups                                 |
| Backup           | `src/domain/backup/*.test.ts`                    | hash verification, `__proto__` rejection, size limit                                  |
| End to end       | `e2e/offline.e2e.ts`, `e2e/resilience.e2e.ts`    | offline reload, quota notice and recovery, restore modes                              |
