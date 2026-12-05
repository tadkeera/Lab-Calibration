# Testing

How the application is tested: the levels, the tools, the commands, what each suite
proves, and the rules that keep the tests meaningful.

## 1. Levels

| Level                | Tool                                                               | Environment                                   | What it proves                                                                                             |
| -------------------- | ------------------------------------------------------------------ | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Unit and integration | Vitest 3, Testing Library, `fake-indexeddb`, jsdom                 | Node                                          | The domain rules, the calculation engine, the storage, the components                                      |
| End to end           | Playwright 1.65 (Chromium)                                         | The production build served by `vite preview` | The real interface in a real browser: service worker, Content Security Policy, PDF export, offline, mobile |
| Accessibility        | `@axe-core/playwright` 4.14 (axe-core) inside the end-to-end suite | The production build                          | WCAG 2.1 level A and AA on every page, in both themes and both languages, on desktop and on a phone        |

The end-to-end tests run against the **production build**, never against the
development server, because the offline behaviour they verify (service worker,
precache, Content Security Policy) only exists in that build.

## 2. Commands

| Command                          | What it does                                           |
| -------------------------------- | ------------------------------------------------------ |
| `npm test`                       | All unit and integration tests                         |
| `npm run test:watch`             | The same, in watch mode                                |
| `npm run typecheck`              | `tsc --noEmit`                                         |
| `npm run lint`                   | ESLint                                                 |
| `npm run format:check`           | Prettier, without writing                              |
| `npm run build`                  | Type check, then the production build                  |
| `npm run validate`               | Type check, lint, unit tests, build                    |
| `npm run test:e2e`               | Builds, serves the build and runs the Playwright suite |
| `npm run test:e2e -- --grep "…"` | Runs a subset of the Playwright suite                  |
| `npm run docs:generate`          | Regenerates the three generated documents              |

`npm run test:e2e` starts its own server (`npm run build && npm run preview`) unless
one is already listening on the port (`E2E_PORT`, 4173 by default). On a machine with
little memory, stop any preview server before the run so that the build is fresh.

Useful environment variables: `PLAYWRIGHT_BROWSERS_PATH` (where the browsers are
installed), `PLAYWRIGHT_OUTPUT_DIR` (where traces and screenshots of failed runs are
written; `/tmp/sbdma-playwright-results` by default), `E2E_BASE_URL`.

## 3. Unit and integration tests

37 files, 395 tests. They live next to the code they test (`*.test.ts`,
`*.test.tsx`) and run in jsdom with an in-memory IndexedDB (`fake-indexeddb`).

| Area          | Files                                                                                                              | What is proven                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Engine        | `src/domain/calibration/engine/*.test.ts`                                                                          | Formula vectors, statistics, structure validation, inspection, evaluation, decisions, the nine modules |
| Calibration   | `src/domain/calibration/*.test.ts`                                                                                 | Sessions, data entry, calculation, approval, storage failures                                          |
| Criteria      | `src/domain/criteria/*.test.ts`                                                                                    | Seed, service, governance rules                                                                        |
| Backup        | `src/domain/backup/*.test.ts`                                                                                      | File validation, export, inspection, merge and replace                                                 |
| Reports       | `src/domain/reports/*.test.ts`                                                                                     | Certificate rules, generation record, session exports                                                  |
| Other domains | `src/domain/{audit,attachments,devices,identity,reference-documents,reference-equipment}/*.test.ts`                | Each service                                                                                           |
| Database      | `src/core/db/database.test.ts`                                                                                     | Schema, indexes, unique keys, transaction rollback                                                     |
| Interface     | `src/app/*.test.tsx`, `src/app/providers/*.test.tsx`, `src/features/**/*.test.tsx`, `src/components/**/*.test.tsx` | Rendering, dialogs, navigation, the accessibility fix of the component library                         |
| PWA           | `src/pwa/serviceWorker.test.ts`                                                                                    | Only the caches of this application are listed and deleted                                             |

### 3.1 Test helpers

