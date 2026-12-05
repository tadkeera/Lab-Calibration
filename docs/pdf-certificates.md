# PDF reports and certificates

The application produces two documents for a calibration: the **calibration report**
and the **calibration certificate**. Both are built from the stored record only and
can be previewed, downloaded as PDF or printed.

## 1. When each document is available

| Document                | Number                 | Available when                                                                                                                                 |
| ----------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Calibration report      | `RPT-<calibrationId>`  | The calculation has been run: status `CALCULATED`, `SUBMITTED`, `UNDER_REVIEW`, `CORRECTION_REQUESTED`, `APPROVED`, `REJECTED` or `SUPERSEDED` |
| Calibration certificate | `CERT-<calibrationId>` | The calibration is `APPROVED` or `SUPERSEDED` **and** carries an official decision (`OFFICIAL_PASS` or `OFFICIAL_FAIL`)                        |

A provisional result never produces a certificate. The number is derived from the
session identifier, so the same approved record carries the same number on every
workstation. Issuing the first certificate completes workflow step 11.

Both actions require the permission `report:generate`.

## 2. Where to find them

**Calibration Reports** lists every session for which a report can be produced, with
its status, the report number and, when it can be issued, the certificate number. The
certificate button is disabled for a session that cannot receive one.

Opening a document shows the pages exactly as they will be exported, with three
buttons — **Preview PDF**, **Download PDF** and **Print** — and the page count. The same
page also offers the data exports of the session (raw readings, calculated results and
approval history as CSV, graph specifications as JSON), which are not documents.

## 3. What the documents contain

The builder (`src/features/reports/reportDocument.ts`) only reads: it formats stored
values and never calculates, decides or completes a missing value. The same record
always produces the same document.

| Section                                         | Content                                                                                                                                                                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Letterhead and title                            | Emblem, document title, number and revision                                                                                                                                                             |
| Notices                                         | "Superseded", "Rejected" or "The result is provisional" when they apply                                                                                                                                 |
| 1. Instrument and calibration identification    | Session, revision, status, instrument (name, type, manufacturer, model, serial number, ID number), SOP reference, date, operator, method and version, environmental conditions, next due date           |
| Reference equipment used                        | Name, category, serial number, certificate number, calibrated by, dates, status                                                                                                                         |
| 2. Overall calibration result                   | Official decision, overall status, the reasons, and a summary table of the nine tests (decision, status, executed by, executed at)                                                                      |
| 3. Test results and raw data                    | For each test: decision, outcome, executed by and at, engine and formula versions, the reasons, the reviewer's note, the inputs, the readings, the calculated results, the criteria applied, the graphs |
| 4. Technical remarks, deviations and submission | Remarks, deviations, raw-data archive location, attachment references, submitted by and at                                                                                                              |
| 5. Technical review                             | Reviewer, date, the five checklist items, overall assessment, open deviations                                                                                                                           |
| 6. Approval decision                            | Decision, approver, date, reason                                                                                                                                                                        |
| 7. Approval history                             | Every approval record: time, action, actor, role, revision, reason                                                                                                                                      |
| 8. Attachments                                  | File name, size, SHA-256                                                                                                                                                                                |
| 9. Document control                             | Number, revision, generated at and by, application version, schema version, record digest, the signature notice                                                                                         |
| 10. Signature fields                            | Executed by, reviewed by, approved by, with the names and dates of the record                                                                                                                           |

### 3.1 Difference between the report and the certificate

|                    | Report                                                                       | Certificate                                                                                                |
| ------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Raw readings       | Complete table of every reading                                              | Number of readings and the location of the raw-data archive                                                |
| Calculated results | Every value, in four tables: measurements, statistics, regression, residuals | Only the values that were evaluated against an acceptance limit — the values the decisions were taken from |
| QR code            | No                                                                           | Yes                                                                                                        |

### 3.2 How values are shown

- A raw value is shown exactly as stored; it is never rounded for display.
- A calculated value is shown with its unit, the formula that produced it, the limit
  taken from the criterion snapshot and the evaluation outcome.
- A criterion is shown with its code, revision, limit, scope, whether it is mandatory,
  its source document and pages, and its approval status.
- A missing value is shown as "—"; a test that was not calculated is reported as such.
- A graph that could not be drawn is replaced by its title. No value is generated to
  replace it.

## 4. Graphs

Every stored graph is drawn from its stored specification with the same option builder
as the chart of the data-entry page, off-screen, at three times the pixel ratio of the
page. The image is placed in the document with the notes of the graph (for example the
mean, the standard deviation and the acceptance limit).

