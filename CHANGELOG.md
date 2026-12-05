# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.6.0] - 2026-12-04

### Added

- **End-to-end tests (Playwright, Chromium, production build).** 34 tests in seven files:
  the complete sixteen-step scenario from an empty database to a downloaded certificate and
  back after a restart (`calibration.e2e.ts`); missing, impossible and zero-denominator values
  (`validation.e2e.ts`); a full storage and unusable backup files (`resilience.e2e.ts`); a
  refresh and a network outage (`offline.e2e.ts`); the phone layout (`mobile.e2e.ts`); the
  Content Security Policy, the bundle and the attachments (`security.e2e.ts`); and the
  accessibility scans (`accessibility.e2e.ts`). The fixtures shared by every file fail a test
  on a Content Security Policy violation and on a request to another origin.
- **Independent verification of the engine.** 40 formula vectors computed in Python with the
  `decimal` module are compared with the engine to 1 × 10⁻²⁸
  (`engine/formulaVectors.test.ts`). New tests cover the database schema, the indexes, the
  unique calibration identifier and the rollback of a failed transaction
  (`core/db/database.test.ts`), and the failure paths of the storage: quota failure, tampered
  and invalid backups, `__proto__` rejection (`domain/calibration/storageFailures.test.ts`).
- **Content Security Policy.** The production build carries the policy
  `default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self'; style-src 'self'
'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data:
blob:; frame-src 'self' blob:; worker-src 'self'; manifest-src 'self'; form-action 'self'` in
  its `index.html`, written by the build from `core/config/contentSecurityPolicy.ts`. The
  development server is left without it.
- **Reduced motion.** A `prefers-reduced-motion` block in the global stylesheet, with a test.
- **Documentation with the required file names.** `docs/architecture.md`,
  `docs/database-schema.md`, `docs/calibration-engine.md`, `docs/calibration-methods.md`,
  `docs/indexeddb.md`, `docs/pwa.md`, `docs/security.md`, `docs/audit-trail.md`,
  `docs/backup-restore.md`, `docs/pdf-certificates.md`, `docs/testing.md`,
  `docs/deployment.md`, plus `docs/performance.md`, `docs/accessibility.md`,
  `docs/implementation-plan.md`, `docs/acceptance-criteria-governance.md` and
  `docs/requirements-and-ambiguity-register.md`. The calibration methods and the database
  schema are generated from the engine modules and the TypeScript types.
- **Quality.** 15 unit tests for the new security rules (service worker caches, attachments,
  backup file). 395 unit and integration tests and 34 end-to-end tests in total.

### Fixed

- The documentation no longer claims that a PDF export can be cancelled: the export shows its
  progress, and it is discarded when the operator leaves the page.
- A unit test of the CSV export split every line on commas, so it failed whenever the result it
  checked had a formula that contains a comma (the Pearson coefficient). It now reads the quoted
  cells and looks the row up by test, parameter and scope. The interface tests of the reports,
  of the approval workflow and of the application no longer depend on the order in which the
  tests run. The test helper `resetDatabase()` empties the tables instead of closing the
  database, so a query started by a mounted component can no longer fail while the store is
  being replaced.

### Changed

- **Documentation generator.** `npm run docs:generate` now writes
  `docs/calibration-methods.md` (inputs, raw-reading table, every calculated value with its
  formula, graphs and seeded criteria for the nine tests), `docs/database-schema.md` (stores,
  keys, indexes and the fields of every record, read from the TypeScript types) and
  `docs/requirements-and-ambiguity-register.md`. The former numbered documents were renamed.
- **Accessibility.** The contrast of the secondary text, the warning colour and the status
  tags was raised in both themes; every form control has a label; icon-only buttons have an
  accessible name; the accessible name of a control contains its visible text; the ARIA
  problems of the component library (required select, date-picker header buttons, tab list
  with an overflow button) are repaired by `ThirdPartyAriaFix`. The last audit found no
  violation in 50 light-theme scans, 26 dark-theme scans and 17 phone scans.
