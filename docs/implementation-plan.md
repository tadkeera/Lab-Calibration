# Implementation plan

The master engineering prompt defines 21 phases. They are grouped into six delivery stages.
Each stage ends with a quality gate (`npm run validate`), a push to the repository and a request
for approval from the project owner before the next stage starts.

## Stage 1 — Foundation and governance (phases 1–6) · delivered in 0.1.0

| Item                                                                                  | Result |
| ------------------------------------------------------------------------------------- | ------ |
| Project setup: Vite, React 18, TypeScript strict, Ant Design, Dexie, i18n, Vitest, CI | Done   |
| Design system: brand tokens, light/dark themes, official header, bilingual layout     | Done   |
| Database: 19 stores, configuration seed, migration log                                | Done   |
| Acceptance-criteria registry with provenance and approval status                      | Done   |
| Source documents, calibration methods, attachments                                    | Done   |
| Audit trail and local profiles with roles and permissions                             | Done   |
| Dashboard, settings, planned-module screens, documentation                            | Done   |

## Stage 2 — Lab device and session structure (phases 7–8) · delivered in 0.2.0

| Item                                                                                                                                                                  | Result |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| LAB DEVICE registry: HPLC / PerkinElmer defaults, model, serial number, instrument ID and SOP number empty until entered                                              | Done   |
| Device cards with View, Edit, History, Start Calibration and Archive; no deletion of historical records                                                               | Done   |
| Compatibility review (Shimadzu method on a PerkinElmer instrument): automatic assessment never verifies; the technical reviewer decides                               | Done   |
| Reference equipment registry with certificate number, calibration and expiry dates, validity and out-of-service state                                                 | Done   |
| Calibration session: unique ID `CAL-YYYY-NNNN`, instrument, date, operator, SOP, method revision, environment, reference equipment, nine test records                 | Done   |
| Eleven-step workflow; steps 1–3 (instrument verification, environmental verification, test selection with frozen criteria) implemented, steps 4–11 shown as scheduled | Done   |
| Session cancellation with reason; one open session per instrument                                                                                                     | Done   |
| English and Arabic dictionaries, unit tests for the three services, smoke tests for the new pages                                                                     | Done   |

## Stage 3 — Data entry and calculation engine (phases 9–12) · delivered in 0.3.0

| Item                                                                                                                                                                                                                                                                                            | Result |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| One data-entry form per test (HPLC-01 … HPLC-09) reproducing the measurement structure of the reference: 30 flow readings (10 per setpoint), lamp record, four oven setpoints, five injections, eleven wavelengths, five and six levels, two injections, nine gradient setpoints with endpoints | Done   |
| Purpose, procedure, materials, equations, technical notes and open laboratory decisions shown with every test                                                                                                                                                                                   | Done   |
| Validation: missing or invalid values, wrong reading counts, impossible measurements and division by zero block the test; a missing value is never treated as zero and raw values are never rounded                                                                                             | Done   |
| Calculation and statistics engine in decimal arithmetic (precision 34): mean, sample standard deviation, %RSD, Pearson r and R² kept separate, residuals, deviations                                                                                                                            | Done   |
| Graphs built from entered measurements only; the serializable graph specification is stored with the results                                                                                                                                                                                    | Done   |
| Result evaluation PASS / FAIL / PENDING REVIEW / NOT EXECUTED with reasons; every result stores the criterion snapshot, formula version, engine version and method revision                                                                                                                     | Done   |
| Overall PASS only when no test failed or is unexecuted, every mandatory criterion is approved and the compatibility is verified; otherwise PENDING REVIEW or FAIL with the reasons                                                                                                              | Done   |
| Steps 4–8 completed by one calculation run; changing raw data removes the results of the test and reopens the steps                                                                                                                                                                             | Done   |
| English and Arabic dictionaries, unit tests of the engine and services, interface tests of the workspace                                                                                                                                                                                        | Done   |

## Stage 4 — Approval workflow (phases 13–15) · delivered in 0.4.0

