# Backup and restore

A backup is the only copy of the laboratory data outside the browser of the
workstation. This document describes the file, how to export it, how it is checked,
the two restore modes and the rules that apply to both.

## 1. Principles

- A backup contains **every** store of the installation: instruments, sessions, raw
  readings, results, graphs, approval history, criteria, attachments, users and roles,
  settings and the audit trail.
- A backup is **one JSON file** with a SHA-256 hash of its content.
- A file is **checked before anything is written**: structure, format version, schema
  version, payload hash and the hash of every attachment.
- A **merge never overwrites** a stored record.
- A **replace erases** the local database and is executed only after the operator
  typed the confirmation word.
- Every export and every restore is **recorded in the audit trail** and in the list of
  backups of the installation.
- A backup is **not encrypted**. It contains laboratory data in plain text and must be
  stored by the laboratory as a controlled record.

Both actions require the permission `backup:manage`, held by the System Administrator.

## 2. The backup file

```json
{
  "format": "SBDMA-LAB-CALIBRATION-BACKUP",
  "formatVersion": 1,
  "schemaVersion": 2,
  "appVersion": "0.6.0",
  "exportedAt": "2026-12-04T09:15:00.000Z",
  "exportedBy": { "userId": "user-admin", "userName": "…", "role": "ADMIN" },
  "backupType": "FULL",
  "notes": "",
  "counts": { "devices": 1, "calibration_sessions": 1, "…": 0 },
  "integrity": { "algorithm": "SHA-256", "payloadSha256": "…" },
  "tables": { "devices": [ … ], "…": [ … ] }
}
```

| Field                      | Meaning                                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `format`                   | Marker that identifies the file; a file without it is refused                                                    |
| `formatVersion`            | Layout of the file (1: every store as an array of records, attachments as base64, hash of the canonical payload) |
| `schemaVersion`            | Database schema version of the installation that exported the file                                               |
| `appVersion`               | Application version that exported the file                                                                       |
| `exportedAt`, `exportedBy` | When and by which profile                                                                                        |
| `counts`                   | Number of records per store                                                                                      |
| `integrity.payloadSha256`  | SHA-256 of the canonical JSON of `tables`                                                                        |
| `tables`                   | The records of every store, exactly as stored                                                                    |

The binary content of an attachment is written as base64 (`dataBase64`), because JSON
cannot carry an `ArrayBuffer`. The hash is computed on the canonical form of the
tables (keys in a fixed order), so the same records always produce the same hash.

File name: `sbdma-backup-YYYYMMDDTHHMMSSZ.json`.

A **session export** (the JSON file offered on the page of a calibration session) is
not a backup: it contains one session, cannot be restored and has no integrity hash.

## 3. Export

Backup & Restore → **Export backup**. An optional note (the reason of the backup) is
stored with the record. The browser downloads the file; the installation keeps the
metadata of the export — file name, time, profile, size, SHA-256 of the file, schema
version, number of records per store and the note — in the `backup_records` store,
and the time of the last backup in the settings. The audit trail receives a `BACKUP`
event.

## 4. Inspection

Backup & Restore → **Select a backup file (.json)**. The file is read in the browser
and checked; nothing is written. The page then shows:

| Item                                         | Meaning                                                                                                                          |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Integrity                                    | `Verified` (the content matches the hash), `Hash mismatch` or `Not available` (the file carries no hash)                         |
| Schema compatibility                         | `Current`, `Older than the application` (records receive the defaults of the fields added since) or `Newer than the application` |
| Exported / Exported by / Application version | From the file                                                                                                                    |
| Records, Attachments, Calibration sessions   | Totals of the file, with the date range of the sessions                                                                          |
| Problems that prevent the restore            | The list of issues                                                                                                               |
| Points to read before restoring              | The list of warnings                                                                                                             |
| Comparison table                             | For every store: records in the backup, records stored, new, duplicates, changed, identifier conflicts, skipped with session     |

### 4.1 What is checked

| Check                                                                                                                                            | Result when it fails                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| The file is valid JSON                                                                                                                           | Issue: the content is not valid JSON |
| The file is an object with the marker, an integer format version and schema version, an export time, an `integrity` object and a `tables` object | Issue per field                      |
| No `__proto__` property on the file, on `tables` or on a record                                                                                  | Issue: unsafe property               |
| The format version is not newer than the one this application reads                                                                              | Issue                                |
| Every one of the 19 stores is present and is an array                                                                                            | Issue per store                      |
| Every record is an object with a primary key of the right type                                                                                   | Issue per record                     |
| Every attachment has valid base64 content, the declared size and the declared SHA-256                                                            | Issue per attachment                 |
| The canonical payload matches `payloadSha256`                                                                                                    | Integrity `MISMATCH`, issue          |
| The schema version is not newer than the schema of this application                                                                              | Issue                                |