| File                   | What it provides                                                                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/test/setup.ts`    | `fake-indexeddb`, jest-dom matchers, the browser APIs jsdom lacks (`matchMedia`, `ResizeObserver`, …)                                                                                             |
| `src/test/database.ts` | `resetDatabase()` — empties every table and applies the seed again, without closing the database; `actorFor(userId)`; the ids `ENGINEER_ID`, `MANAGER_ID`, `ADMIN_ID`                             |
| `src/test/hplcData.ts` | Valid data for the nine tests: `inputsFor`, `validReadings`, `validTestData`, `validSessionData`                                                                                                  |
| `src/test/session.ts`  | `createSessionAtStep4()`, `enterAllData()`, `createCalculatedSession()`, `createSubmittedSession()`, `createCorrectionRequestedSession()`, `makeOverallPassPossible()`, `createApprovedSession()` |

An approved session built by the helpers contains 9 tests, 73 readings, 183 results,
18 graphs, 3 approval records and 14 criteria.

### 3.2 Formula vectors

`src/domain/calibration/engine/formulaVectors.test.ts` holds 40 vectors that were
computed **independently** in Python with the `decimal` module and compared with the
engine to a tolerance of 1 × 10⁻²⁸. They cover the mean, the sample standard
deviation, %RSD, the regression (slope, intercept, r, R², residuals) and the formulas
of the tests. A change of a formula that is not mathematically equivalent fails this
suite.

### 3.3 Conventions

- Every test that touches the database starts from `resetDatabase()`.
- A test never depends on the tests that run before it: the whole suite passes with a
  shuffled order (`npx vitest run --sequence.shuffle`).
- A test asserts on behaviour (what is stored, what is returned, what error is
  thrown), not on the calls of a mock.
- An expected error is asserted by its type and, for a `ValidationError`, by its
  `issues`; the message of a `ValidationError` is deliberately generic.

## 4. End-to-end tests

7 files, 34 tests. One worker, no parallelism: the tests share one machine and the
certificate export is memory hungry. Viewport 1440 × 900, locale `en-US`, time zone
`Asia/Aden`.

| File                   | Tests | What is proven                                                                                                                                                           |
| ---------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `calibration.e2e.ts`   | 1     | The complete sixteen-step scenario (section 5)                                                                                                                           |
| `validation.e2e.ts`    | 3     | Missing values are listed and block the calculation; a value outside the plausible range is refused and nothing is written; a zero denominator blocks the test           |
| `resilience.e2e.ts`    | 2     | A full storage reports the failure, writes nothing and recovers; a damaged, modified or newer backup file is never restored, a clean merge restores the expected records |
| `offline.e2e.ts`       | 1     | A refresh and a network outage neither lose data nor block the work                                                                                                      |
| `mobile.e2e.ts`        | 1     | The calibration can be recorded on a phone (390 × 844): drawer, dialog width, table scroller, no horizontal overflow                                                     |
| `security.e2e.ts`      | 5     | The Content Security Policy is present and enforced, every page and dialog works under it, no credential is in the bundle, only PDF files are accepted as attachments    |
| `accessibility.e2e.ts` | 21    | No accessibility violation on the pages, the dialogs and the forms, on desktop and on a phone; the reduced-motion setting removes transitions and animations             |

### 4.1 The shared fixtures

Every end-to-end file imports `test` from `e2e/helpers/app.ts`. This `test` adds two
automatic checks that apply to **every** test, whatever the test itself asserts:

- **Content Security Policy.** A console message about the policy, or a
  `securitypolicyviolation` event, in any page of the test, fails the test — unless
  the test provokes violations on purpose and announces them with
  `policy.expected = true`.
- **No request leaves the workstation.** A request to an origin other than the
  application (or to a `data:` / `blob:` URL created in the page) fails the test —
  unless the test announces it with `requests.allowExternal = true`.

The helpers drive the application the way an operator does: by the visible controls,
with accessible roles and labels. The only direct access to the browser storage is
`readStore`, used to verify what was actually persisted in IndexedDB.

| Helper                               | Purpose                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| `openApp(page, path)`                | Opens a route and waits until the database is ready                                |
| `navigate(page, label)`              | Uses the primary navigation                                                        |
| `switchProfile(page, name)`          | Switches the local profile                                                         |
| `startSession(page)`                 | Registers an instrument, starts its calibration and confirms the first three steps |
| `fillTest`, `setField`, `selectTest` | Data entry                                                                         |
| `expectMessage(page, text, action)`  | Runs an action and waits for its confirmation message                              |
| `readStore`, `countWhere`            | Reads an IndexedDB store                                                           |
| `settle(page)`                       | Waits for the opening animations of a dialog to finish                             |
| `trackErrors(page)`                  | Fails the test on an uncaught error or a console error                             |
| `waitForServiceWorker(page)`         | Waits until the worker controls the page                                           |

### 4.2 Accessibility scans

`accessibility.e2e.ts` runs axe-core with the WCAG 2.1 A and AA rule sets on every
page in the light and the dark theme, in English and in Arabic, on the dialogs and
forms of the main entities, and on the phone layout.

The last audit (axe-core 4.14.1) found and fixed:

| Violation                     | Cause                                                                | Fix                                                                                                        |
| ----------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `color-contrast`              | Secondary text and warning colours below 4.5:1                       | New theme tokens; `colorWarning` `#8a5a00` (5.93:1 on white); `StatusTag` colours reworked for both themes |
| `label-content-name-mismatch` | Buttons whose accessible name did not contain their visible text     | Accessible names aligned with the visible text                                                             |
| `label`                       | Form controls without a label                                        | Labels and ids added to the test-data form                                                                 |
| `button-name`                 | Buttons with an icon only                                            | `aria-label` added                                                                                         |
| `aria-allowed-attr`           | The component library put `aria-required` on the wrapper of a select | `ThirdPartyAriaFix` moves it to the combobox                                                               |
| `aria-progressbar-name`       | Progress bar without a name                                          | Name added                                                                                                 |
| `aria-required-children`      | The tab list role was on an element that also held the "more" button | `ThirdPartyAriaFix` moves `role="tablist"` to the list itself                                              |