| Item                                                                                                                                                                                                                 | Result |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Calibration results dashboard: overall status with its reasons, nine test cards with decision, key values, acceptance limits, graph preview, remarks and the complete calculation record of each test                | Done   |
| Submission by the engineer: technical remarks, deviations, raw-data archive location, attachment references and the confirmation that the calculations and graphs were reviewed                                      | Done   |
| Technical review (step 9) by the department manager: checklist (raw data, calculations, graphs, acceptance criteria, attachments), deviation or reference per test, overall assessment, open deviations              | Done   |
| Manager decision (step 10): approve, reject, request correction; a reason is required for a rejection and for a correction request                                                                                   | Done   |
| Blocking rules: an incomplete calibration is never submitted or approved; an overall PENDING REVIEW can never become an official PASS; an approval requires a completed technical review                             | Done   |
| Approved records are locked; a correction reopens steps 9 and 10 and the resubmission creates a new session revision; the approval history is append-only                                                            | Done   |
| Approval Center with the queues awaiting review, under review, correction requested and decided                                                                                                                      | Done   |
| Audit events for submit, review, approve, reject, correction request and resubmission; the calibration status of the instrument follows the decision; the previous approved calibration is superseded, never altered | Done   |

## Stage 5 — Reports, certificates, backup, PWA (phases 16–18) · delivered in 0.5.0

| Item                                                                                                                                                                                                                                                                                                     | Result |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Calibration report `RPT-<calibrationId>` for every calculated calibration and certificate `CERT-<calibrationId>` for an approved or superseded calibration with an official decision; A4 pages with the official letterhead, paginated from measured blocks                                              | Done   |
| Document content from the stored record only: identification, summary of the nine tests, inputs, results with formulas, criteria with source and approval status, graphs, raw readings (report), approval history, document control, signature fields, QR code (certificate); a missing value prints `—` | Done   |
| PDF export (pages rasterised into jsPDF, progress and cancellation), preview and printing; record digest (SHA-256) and audit event for every generation; the first certificate completes workflow step 11                                                                                                | Done   |
| Session exports: raw readings, calculated results and approval history as CSV, graph specifications as JSON; not backups                                                                                                                                                                                 | Done   |
| Backup of the 19 stores with attachments as base64, format marker and version, SHA-256 of the canonical payload and of every attachment; inspection before restore; merge (never overwrites) and replace (confirmation word); administrator only; audit events                                           | Done   |
| Progressive web app: manifest, icons, service worker with precache, offline operation, update activated only on request, install prompt, offline cache status in the settings                                                                                                                            | Done   |
| English and Arabic dictionaries; unit tests of the report, export and backup services, of the document builder and the pagination; interface tests of the report workspace and of the backup page                                                                                                        | Done   |

## Stage 6 — Hardening and delivery (phases 19–21) · delivered in 0.6.0

| Item                                                                                                                                                                                                                                        | Result |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Security review: Content Security Policy in the production build, PDF signature check on attachments, `__proto__` and size limit on backup files, cache operations limited to the caches of this application, `no-referrer`, reduced motion | Done   |
| Performance review: bundle sizes, start-up, data entry, calculation, graphs, audit history with 20,000 events, report and PDF export, memory                                                                                                | Done   |
| Accessibility review: axe-core (WCAG 2.1 A and AA) on every page, dialog and form, both languages, both themes, desktop and phone; 73 violation signatures found and fixed                                                                  | Done   |
| End-to-end tests with Playwright against the production build: sixteen-step scenario, validation, resilience, offline, mobile, security, accessibility; fixtures that fail a test on a policy violation or an external request              | Done   |
| Independent verification of the engine: 40 formula vectors computed in Python; IndexedDB and failure-path tests                                                                                                                             | Done   |
| Documentation with the required file names; calibration methods and database schema generated from the code; README and changelog                                                                                                           | Done   |
| Final technical delivery report                                                                                                                                                                                                             | Done   |

The reviews are in [security.md](security.md), [performance.md](performance.md) and
[accessibility.md](accessibility.md); the test suites are described in
[testing.md](testing.md).

## Quality gate for every stage

1. `npx prettier --check .` — the code is formatted.
2. `npm run typecheck` — no TypeScript errors.
3. `npm run lint` — no ESLint errors.
4. `npm test` — all tests pass.
5. `npm run build` — production build succeeds.
6. `npm run test:e2e` — all end-to-end tests pass (since stage 6).
7. Documentation and changelog updated; commit pushed to `main`; owner approval requested.

## Non-negotiable rules applied in every stage

- Never invent readings or PASS results; never treat missing values as zero.
- Never silently change acceptance criteria or raw readings.
- Never confuse Pearson r with R².
- Never treat maintenance thresholds (for example the 1000-hour UV lamp limit) as calibration
  tolerances.
- Never round raw data before calculation.
- Never approve incomplete sessions or issue certificates from incomplete results.
- Unresolved scientific decisions stay configurable and are reported as pending technical
  approval.
- No 21 CFR Part 11 or ISO/IEC 17025 compliance claims.