- The navigation and the roadmap report stage 6 as the delivered stage; the application
  version is 0.6.0.

### Security

- An attached file is accepted only when its first five bytes are `%PDF-`, at upload and
  again when it is opened, and it is always opened with the type `application/pdf`; a file
  that was renamed to `.pdf` can no longer be opened as an HTML document of the application's
  origin.
- A backup file whose file object, table object or any record carries a `__proto__` property
  is refused; a file larger than 256 MB is not read.
- The offline cache settings list and delete only the caches of this application (names that
  start with `workbox-` and end with the scope of this registration), never the caches of
  another site that shares the origin.
- The document sends `referrer` = `no-referrer`.
- The security review of stage 6 found no dangerous sink in `src` (no `eval`, `innerHTML`,
  `Object.assign`, `fetch`, `XMLHttpRequest` or WebSocket), no credential in the bundle, and
  no runtime dependency added in this stage.
- `npm audit` reports nine advisories (2 critical, 1 high, 6 moderate): `vitest`, `tinypool`
  and `@vitest/mocker` (test runner), `zod` and `i18next` (used with bundled dictionaries and
  local input), and `vite-plugin-pwa` with `workbox-build`, `glob` and `minimatch` (build
  time). None is reachable in the way this application uses them. Every fix is a major
  upgrade and needs the owner's approval; the assessment is in `docs/security.md`.

## [0.5.0] - 2026-12-04

### Added

- **Calibration report and calibration certificate.** A report (`RPT-<calibrationId>`) can be
  produced for every calibration whose calculation has been run; a certificate
  (`CERT-<calibrationId>`) only for an approved or superseded calibration that carries an
  official decision. Both are A4 documents with the official letterhead, built from the stored
  record only: instrument and calibration identification, summary of the nine tests and, for
  each test, its inputs, its calculated results with the formula that produced them, the
  acceptance criteria applied with source and approval status, and its graphs. A report adds the
  raw readings; a certificate shows their number, the official decision, the approval history
  and a QR code. A missing value is printed as `—`; the next calibration due date is printed as
  not configured (AMB-21).
- **Document control.** Every document shows its number, the session revision, the record digest
  (SHA-256 of the canonical JSON of the session, tests, readings, results, graphs and approval
  records), who generated it and when. The signature fields carry the names and dates copied
  from the record. The QR code contains
  `SBDMA|<document number>|<calibrationId>|R<revision>|<first 16 characters of the digest>`.
- **PDF export, preview and printing.** The pages are paginated from measured blocks, so a table
  that does not fit continues on the next page with its header repeated. The PDF export
  rasterises each page with `modern-screenshot` into `jsPDF`, with progress and cancellation; a
  preview opens the file in the page (with a note for the browsers that do not display a PDF
  inside a page) and printing uses the print stylesheet.
- **Workflow step 11.** The first certificate of a calibration completes step 11 (certificate
  generation) with the profile that generated it. Every report and certificate generation is
  recorded in the audit trail (`GENERATE_REPORT`) with kind, format, document number, session
  revision, digest and page count.
- **Session exports.** Raw readings, calculated results and the approval history (CSV) and the
  stored graph specifications (JSON) can be exported for use outside the application. CSV files
  carry a UTF-8 byte order mark and CRLF line breaks, numbers are written unrounded and a text
  that a spreadsheet would treat as a formula is prefixed with an apostrophe. These exports are
  not backups.
- **Backup and restore.** A backup is one JSON file that contains the 19 stores, the binary
  content of attachments as base64, the format marker `SBDMA-LAB-CALIBRATION-BACKUP`, the format
  version, the schema version and a SHA-256 hash of the canonical payload. Before a restore the
  file is inspected: payload hash, hash and size of every attachment, schema compatibility and a
  comparison of every store with the local database (records that would be added, duplicates,
  changed duplicates, identifier conflicts and records skipped with their session). A merge adds
  the records that are missing and never overwrites a stored record; a replace erases the local
  database and requires the confirmation word `REPLACE`. Backups are listed with their date,
  size and hash. Backup and restore require the System Administrator profile and are recorded in
  the audit trail.