Result: 50 scans in light theme, 26 in dark theme and 17 on a phone, with no
violation. `src/app/providers/ThirdPartyAriaFix.tsx` and its test document the fix.

## 5. The sixteen-step scenario

`calibration.e2e.ts` drives the real interface from an empty database to a
certificate, then closes and reopens the application.

| Step  | Action                                                                                                      | What is checked                                                                             |
| ----- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| —     | The manager approves the pending acceptance criteria and records the compatibility review of the instrument | The prerequisites of an official decision                                                   |
| 1–4   | Open LAB DEVICE, register the HPLC, save it, open its details                                               | The instrument is stored                                                                    |
| 5     | Start the calibration                                                                                       | The session is created with its eleven workflow steps                                       |
| 6     | Enter the nine datasets                                                                                     | Every input is accepted                                                                     |
| 7     | Enter 30 flow readings                                                                                      | 30 raw readings are stored                                                                  |
| 8     | Execute the calibration                                                                                     | 73 readings, 183 results, 18 graphs; overall status PASS                                    |
| 9–10  | Review the results and the graphs                                                                           | The review pages show the stored values                                                     |
| 11    | Submit for approval                                                                                         | Status SUBMITTED, an approval record is written                                             |
| 12    | Approve                                                                                                     | Status APPROVED, official decision, the instrument becomes calibrated                       |
| 13    | Generate the PDF                                                                                            | A certificate is downloaded, starts with `%PDF-`, is larger than 500 kB, one notice appears |
| 14–16 | Close the application, reopen it, verify the data                                                           | The data persisted                                                                          |

The expected counts come from `e2e/data/hplc.ts` and are compared with the content of
IndexedDB, not only with what the page shows.

## 6. Quality gate

A change is ready to merge when all of the following pass on the working tree:

1. `npx prettier --check .`
2. `npm run typecheck`
3. `npm run lint`
4. `npm test`
5. `npm run build`
6. `npm run test:e2e`

The deployment workflow (`.github/workflows/deploy-pages.yml`) runs steps 2 to 5 on
every push to `main`; the end-to-end suite is run on the workstation before the merge.

## 7. Measured results

| Suite                | Result                           | Duration on the test machine (2 GB of memory)                                                                |
| -------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Unit and integration | 37 files, 395 tests, all passing | about 4.5 minutes                                                                                            |
| End to end           | 34 tests, all passing            | 7.4 minutes (the sixteen-step scenario alone takes 1.5 to 5.4 minutes, depending on the load of the machine) |
| Type check           | no error                         | about 10 s                                                                                                   |
| Lint                 | no error or warning              | about 10 s                                                                                                   |

The unit tests dominate the duration because every file that touches the database
recreates and reseeds it. On a machine with more memory the end-to-end suite can run
with more than one worker.

## 8. Rules for writing tests

- Test the behaviour a user or a laboratory would rely on, not the implementation.
- Use the fixtures and the helpers; do not duplicate the data of the nine tests.
- An end-to-end test must survive the fixtures of `helpers/app.ts`: it must not
  provoke a policy violation or an external request.
- Wait for the state of the interface (a visible element, a message), not for a fixed
  time. Use `settle` before pressing a key in a dialog that is still opening.
- Do not weaken an assertion to make a test pass: a test that no longer proves what
  it was written for is deleted or fixed.
- A timing-sensitive test must be run several times before it is trusted.