A store that this application does not know is reported as a warning and ignored. A
file without a payload hash is accepted with a warning, and its integrity is shown as
`Not available`.

A file larger than **256 MB** is refused before it is read, because reading it as one
string would exhaust the memory of the browser tab.

The file is **restorable** when there is no issue and the integrity is not `MISMATCH`.

### 4.2 The comparison table

The inspection classifies every record exactly as a merge would treat it, so the
numbers shown before a restore are the numbers the restore produces:

| Column               | Meaning                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| In backup            | Records of this store in the file                                                                                               |
| Existing             | Records of this store in the local database                                                                                     |
| New                  | Records a merge would add                                                                                                       |
| Duplicates           | Records whose primary key already exists — never overwritten                                                                    |
| Changed              | Duplicates whose content differs from the stored record                                                                         |
| Identifier conflicts | Records skipped because a unique identifier (`calibrationId`, document `code`, method `code`) is already used by another record |
| Skipped with session | Records skipped because the calibration session they belong to is not added                                                     |

## 5. Restore

### 5.1 Merge (default)

Merge adds the records that are missing. It **never overwrites** a stored record:

- a record whose primary key already exists is skipped;
- a record whose unique identifier is already used by another record is skipped;
- a record that belongs to a calibration session is added only when its session is
  added. A session of the file is added when its primary key is free **and** its
  `calibrationId` is not used yet; otherwise the session and its tests, readings,
  results, graphs, approval records and attachments are skipped.

This makes merge safe to repeat: restoring the same file twice adds nothing the second
time. It is the right mode to bring the sessions of another workstation, or a backup
of the same workstation, into an existing database.

### 5.2 Replace

Replace deletes every record of the workstation and writes the content of the file.
It is destructive and is executed only after the operator typed the word `REPLACE`.
Export a backup of the current data first. Use it to return to a known state (for
example after a failed upgrade or a damaged database) or to move the complete database
to another workstation.

### 5.3 What a restore does

1. The file is inspected again (the restore never trusts a previous inspection).
2. In replace mode the confirmation word is checked.
3. In one transaction over all 19 stores: replace mode clears each store and writes the
   records of the file; merge mode writes the additions of the plan. An attachment is
   decoded from base64 to an `ArrayBuffer`, and a record of an older schema receives
   the defaults of the fields added since.
4. A `RESTORE_BACKUP` audit event is written in the same transaction with the mode, the
   time and, per store, the number of records in the file, written and skipped.
5. After the transaction, the configuration seed and the migration log are applied
   again, so a backup that does not carry them (or carries an older state) ends with a
   complete configuration.

A restore that fails leaves the database exactly as it was.

The page then shows the result: "N records written, M skipped", and the detail per
store.

## 6. Operating procedure

| When                                                   | What                                                                    |
| ------------------------------------------------------ | ----------------------------------------------------------------------- |
| After an approval or a certificate                     | Export a backup; the approval is the most valuable record of the system |
| At the end of each week                                | Export a backup                                                         |
| Before an update of the application or of the browser  | Export a backup                                                         |
| Before a restore in replace mode                       | Export a backup of the current data                                     |
| When the browser warns that the storage is almost full | Export a backup, then remove old attachments that are no longer needed  |

Store the files outside the browser profile of the workstation, on a controlled
location of the laboratory (a shared folder with restricted access, an external disk
kept in a safe). The file is not encrypted; anyone who can read it can read the
laboratory data.

To verify a backup without changing anything: select it in Backup & Restore and read
the inspection. A verified file with no problem can be restored.

To test a restore: export a backup, restore it in replace mode on a test workstation,
and check the sessions, the approval history and the audit trail.

## 7. Limits

- The backup is a snapshot: the records created after the export are not in it. There
  is no incremental backup and no synchronisation between workstations.
- The file is JSON with base64 attachments: a database with large PDF attachments
  produces a large file. A file above 256 MB cannot be read.
- A restore cannot merge two different databases that use the same `calibrationId` for
  different sessions; the second one is skipped with its records.
- A restore in replace mode restores the audit trail as it was when the backup was
  taken. Events created after the backup are lost with the rest.
- The browser may evict the storage of the origin under disk pressure; the backup is
  then the only copy.

## 8. Tests

| Suite      | File                                             | What it proves                                                                                                                            |
| ---------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Unit       | `src/domain/backup/backupFile.test.ts`           | Structure validation, `__proto__` rejection, attachment encoding, size limit                                                              |
| Unit       | `src/domain/backup/backupService.test.ts`        | Export and hash, inspection, merge rules, replace confirmation, restore summary                                                           |
| Unit       | `src/domain/calibration/storageFailures.test.ts` | A tampered file is refused; a restore that fails leaves the database unchanged; a file with a `__proto__` property is refused             |
| End to end | `e2e/resilience.e2e.ts`                          | In the browser: rejection of an unusable file, of a file with a wrong hash and of a newer schema; a clean merge with the expected numbers |