- **Progressive web app.** A web app manifest, icons and a service worker precache the
  application so that it opens and works without a network connection. A new version is never
  activated while the operator is working: the interface shows that an update is available and
  activates it on request. The settings show the state of the service worker and of the offline
  copy and allow checking for an update, rebuilding and clearing the cache.
- **Quality.** 62 tests were added for the report document, the pagination, the graph axis
  range, the report services, the session exports, the backup service and the two new pages
  (311 tests in total).

### Changed

- Workflow step 11 is delivered; the session page shows the actions that open the report or the
  certificate of a calibration.
- The navigation reports stage 5 as the delivered stage; only stage 6 (hardening, end-to-end
  tests, delivery report) remains.
- The connectivity indicator stays visible on small screens.
- The production build emits the manifest and the service worker; the application version is
  0.5.0.

### Fixed

- A merge no longer writes the tests, readings, results, graphs, approval records and
  attachments of a calibration session that it cannot add because the calibration identifier is
  already used. The inspection shows these records in a column that appears only in this case.
- A graph whose axis values are all equal is drawn with a padded range instead of raising an
  error in the charting library.

### Security

- Backup files are not encrypted: they contain laboratory data in plain text and must be stored
  by the laboratory as a controlled record.
- The certificate states that an approval recorded with a local profile is not a legally binding
  electronic signature, and that its QR code does not link to an online verification service.
- The status of the workstation never claims synchronisation with a server: there is no server
  in this version.

## [0.4.0] - 2026-12-04

### Added

- **Calibration results dashboard.** Overall status with its reasons and the official decision,
  and nine test cards with the decision, the key calculated values with their acceptance
  limits, a graph preview, the remarks and the complete calculation record of the test
  (values, graphs, criteria, provenance).
- **Submission.** The engineer submits a calculated calibration with technical remarks,
  deviations, the raw-data archive location, the graph and chromatogram attachment references
  and the confirmation that the calculations and graphs were reviewed. Requires
  `session:submit`. An incomplete calibration cannot be submitted.
- **Technical review (step 9).** The department manager confirms the raw data, the
  calculations, the graphs, the acceptance criteria and the attachments, records a deviation or
  reference for each test, the overall assessment and the open deviations, following the
  consolidated review form of the reference (page 32). Requires `session:review`.
- **Manager decision (step 10).** Approve, reject or request a correction. A rejection and a
  correction request require a reason. An approval requires a completed technical review and an
  overall result of PASS or FAIL: an overall PASS becomes an official PASS and an overall FAIL
  an official FAIL. An overall PENDING_REVIEW can never become an official PASS.
- **Corrections with traceable revisions.** A correction request reopens steps 9 and 10 and
  returns the tests to their calculated state. The engineer corrects the raw data or runs the
  calculation again and resubmits; the resubmission increments the session revision. The
  approval history (`approval_records`) is append-only.
- **Record locking and superseding.** An approved session is locked: it can no longer be
  edited, recalculated or cancelled. Approving a new calibration of an instrument marks the
  previous approved session as `SUPERSEDED` and keeps it.
- **Approval Center.** Queues for awaiting review, under review, correction requested and
  decided, with a preview of the results dashboard and direct access to the review or the
  decision.
- **Approval history.** Every session shows the chronological list of submissions, reviews and
  decisions with the acting profile, role, revision, reason and recorded details.
- **Quality.** 11 service tests and 3 interface tests of the workflow were added.

### Changed

- Workflow steps 9 and 10 are delivered; step 11 (certificate) is scheduled for stage 5.
- The calibration status of the instrument follows the workflow: pending approval after a
  submission, in progress during a correction, calibrated (pass or fail) after an approval and
  not calibrated after a rejection.
