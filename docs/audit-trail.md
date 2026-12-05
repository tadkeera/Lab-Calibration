# Audit trail

Every change to the laboratory data is recorded as an audit event. This document
describes what an event contains, which actions are recorded, how the events are
protected, and how to read them in the application.

## 1. What is recorded

An audit event (`AuditEvent`, `src/domain/audit/types.ts`) is written for every
action that creates, changes, approves or removes a record. It contains:

| Field                            | Meaning                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `id`                             | Identifier of the event (UUID v4)                                                  |
| `timestamp`                      | ISO-8601 time in UTC                                                               |
| `userId`, `userName`, `userRole` | The local profile that performed the action and its role                           |
| `action`                         | One of the 21 actions of the table below                                           |
| `entity`, `entityId`             | The kind of record and its identifier                                              |
| `previousValue`                  | The values before the change, or `null` for a creation                             |
| `newValue`                       | The values after the change                                                        |
| `reason`                         | The reason given by the operator, when the action requires or accepts one          |
| `sessionId`, `deviceId`          | The calibration session and the instrument the event belongs to, when there is one |
| `appVersion`                     | The version of the application that wrote the event                                |

## 2. When an event is written

`recordAuditEvent(input, actor)` is called inside the same IndexedDB transaction as the
change it describes. A record and its audit event are therefore committed together: it
is not possible for the application to change data without leaving an event, or to
leave an event for a change that was rolled back.

## 3. Actions

