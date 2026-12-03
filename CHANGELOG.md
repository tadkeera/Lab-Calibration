# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
