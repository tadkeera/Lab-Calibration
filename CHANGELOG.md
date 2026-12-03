# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
