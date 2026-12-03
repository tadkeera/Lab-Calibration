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

## Stage 3 — Data entry and calculation engine (phases 9–12)

- Raw data entry for HPLC-01 … HPLC-09 with the required number of readings (30 flow-rate
  readings: 10 per setpoint 1.0 / 1.5 / 2.0 mL/min).
- Calculation and statistics engine with decimal arithmetic: mean, sample standard deviation,
  %RSD, regression (Pearson r and R² kept separate), residuals, deviations.
- Graphs from real data only (no sample or illustrative data).
- Result evaluation: PASS / FAIL / PENDING REVIEW with the reason and an immutable criterion
  snapshot for every evaluated limit.

## Stage 4 — Approval workflow (phases 13–15)

- Review and approval by engineer, department manager and administrator: approve, reject,
  request correction.
- Blocking rules: incomplete sessions cannot be approved; pending criteria cannot produce an
  official PASS; instrument-specific method compatibility must be verified.
- Approval centre and full audit of every decision.

## Stage 5 — Reports, certificates, backup, PWA (phases 16–18)

- Calibration report and PDF calibration certificate with the official letterhead.
- Backup and restore of the local database with integrity checks.
- Progressive web app: manifest, service worker, offline operation.

## Stage 6 — Hardening and delivery (phases 19–21)

- Security review, performance review, accessibility review.
- End-to-end tests with Playwright.
- Final technical delivery report.

## Quality gate for every stage

1. `npm run typecheck` — no TypeScript errors.
2. `npm run lint` — no ESLint errors.
3. `npm test` — all tests pass.
4. `npm run build` — production build succeeds.
5. Documentation and changelog updated; commit pushed to `main`; owner approval requested.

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