- The calculation stores the reasons of the overall status and of each test decision, so the
  dashboard and the decision panel show the stored explanation instead of recomputing it.
- Database schema version 2: review fields on sessions and tests (no new index). Existing
  records receive the defaults of the new fields; no laboratory value is changed.
- Navigation reports stage 4 as the delivered stage.
- The ambiguity register records AMB-21: the reference defines no calibration interval, so an
  approved calibration sets the calibration date and leaves the next due date empty.

### Security

- The approval dialog states before confirmation that an approval recorded with a local
  profile is not a legally binding electronic signature and is not enforced by a server
  (`docs/05-security-and-limitations.md`).

## [0.3.0] - 2026-12-04

### Added

- **Data entry for the nine tests.** One form per test reproduces the measurement structure of
  the reference: HPLC-01 (1.0 / 1.5 / 2.0 mL/min, ten readings each, 10.0 mL collection),
  HPLC-02 (lamp identification, accumulated and previous hours, dates, status, maintenance
  remarks), HPLC-03 (25 / 40 / 50 / 60 °C with reference and display readings), HPLC-04 (five
  consecutive injections with retention time, peak area and chromatogram ID), HPLC-05 (267–277 nm
  in 1 nm steps), HPLC-06 (10 / 20 / 30 / 40 / 50 ppm), HPLC-07 (5 / 10 / 20 / 50 / 80 / 100 µL),
  HPLC-08 (high-concentration injection followed immediately by the water blank) and HPLC-09
  (A+B, A+C and A+D at 10 / 50 / 90 % with the 0 % and 100 % endpoint responses). Fixed columns
  are read-only, the calculated columns show the formulas applied to the values entered so far,
  and each form shows the purpose, procedure, materials, equations, technical notes and the open
  laboratory decisions of the test.
- **Raw data service.** `dataEntryService.saveTestData` requires `session:enter-data`, a
  completed test selection and an editable session. Readings are stored exactly as entered (a
  missing value stays missing, nothing is rounded), the payload is the complete row set, each
  changed row increments its revision, and the audit event keeps the previous row values.
- **Scientific engine.** `src/domain/calibration/engine` calculates in decimal arithmetic
  (precision 34, rounding for display only): actual flow and deviation, lamp hours, temperature
  errors, mean / sample standard deviation / %RSD, observed λmax, linear regression with Pearson
  r and R² kept separate, residuals, carryover and gradient composition. A test module never
  defines a limit: limits come from the criteria registry. Missing or invalid data, wrong
  reading counts, impossible measurements and division by zero block the test with the reason.
- **Graphs from measurements only.** Every module returns serializable graph specifications
  (flow per setpoint, lamp hours, oven temperature, retention-time and peak-area precision,
  wavelength response, detector and autosampler curves with residuals, carryover, gradient
  responses and deviations). They are stored with the results and drawn with ECharts; no
  illustrative or simulated data is ever produced.
- **Calculation run.** `calibrationEngine.run` requires `session:calculate` and, for each test,
  validates, calculates, evaluates and persists `calculated_results` and `calibration_graphs`
  with the criterion snapshot, engine version, formula version and method revision. A blocked
  test stays `NOT_EXECUTED` with its prior results removed. The session becomes `CALCULATED`
  with a provisional result only when all nine tests were calculated, and steps 4–8 are
  completed by the run.
- **Results and decisions.** Every test reports PASS / FAIL / PENDING_REVIEW / NOT_EXECUTED. The
  overall status is PASS only when no test failed, none is unexecuted or pending, every mandatory
  criterion is `APPROVED` and the instrument compatibility is `VERIFIED`; otherwise the reasons
  are listed. Criteria that are `PENDING_TECHNICAL_APPROVAL` or `NOT_CONFIGURED` cannot support
  an official PASS.
