# Architecture

## Principles

1. **Offline first.** The browser is the only runtime. All laboratory data lives in IndexedDB
   through Dexie; the application never depends on a network request to work.
2. **Traceability over convenience.** A result is never stored without the exact criterion
   revision that produced it.
3. **Append-only history.** Criteria revisions, audit events and approval records are never
   updated or deleted by the application.
4. **Domain logic independent of the UI.** Everything under `src/domain` and `src/core` is plain
   TypeScript and is unit-tested without rendering a component.

## Layers

```
app/          composition: providers, router, layout, navigation
features/     pages and page-specific components and hooks
components/   reusable presentational components
domain/       entities, business rules, services, repositories, seeds
core/         configuration, database, services (clock, id, hash), hooks, i18n, utilities
```

Dependencies point downwards only: `features → components → domain → core`. A domain module
never imports from `features` or `app`.

## Data model

Dexie database `SBDMA-LabCalibration`, schema version 2, 19 stores. Version 2 adds no index:
the review fields (overall reasons, raw-data archive location, attachment references, reviewer,
decision reasons of a test) travel with the records and existing rows receive their defaults.

| Group           | Stores                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Laboratory data | `devices`, `calibration_sessions`, `calibration_tests`, `raw_readings`, `calculated_results`, `calibration_graphs`, `approval_records`, `reference_equipment` |
| Governance      | `acceptance_criteria`, `reference_documents`, `calibration_methods`, `audit_events`                                                                           |
| Identity        | `users`, `roles`, `permissions`                                                                                                                               |
| System          | `attachments`, `application_settings`, `database_migrations`, `backup_records`                                                                                |

The seed (`core/db/seed.ts`) writes configuration only: permissions, roles, three local
profiles, two reference documents, one draft method and 14 criteria. It is idempotent and
records a `SEED` audit event. No device, session, reading or result is ever seeded.

### Acceptance criteria

A criterion is identified by a stable `code` and a `revision`. Revisions are immutable; an edit
creates revision _n + 1_ and marks revision _n_ as `SUPERSEDED` with `effectiveTo` set. Every
calculated result stores a `CriterionSnapshot` (criterion id, code, revision, limit, source
document, page, method version, approval status), so later changes to a criterion cannot rewrite
a past decision.

### Calibration engine

`domain/calibration/engine` is plain TypeScript without database, clock, interface or charting
library. A test module (`modules/hplc01.ts` … `hplc09.ts`) declares its measurement structure
(rows, fixed and editable columns, input fields, calculated columns), validates the entered
data, calculates every value in `decimal.js` (precision 34; rounding is applied to display text
only), evaluates each parameter against the criteria it receives and returns serializable graph
specifications. Acceptance limits are never defined in a module: they come from the criteria
registry, and the criteria frozen at step 3 are used for a session.

`calibrationEngine.run` orchestrates validate → calculate → evaluate → persist for the nine
tests of a session. It stores `calculated_results` and `calibration_graphs` with the criterion
snapshot, engine version, formula version and method revision, keeps a blocked test
`NOT_EXECUTED` with its reasons, and completes workflow steps 4–8 only when all nine tests were
calculated. The interface never calculates or decides: it reads and writes through
`dataEntryService` and `calibrationEngine`, and draws the stored graph specifications with
ECharts.

## State and data access

- **Dexie `useLiveQuery`** for reactive reads in pages.
- **React context** for cross-cutting state: `AppPreferencesProvider` (language, theme),
  `DatabaseGate` (blocks rendering until the database is open and seeded), `LocalUserProvider`
  (active local profile and the `ActorContext` passed to every audited service call).
- **localStorage** only for device-local UI preferences (language, theme, sidebar state, active
  profile id). No laboratory data is kept in localStorage.

## Services and auditing

