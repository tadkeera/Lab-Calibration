# Security, limitations and compliance statement

## Security model

The application runs entirely in the browser of the workstation where it is installed. Data is
stored in the browser's IndexedDB and in localStorage (UI preferences only).

| Aspect               | Implementation                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication       | **None.** Selecting a local profile identifies the operator for the audit trail; it is not a login and provides no access control against a person with access to the workstation. |
| Authorisation        | Role-based permission checks inside domain services (`requirePermission`). They record which profile performed each action; they do not protect against a local attacker.          |
| Electronic signature | Recording an approval in the browser is an attributed action, not a server-enforced electronic signature.                                                                          |
| Transport            | No laboratory data is transmitted. When hosted, the static site should be served over HTTPS.                                                                                       |
| File integrity       | Attached source documents are stored with a SHA-256 hash that is shown in the interface and written to the audit trail.                                                            |
| Audit trail          | Append-only event log; the application exposes no update or delete path for audit events.                                                                                          |
| Backups              | Backup files are produced locally and are the laboratory's responsibility to store securely (stage 5).                                                                             |

### Roles

| Role                           | Permissions                                                                                                            |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Calibration Engineer           | Registers instruments, enters readings, executes tests, submits calibrations, views the audit trail                    |
| Calibration Department Manager | Reviews and approves, verifies instrument compatibility, configures and approves criteria, manages reference equipment |
| System Administrator           | Every permission, including the technical approvals (owner decision of 2026-12-04)                                     |

The permissions of a role are defined in code (`src/domain/shared/permissions.ts`) and are not
editable from the interface. Permissions are enforced in the browser only.

## Data protection

- Clearing the browser's site data deletes the local database. Regular backups are essential and
  are delivered in stage 5.
- The database is per browser profile and per device; there is no synchronisation between
  devices and no cloud storage.

## Compliance statement

The system is a laboratory tool that supports good documentation practice. It **does not claim**
compliance with 21 CFR Part 11, EU GMP Annex 11 or ISO/IEC 17025. Any regulatory use requires
the laboratory's own validation and qualification.

## Scientific limitations

- The authoritative reference (32-page PDF) was supplied on 2026-12-04 and every seeded
  quotation and page reference was verified against it. The document is a working template, not
  an approved SOP, so all criteria remain `PENDING_TECHNICAL_APPROVAL` until the laboratory
  approves them. The PDF is not distributed with the application; attach it to the document
  record so reviewers can open the cited pages.
- Nineteen scientific decisions are open (see the ambiguity register). The software does not
  resolve them; it records the current behaviour and the decision required.
- The calibration method is a draft and references a Shimadzu LC-2030 PLUS while the registered
  instrument is a PerkinElmer. Methods are not assumed to transfer between instruments.

## Operational limitations

- No laboratory data is seeded; the system starts empty.
- Modules delivered in later stages show a planned-module screen.
- Steps 4–11 of the calibration workflow (data entry, calculation, review, approval,
  certificate) are shown as scheduled until their stage is delivered. An open session cannot be
  approved or certified in this release.
- An instrument cannot receive an official approval until its method compatibility has been
  verified by the technical reviewer; the automatic assessment never marks compatibility as
  verified.
- The production build loads the Ant Design library as a separate cached chunk of about 1.2 MB
  (390 kB gzipped); the application code itself is about 210 kB (60 kB gzipped).