## 5. Layout and pagination

The pages are A4 sheets laid out in CSS millimetres (210 × 297 mm, margins 14 mm top
and bottom, 16 mm on the sides, a 9 mm footer and a 13 mm running header on the pages
after the first). The same numbers are used by the stylesheet and by the pagination, so
a block that is measured has exactly the height it occupies on the page.

`paginate()` (`src/features/reports/pagination.ts`) distributes the blocks:

- a table that does not fit on the remaining space is split by rows and its header is
  repeated on the next page;
- a heading is never left alone at the bottom of a page;
- an explicit page break starts the sections of tests, of the submission and of the
  signatures on a new page;
- a trailing page break never produces an empty page.

The footer of every page shows the document number, the revision and "Page n of N".

## 6. PDF export

`renderSheetsToPdf()` (`src/features/reports/pdfExport.ts`) rasterises every A4 sheet
exactly as it is laid out and places it on a PDF page of the same size, at 192 dpi
(scale 2). The result is a faithful image of the document: typography, tables and
charts are identical to the screen and to the print output.

| Property            | Value                                                                    |
| ------------------- | ------------------------------------------------------------------------ |
| Paper               | A4, portrait                                                             |
| Resolution          | 192 dpi                                                                  |
| Compression         | Yes                                                                      |
| Document properties | Title, subject (session), author (profile), creator                      |
| File name           | `<number>.pdf`, e.g. `CERT-CAL-2026-0001.pdf`                            |
| Libraries           | `jspdf` and `modern-screenshot`, loaded on demand when a PDF is exported |

**The text of the PDF is not selectable or searchable**, because the pages are
images. The application says so next to the export buttons.

A progress bar shows the page being rendered. There is no cancel button: leaving the
page discards the export. The object URL of the preview is released when the preview is
closed.

Measured on the test workstation: a certificate of 21 pages is about 4.0 MB and takes
about 17 s; the JavaScript heap stays between 40 and 48 MB.

**Preview** shows the produced PDF inside the page. If the browser does not display
PDF files inside a page, the preview stays empty and the hint says to use Download.

**Print** sends the document to the printer of the operating system; the page layout
is the same as the PDF.

## 7. Record digest

Every document carries the SHA-256 of the canonical form of the calibration record it
was generated from (session, tests, readings, results, graphs and approval history).
The digest identifies the exact record: it is printed in the document control section,
shown on the page and stored with the audit event. A later change of the database can
therefore be detected. It is not a digital signature.

## 8. QR code of a certificate

The QR code contains `SBDMA|<document number>|<session>|<revision>|<first 16 characters of the digest>`.
It does not contain a web address: the application has no online verification service.
To check a certificate, compare its number, revision and digest with the record of the
calibration in the application or in a backup.

## 9. Audit

Every generated document is recorded after it has been produced, so the audit trail
never claims a document that does not exist. The `GENERATE_REPORT` event contains the
kind (report or certificate), the format (PDF or print), the document number, the
revision of the session, the digest and the number of pages.

## 10. Signatures

The last page has three signature fields: executed by, reviewed by, approved by. The
names and dates are copied from the calibration record. The document states that an
approval recorded with a local profile is not a legally binding electronic signature.
The fields are meant to be signed by hand on the printed document.

## 11. Limits

- The PDF is an image: text cannot be selected, searched or copied, and the file is
  larger than a text PDF.
- The QR code does not link to an online verification service.
- Arabic documents are laid out right-to-left; numbers, formulas and codes stay
  left-to-right.
- The export time grows with the number of pages (about 1 s per page on the test
  workstation).
- A report of a calibration that is not approved states that the result is
  provisional.

## 12. Tests

| Suite      | File                                            | What it proves                                                                                                       |
| ---------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Unit       | `src/features/reports/reportDocument.test.ts`   | The blocks of a report and of a certificate, the difference between them, the notices, the digest and the QR payload |
| Unit       | `src/features/reports/pagination.test.ts`       | Table splitting, repeated headers, headings kept with their content, no empty page                                   |
| Unit       | `src/features/reports/ReportWorkspace.test.tsx` | The page renders the stored record, the certificate rules                                                            |
| Unit       | `src/domain/reports/reportService.test.ts`      | A certificate is refused for a provisional calibration; the generation is recorded; step 11 is completed             |
| End to end | `e2e/calibration.e2e.ts`                        | The certificate of the approved calibration is downloaded, starts with `%PDF-` and is larger than 500 kB             |
