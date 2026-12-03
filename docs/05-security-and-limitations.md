# Security, limitations and compliance statement

## Security model

The application runs entirely in the browser of the workstation where it is installed. Data is
stored in the browser's IndexedDB and in localStorage (UI preferences only).

| Aspect               | Implementation                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication       | **None.** Selecting a local profile identifies the operator for the audit trail; it is not a login and provides no access control against a person with access to the workstation. |
| Authorisation        | Role-based permission checks inside domain services (`requirePermission`). They separate duties between profiles; they do not protect against a local attacker.                    |
| Electronic signature | Recording an approval in the browser is an attributed action, not a server-enforced electronic signature.                                                                          |
| Transport            | No laboratory data is transmitted. When hosted, the static site should be served over HTTPS.                                                                                       |
| File integrity       | Attached source documents are stored with a SHA-256 hash that is shown in the interface and written to the audit trail.                                                            |
| Audit trail          | Append-only event log; the application exposes no update or delete path for audit events.                                                                                          |
| Backups              | Backup files are produced locally and are the laboratory's responsibility to store securely (stage 5).                                                                             |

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

- The authoritative reference `HPLC_9_Tests_Instructions_and_Data_Entry_Forms_EN_REVISED.pdf`
  has not been supplied. Criteria were transcribed from the master engineering prompt and are
  seeded as `PENDING_TECHNICAL_APPROVAL`. They must be verified against the source document
  before approval.
- Twenty scientific decisions are open (see the ambiguity register). The software does not
  resolve them; it records the current behaviour and the decision required.
- The calibration method is a draft and references a Shimadzu LC-2030 PLUS while the registered
  instrument is a PerkinElmer. Methods are not assumed to transfer between instruments.

## Operational limitations

- No laboratory data is seeded; the system starts empty.
- Modules delivered in later stages show a planned-module screen.
- The production build loads the Ant Design library as a separate cached chunk of about 1.2 MB
  (390 kB gzipped); the application code itself is about 210 kB (60 kB gzipped).