Domain services (`criteriaService`, `referenceDocumentsService`, `methodsService`,
`identityService`, `attachmentsService`, `devicesService`, `referenceEquipmentService`,
`sessionsService`, `dataEntryService`, `calibrationEngine`, `approvalService`) validate input
with Zod, check permissions through
`requirePermission`, write inside a Dexie transaction and record an audit event in the same
transaction. File reading and hashing happen before the transaction opens, because an IndexedDB
transaction commits as soon as the code awaits a non-database operation.

Audit events are append-only: the repository exposes `recordAuditEvent` and `listAuditEvents`
only. Each event stores the acting profile, role, action, entity, entity id, previous value, new
value, reason, session id, application version and timestamp.

## Internationalisation

`i18next` with two complete dictionaries (`src/locales/en`, `src/locales/ar`). English is the
default language. Switching to Arabic sets `lang="ar"` and `dir="rtl"` on the document, loads
the Arabic dayjs locale and switches the Ant Design locale. A test verifies that both
dictionaries define the same keys and that every literal key used in the source exists.

## Theming and layout

Design tokens live in `src/theme/tokens.ts`; `createAppTheme` builds the Ant Design theme for
light and dark modes. The official header (`components/branding/OfficialHeader`) has a compact
variant for the application chrome and a full letterhead variant (container queries) used later
by reports and certificates.

### Calibration workflow

A session carries its own copy of the eleven workflow steps
(`domain/calibration/workflow.ts`): instrument verification, environmental verification, test
selection, data entry, run calibration, mathematical calculations, statistical analysis, graph
generation, technical review, manager approval and certificate generation. Each step records
who completed it, when and with which note. Confirming step 3 freezes the acceptance-criteria
revisions in force on the nine test records, so later criterion changes cannot alter what was
applied to the session. Steps 4–8 (data entry, run, calculations, statistics, graphs) are
produced by the workspace of the session and completed by one calculation run. Steps 9 and 10
(technical review, manager approval) are implemented by `approvalService`; step 11 (certificate)
belongs to a later stage and is displayed as scheduled. The application never shows a control
that does not work.

### Review and approval

`approvalService` owns the transitions of the approval workflow. The engineer submits a
calculated calibration (`session:submit`); the department manager performs the technical
review (`session:review`) and then approves (`session:approve`), rejects (`session:reject`) or
requests a correction (`session:request-correction`). Every transition runs in one Dexie
transaction that writes the session, the test records, the approval record, the instrument
status and the audit event together.

The rules are enforced in the service, not in the interface:

- an incomplete calibration is never submitted and never approved;
- an approval requires a completed technical review and an overall result of PASS or FAIL; an
  overall PENDING_REVIEW can only be rejected or returned for a correction, so a pending
  criterion or an unverified compatibility can never produce an official PASS;
- a rejection and a correction request require a reason;
- an approved session is locked: it is no longer editable, calculable or cancellable, and the
  previous approved calibration of the instrument becomes `SUPERSEDED`;
- a correction reopens steps 9 and 10; the resubmission increments the session revision and
  adds new approval records. `approval_records` is append-only.

The results dashboard (`features/approval/SessionResultsDashboard`) reads the stored
calculation only: overall status and reasons, the nine test cards with their decision, key
values with their acceptance limits, graph previews, remarks and the complete record of each
test. The Approval Center lists the sessions of the workflow by state.

## Routing

`HashRouter` keeps every URL valid on static hosting without rewrite rules. Each route is
wrapped in an error boundary. Modules that belong to a later stage render a planned-module
screen that states the stage in which they are delivered. A calibration session is opened at
`#/calibration-records/:sessionId`.

## Testing

- Unit tests for domain services, seeds and validators.
- Component tests with Testing Library in jsdom.
- `fake-indexeddb` provides IndexedDB in tests; `src/test/database.ts` resets and reseeds the
  database before each test.
- End-to-end tests with Playwright are added in stage 6.

## Build and deployment

Vite builds a static site with relative paths (`base: './'`). Vendor libraries are split into
separate chunks (`react`, `antd`, `data`, `i18n`, `charts`) so application changes do not
invalidate the
cached UI library. GitHub Actions validates and deploys to GitHub Pages.