| Action                         | Entity                                                                                        | Written by                            | Recorded content                                                                                                                                                                                                                                                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CREATE`                       | device, calibration session, criterion, method, reference document, reference equipment, user | the service that creates the record   | the new values                                                                                                                                                                                                                                                                                                                  |
| `UPDATE`                       | the same records, raw readings, a superseded session                                          | update services, data entry           | the previous and the new values; for raw data, the previous values of every changed row and the rows removed                                                                                                                                                                                                                    |
| `ARCHIVE`                      | device                                                                                        | `devicesService.archive`              | the reason                                                                                                                                                                                                                                                                                                                      |
| `VERIFY_COMPATIBILITY`         | device                                                                                        | `devicesService.verifyCompatibility`  | previous and new compatibility status                                                                                                                                                                                                                                                                                           |
| `CALCULATE`                    | calibration session, calibration test                                                         | `calibrationEngine.run`               | for a test: status, decision, outcome, reasons, number of parameters and graphs, warnings, engine and formula versions, the code and revision of every criterion used; for a blocked test: the issue codes; for the session: previous and new status, overall status, official decision, reasons, the summary of the nine tests |
| `SUBMIT`, `RESUBMIT`           | calibration session                                                                           | `approvalService.submit` / `resubmit` | previous and new status, approval status, revision, the identifier of the approval record                                                                                                                                                                                                                                       |
| `REVIEW`                       | calibration session                                                                           | `approvalService.review`              | the checklist, the overall assessment, the open deviations, the notes per test                                                                                                                                                                                                                                                  |
| `APPROVE`                      | calibration session                                                                           | `approvalService.approve`             | the official decision, the lock time, the approver, the superseded session, the identifier of the approval record                                                                                                                                                                                                               |
| `REJECT`                       | calibration session                                                                           | `approvalService.reject`              | the reason                                                                                                                                                                                                                                                                                                                      |
| `REQUEST_CORRECTION`           | calibration session                                                                           | `approvalService.requestCorrection`   | the reason, the reopened steps                                                                                                                                                                                                                                                                                                  |
| `CANCEL`                       | calibration session                                                                           | `sessionsService.cancel`              | the reason                                                                                                                                                                                                                                                                                                                      |
| `APPROVE`, `WITHDRAW_APPROVAL` | acceptance criterion                                                                          | `criteriaService`                     | the note; for a withdrawal, the reason                                                                                                                                                                                                                                                                                          |
| `APPROVE`                      | calibration method                                                                            | `methodsService.approve`              | the note                                                                                                                                                                                                                                                                                                                        |
| `ATTACH_FILE`, `DETACH_FILE`   | attachment                                                                                    | `attachmentsService`                  | file name, size, SHA-256                                                                                                                                                                                                                                                                                                        |
| `GENERATE_REPORT`              | calibration session                                                                           | `reportService`                       | report number, kind (report or certificate), page count                                                                                                                                                                                                                                                                         |
| `BACKUP`                       | backup                                                                                        | `backupService.exportFull`            | file name, size, hash, number of records per table                                                                                                                                                                                                                                                                              |
| `RESTORE_BACKUP`               | backup                                                                                        | `backupService.restore`               | mode (MERGE or REPLACE), time, and per store the number of records in the file, written and skipped                                                                                                                                                                                                                             |
| `SWITCH_PROFILE`               | user                                                                                          | `LocalUserProvider`                   | the new profile: identifier, name and role                                                                                                                                                                                                                                                                                      |
| `SEED`                         | system                                                                                        | `ensureSeeded`                        | seed version, the number of records written, the records refreshed                                                                                                                                                                                                                                                              |

## 4. Approval records

The decisions of the review and approval workflow are recorded twice: as audit events
and as `approval_records`. An approval record is the structured history of a session:

| Field                               | Meaning                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| `action`                            | `SUBMIT`, `RESUBMIT`, `REVIEW`, `APPROVE`, `REJECT`, `REQUEST_CORRECTION`                 |
| `sessionRevision`                   | The revision of the session the decision belongs to                                       |
| `actorId`, `actorName`, `actorRole` | Who decided                                                                               |
| `reason`                            | The reason, when one is required                                                          |
| `previousStatus`, `newStatus`       | The status of the session before and after                                                |
| `timestamp`                         | When                                                                                      |
| `details`                           | The submission details or the technical review (checklist, assessment, deviations, notes) |

A correction of a calibration creates a new revision and new approval records; earlier
records are never modified. When a calibration is approved, the previously approved
calibration of the instrument becomes `SUPERSEDED` and an `UPDATE` event records it.

## 5. How the trail is protected

- **Append-only through the application.** `recordAuditEvent` only adds. No service,
  page or settings screen updates or deletes an audit event. A restore in REPLACE mode
  replaces the database, and the restore itself is recorded in the restored database.
- **Written with the change.** See section 2.
- **Not protected against a local attacker.** The events are stored in IndexedDB of the
  browser profile. Anyone with access to the workstation can alter them with the
  developer tools. The trail is tamper-evident at best and must not be presented as a
  server-protected log.
- **Included in backups.** A backup file contains the complete audit trail; restoring it
  restores the trail as it was when the backup was taken.

The approval dialog states, before the decision is confirmed, that an approval recorded
in the browser is an attributed action and not a server-enforced electronic signature
(see [security.md](security.md)).

## 6. Reading the trail

**Audit History** (permission `audit:view`, held by every role) lists the events newest
first. It can be filtered by:

| Filter     | Effect                                                      |
| ---------- | ----------------------------------------------------------- |
| Search     | Text in the user name, action, entity, identifier or reason |
| Entity     | One kind of record                                          |
| Action     | One action                                                  |
| Date range | From and to, whole days                                     |

Opening an event shows the previous and the new values as formatted JSON.

The page reads the events through `useLiveQuery`, so a new event appears without a
refresh. It was measured with 20,000 synthetic events: the query takes about 1.1 s and
the table is displayed in about 0.2 s.

The approval history of a calibration session — the structured approval records — is
shown on its results and approval pages; the complete audit trail is on the Audit
History page.

## 7. What is not recorded

- Reading data. Opening a page, viewing a report or exporting a session does not write
  an event.
- Interface preferences (language, theme, sidebar) — they are not laboratory data.
- Failed attempts. A validation error, a missing permission or a conflict is shown to
  the operator and nothing is written; the rejected input is not stored.
- The reason for a change is optional for an update of a device or of reference
  equipment, and required for archive, cancel, reject and request correction.

## 8. Tests

| Suite      | File                                               | What it proves                                                                     |
| ---------- | -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Unit       | `src/domain/audit/auditService.test.ts`            | An event is written for an action, the filters work                                |
| Unit       | `src/domain/calibration/approvalService.test.ts`   | Every decision writes an approval record and an audit event with the right content |
| Unit       | `src/domain/calibration/calibrationEngine.test.ts` | The calculation event lists the criteria and versions used                         |
| End to end | `e2e/calibration.e2e.ts`                           | The sixteen-step scenario leaves the expected events                               |
