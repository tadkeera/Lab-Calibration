# Security, limitations and compliance statement

## Security model

The application runs entirely in the browser of the workstation where it is installed. Data is
stored in the browser's IndexedDB and in localStorage (UI preferences only).

| Aspect               | Implementation                                                                                                                                                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication       | **None.** Selecting a local profile identifies the operator for the audit trail; it is not a login and provides no access control against a person with access to the workstation.                                                                                    |
| Authorisation        | Role-based permission checks inside domain services (`requirePermission`). They record which profile performed each action; they do not protect against a local attacker.                                                                                             |
| Electronic signature | Recording an approval in the browser is an attributed action, not a server-enforced electronic signature. The approval dialog states this before the decision is confirmed.                                                                                           |
| Transport            | No laboratory data is transmitted. When hosted, the static site should be served over HTTPS.                                                                                                                                                                          |
| File integrity       | Attached source documents are stored with a SHA-256 hash that is shown in the interface and written to the audit trail.                                                                                                                                               |
| Audit trail          | Append-only event log; the application exposes no update or delete path for audit events.                                                                                                                                                                             |
| Backups              | Backup files are produced locally, are **not encrypted** and are the laboratory's responsibility to store securely. Their integrity is checked with a SHA-256 hash of the canonical payload and of every attachment; a restore is refused when a hash does not match. |

### Roles

| Role                           | Permissions                                                                                                            |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Calibration Engineer           | Registers instruments, enters readings, executes tests, submits calibrations, views the audit trail                    |
| Calibration Department Manager | Reviews and approves, verifies instrument compatibility, configures and approves criteria, manages reference equipment |
| System Administrator           | Every permission, including the technical approvals (owner decision of 2026-12-04)                                     |

The permissions of a role are defined in code (`src/domain/shared/permissions.ts`) and are not
editable from the interface. Permissions are enforced in the browser only.

## Data protection

- Clearing the browser's site data deletes the local database. Regular backups are essential;
  they are exported from Backup and restore by the System Administrator.
- A backup contains every record of the workstation in plain text, including the audit trail and
  the attachments. Anyone who can read the file can read the laboratory data.
- The database is per browser profile and per device; there is no synchronisation between
  devices and no cloud storage.

## Compliance statement

The system is a laboratory tool that supports good documentation practice. It **does not claim**
compliance with 21 CFR Part 11, EU GMP Annex 11 or ISO/IEC 17025. Any regulatory use requires
the laboratory's own validation and qualification.

An approval, a rejection or a correction request is recorded with the active local profile,
the role, the timestamp, the session revision and the reason. Because the profile is selected
in the browser and is not authenticated, this record is an attributed entry in a local,
append-only log: it is not a legally binding electronic signature, and anyone with access to
the workstation or to the browser profile can alter the underlying storage.

## Scientific limitations

- The authoritative reference (32-page PDF) was supplied on 2026-12-04 and every seeded
  quotation and page reference was verified against it. The document is a working template, not
  an approved SOP, so all criteria remain `PENDING_TECHNICAL_APPROVAL` until the laboratory
  approves them. The PDF is not distributed with the application; attach it to the document
  record so reviewers can open the cited pages.
- Twenty of the twenty-one registered scientific decisions are open (see the ambiguity
  register). The software does not resolve them; it records the current behaviour and the
  decision required. AMB-21 records that the reference defines no calibration interval, so an
  approved calibration sets the calibration date of the instrument and leaves the next due
  date empty.
- The calibration method is a draft and references a Shimadzu LC-2030 PLUS while the registered
  instrument is a PerkinElmer. Methods are not assumed to transfer between instruments.

## Operational limitations

- No laboratory data is seeded; the system starts empty.
- Modules delivered in later stages show a planned-module screen.
- A certificate can only be issued for an approved or superseded calibration that carries an
  official decision; every other calibration produces a report. The PDF is a rasterised image of
  each page: its text is not selectable or searchable. The QR code of a certificate does not
  link to an online verification service.
- The application can be installed and works offline after the first load; the service worker
  requires HTTPS or localhost. A new version is activated only when the operator accepts the
  update.
- A calculated session reports PASS only as an overall status of the calculation, and only when
  every mandatory criterion is approved and the instrument compatibility is verified. With the
  seeded criteria (all pending technical approval) the overall status is PENDING REVIEW and the
  approval is blocked: the calibration can only be rejected or returned for a correction.
- An approved session is locked. A correction of an approved calibration requires a new
  calibration session; the approved record is superseded and kept.
- `npm audit` reports five advisories in existing dependencies: `vitest` / `@vitest/mocker` /
  `tinypool` (test tooling only), `i18next` (deep merge of translation resources) and `zod`
  (memory exhaustion on oversized constrained collections). The fixes require major upgrades
  (`vitest` 4, `i18next` 26, `zod` 4). In this application the affected inputs are the bundled
  dictionaries and the forms typed by the local operator, so the practical risk is low; the
  upgrades are scheduled with the security review of stage 6 and need the owner's approval.
- An instrument cannot receive an official approval until its method compatibility has been
  verified by the technical reviewer; the automatic assessment never marks compatibility as
  verified.
- The production build loads the Ant Design library as a separate cached chunk of about 1.35 MB
  (424 kB gzipped) and the charting library as another chunk of about 567 kB (193 kB gzipped);
  the application code itself is about 619 kB (181 kB gzipped). The PDF libraries are loaded
  only when a PDF is exported. The service worker precaches 104 files (about 5.3 MB).