- **Workspace.** The session page shows the nine tests with their state, the data-entry and
  results tabs of the selected test, the calculation progress, the overall result and the
  reasons of the last run. The results tab lists the calculated values with the acceptance limit
  and the criterion revision, the graphs, the criteria in force and the provenance (method,
  engine, formula and input-schema versions).
- **Quality.** 87 engine tests, 12 data-entry tests, 14 calculation-run tests and 3 interface
  tests of the workspace were added.

### Changed

- Workflow steps 4–8 are delivered. Changing the raw data of a calculated test removes its
  results and graphs, reopens the steps and returns the session to `IN_PROGRESS`.
- Navigation reports stage 3 as the delivered stage.
- The charting library is built as its own cached chunk (`charts`).

### Fixed

- A data-entry test located an audit event by its position although audit identifiers are
  random; the event is now located by its content.

### Security

- `npm audit` reports five advisories in dependencies that already existed before this stage
  (`vitest` tool chain, `i18next`, `zod`). Their fixes require major upgrades and are scheduled
  with the security review of stage 6; the assessment is recorded in
  `docs/05-security-and-limitations.md`.

## [0.2.0] - 2026-12-04

### Added

- **LAB DEVICE — instrument registry.** The initial configuration is HPLC / PerkinElmer; the
  model, serial number, instrument ID and SOP number stay empty until an authorized user enters
  them. Every card offers View, Edit, History, Start Calibration and Archive. Instruments are
  archived with a reason and never deleted; an instrument with an open session cannot be
  archived.
- **Compatibility review.** The seeded HPLC method is written for Shimadzu instruments, so a
  PerkinElmer instrument raises a compatibility warning and its method-verification status.
  The automatic assessment reports the issues (method not assigned, manufacturer mismatch, model
  mismatch, method not approved) but never marks compatibility as verified: only the technical
  reviewer can record that decision. Changing the manufacturer, model or type resets the review.
- **Reference equipment registry.** Thermometers, timers, volumetric glassware, reference
  materials and balances with certificate number (required and unique), calibration and expiry
  dates, uncertainty, validity state, and out-of-service / return-to-service with a reason. An
  expired certificate is reported as expired without rewriting the stored record.
- **Calibration sessions.** A session is created for an active instrument with an assigned
  method and no open session; it receives the unique identifier `CAL-YYYY-NNNN`, the instrument,
  date, operator, SOP reference, method and method revision, environment, reference equipment
  and nine test records. One open session per instrument is allowed. A session can be cancelled
  with a reason, which frees the instrument.
- **Eleven-step workflow.** Steps 1–3 are implemented: instrument verification (only reference
  equipment with a valid certificate; the instrument must carry an SOP number), environmental
  verification (temperature and relative humidity required; sanity bounds only, AMB-15) and test
  selection, which freezes the acceptance-criteria revisions in force on the nine test records.
  Steps 4–11 are displayed as scheduled for their delivery stage.
- **Pages and dictionaries.** LAB DEVICE, Reference Equipment, Calibration Records and the
  session detail page in English and Arabic; status tags for instruments, sessions, tests and
  reference equipment.
- **Quality.** Unit tests for the device, reference-equipment and session services and smoke
  tests that register an instrument, run steps 1–3 and register reference equipment through the
  interface (113 tests in total).

### Fixed

- Count labels with plural forms (records, profiles, source documents, methods) showed a
  "returned an object instead of string" message instead of the text. The dictionaries now use
  the plural key format of i18next 25 (`key_one`, `key_other`, …), and a test resolves the
  counts at runtime in both languages.

### Changed

- Navigation reports stage 2 as the delivered stage; the planned-module screen now covers only
  modules of stages 3–6.
- Audit actions `VERIFY_COMPATIBILITY` and `CANCEL` were added to the catalogue.
- **System Administrator permissions (owner decision of 2026-12-04).** The administrator profile
  now holds every permission, including the technical approvals (compatibility verification,
  review, approval, rejection, correction request and criterion approval). Seed version raised
  to 3 so that existing installations receive the updated role; roles and permissions are
  code-owned and are refreshed on upgrade. In Settings → Users & roles the technical approval
  permissions are marked with gold tags.
- The Calibration Engineer is the active profile on first launch; a profile chosen by the user
  is remembered.

### Notes

- No laboratory data is seeded. The instrument, its reference equipment and its sessions are
  created by the laboratory.
- Steps 4–11 (data entry, calculation, review, approval, certificate) are not part of this
  release; an open session cannot be approved or certified yet.

## [0.1.1] - 2026-12-04

### Changed

- **Acceptance criteria verified against the authoritative reference.** The 32-page PDF supplied by
  the laboratory on 2026-12-04 was inspected. Every seeded criterion now cites the exact page and
  section of the PDF and quotes it verbatim; the section of the master engineering prompt in which
  the requirement was first transcribed is kept for traceability. No acceptance limit changed.
- The reference document record carries the title printed on the PDF.
- Ambiguity register: AMB-13 (reference PDF not supplied) is resolved; AMB-20 now reflects that the
  source requires endpoint responses for each pump pair.
- Seed version raised to 2. An existing installation is upgraded on the next start: untouched
  system criteria are corrected, while approved or revised criteria, edited profiles and attached
  files are preserved. The upgrade is recorded in the audit trail.

### Notes

- The PDF is not distributed with the application. Attach it under Acceptance criteria → Source
  documents so that reviewers can open the cited pages.
- All criteria remain `PENDING_TECHNICAL_APPROVAL`: the reference is a working template, not an
  approved SOP.

## [0.1.0] - 2026-12-04

### Added

- **Application shell**: official laboratory letterhead (four Arabic lines, four English lines,
  SBDMA emblem, teal double rule), responsive navigation, toolbar with language, theme and
  profile controls, light and dark themes, English (default) and Arabic with right-to-left
  layout.
- **Dashboard**: live counters from the local database, status of the delivery roadmap and a
  warning when the authoritative reference file is not attached.
- **Acceptance-criteria registry**: 14 seeded criteria for the nine HPLC tests, each with source
  document, page, section, verbatim quotation, method and method version, origin, approval
  status and related ambiguity entries. Editing creates a new append-only revision and marks the
  previous one `SUPERSEDED`. Approval and withdrawal of approval are separate audited actions.
- **Source documents**: registry of controlled reference documents with local PDF storage in
  IndexedDB, SHA-256 integrity hash, size and MIME validation, replace and remove with reason.
- **Calibration methods**: registry with version, instrument model and approval status; the
  seeded method is a draft for the Shimadzu LC-2030 PLUS and carries the instrument
  compatibility warning for the registered PerkinElmer instrument.
- **Ambiguity register**: 20 open scientific decisions (AMB-01 … AMB-20) shown with each
  criterion.
- **Audit trail**: append-only event log with actor, role, entity, action, previous and new
  values, reason, application version and timestamp; filterable history page.
- **Identity**: three local profiles (engineer, department manager, administrator), role and
  permission catalogue, profile management with protection of the last active administrator.
- **Settings**: organization identity, local profiles, roles and permissions, storage usage,
  database and seed versions.
- **Database**: Dexie schema with 19 stores, idempotent configuration seed, migration log.
- **Quality**: TypeScript strict mode, ESLint, Prettier, 80 automated tests (Vitest, Testing
  Library, fake-indexeddb), GitHub Actions workflow for validation and Pages deployment.
- **Documentation**: README, changelog, architecture, governance, security and generated
  reference documents.

### Security

- The administrator role manages users, settings and backups but does not hold technical
  approval permissions (separation of duties).

### Notes

- No laboratory data is seeded. Devices, sessions, readings and results are created only by the
  laboratory.
- The authoritative reference PDF has not been supplied; all seeded criteria remain
  `PENDING_TECHNICAL_APPROVAL`.
