# Calibration engine

How the scientific calculation works, from the raw readings entered by the operator
to the decision of a test and of a whole session. The formulas themselves are listed
in [calibration-methods.md](calibration-methods.md); the records are listed in
[database-schema.md](database-schema.md).

## 1. Design rules

1. **The raw data are never altered.** A reading is stored exactly as entered, a
   missing value stays missing and is never replaced by zero, and no value is rounded.
2. **Decimal arithmetic.** Every calculation runs on decimal.js values with 34
   significant digits and `ROUND_HALF_UP`. A JavaScript number is converted to the
   decimal value of its shortest round-trip representation (`10.05`, not
   `10.049999999999999`). Numbers become JavaScript numbers again only when a result
   is stored or displayed; a comparison against an acceptance limit is always made on
   the decimal value.
3. **One independent module per test.** The nine modules in
   `src/domain/calibration/engine/modules/` do not import each other and do not touch
   the database. Each one declares its inputs, its raw-reading table, its validation,
   its calculation and its graphs. Adding or changing a test does not touch the others.
4. **No limit inside a module.** An acceptance limit belongs to a criterion record
   that is stored, versioned and approved. The engine only compares.
5. **Everything is traceable.** Every stored result carries its formula text, the
   formula version of the test, the engine version, the method revision and an
   immutable snapshot of the criterion that produced its decision.
6. **A test that cannot be calculated is not calculated.** It is reported as blocked,
   with the reasons, keeps the status "not executed", and the session can then never
   reach an overall PASS.

## 2. Files

| File                                     | Role                                                                                                |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `engine/decimal.ts`                      | Decimal settings, conversion of raw values, display formatting                                      |
| `engine/statistics.ts`                   | Mean, sample standard deviation, %RSD, largest absolute value, linear regression                    |
| `engine/calc.ts`                         | Helpers used by the modules: required values, division, criterion lookup, limit text, `parameter()` |
| `engine/structure.ts`                    | Structural validation of inputs and of the raw-reading table                                        |
| `engine/types.ts`                        | Input, column, row, calculated parameter, graph and issue types                                     |
| `engine/registry.ts`                     | `TEST_MODULES` and `getTestModule(testCode)`                                                        |
| `engine/modules/hplc01.ts` … `hplc09.ts` | The nine tests                                                                                      |
| `engine/evaluate.ts`                     | Comparison of a parameter with its criterion, criterion snapshot                                    |
| `engine/decision.ts`                     | Decision of a test and overall status of a session                                                  |
| `engine/graphSpec.ts`                    | Parsing of a stored graph specification                                                             |
| `engine/inspect.ts`                      | `inspectTestData`: "can this test be calculated?" without the database                              |
| `engine/testContent.ts`                  | Texts shown for each test (purpose, structure)                                                      |
| `calibrationEngine.ts`                   | `calibrationEngine.run`: the "RUN CALIBRATION" action, in one transaction                           |
| `dataEntryService.ts`                    | `dataEntryService.saveTestData`: validation and storage of raw data                                 |
| `../test/hplcData.ts`                    | Valid fixtures of the nine tests, used by the tests and by the end-to-end suite                     |

## 3. From a reading to a decision

```
operator → dataEntryService.saveTestData → raw_readings, calibration_tests.inputs
                                             │
                                  calibrationEngine.run
                                             │
        for each test (module of the test)   │
          validate  ── blocking issue ──► blockTest (NOT_EXECUTED, audit event)
          calculate ── EngineDataError ─► blockTest
          evaluateParameter (against the frozen criteria)
          decideTest
                                             │
        evaluateOverall ──► session.overallStatus, officialDecision = PROVISIONAL
```

### 3.1 Data entry

`dataEntryService.saveTestData(sessionId, testCode, payload, actor)` requires the
permission `session:enter-data`. The payload is the complete set of rows of the test;
a row that is not part of the payload is removed. A draft may be incomplete.

Each value is checked before it is written. The checks are the same as the structural
checks of the engine, so a value that is accepted by the form is never rejected later
for a structural reason:

- unknown input fields, unknown rows and unknown columns are rejected;
- a boolean is stored only as `true` (an unchecked box is a missing value, not `false`);
- a number must be finite and inside the bounds of its column or field;
- a date must be written `YYYY-MM-DD`;
- a text is limited in length.

Nothing is written when a check fails. When the data of a test that has already been
calculated change, the derived results and graphs are removed, the session returns to
"in progress", and the audit trail records the previous values of every changed row.

### 3.2 Validation

`module.validate(data)` returns a list of issues; an issue with severity `ERROR`
blocks the calculation, a `WARNING` is reported and stored but does not block. The
structural part (`validateStructure`) checks the table: the rows that must exist, the
values that are fixed by the measurement structure, required cells, numbers, bounds,
dates, options and text lengths. Each module adds its own scientific checks.

`inspectTestData(testCode, data)` runs the same validation without touching the
database and answers the question shown in the data-entry screen: "can this test be
calculated with the data entered so far, and if not, what is missing?"

### 3.3 Calculation

`module.calculate(data, criteria)` returns the calculated parameters, the graphs and
the warnings. It has no access to the database and does not read the limits: the
criteria are passed in so that the module can name the setpoints or the reference
lines of its graphs (for example the "set + 1%" line of the flow-rate graphs).

A condition that makes a calculation meaningless — a zero denominator, zero variance
in a regression, an ambiguous maximum — raises `EngineDataError` (or is reported as a
blocking issue by `validate`). The engine turns it into a blocked test.

### 3.4 Evaluation against a criterion

`evaluateParameter(parameter, criterion)` compares one calculated value with the
criterion that has the same `parameterKey`:

- no criterion: the value is stored with the outcome `NOT_EVALUATED`;
- a criterion that is not configured or not approved: `NOT_EVALUATED`, with a note;
- a value that cannot be compared with the limit: `NOT_EVALUATED`, with a note;
- otherwise `MEETS` or `DOES_NOT_MEET`; the value actually compared (`evaluatedValue`)
  depends on the evaluation mode of the criterion (`DIRECT`,
  `ABSOLUTE_DEVIATION`, `PERCENTAGE_DEVIATION`).

The snapshot stored with the result (`buildCriterionSnapshot`) is a copy of the
criterion at the time of the calculation: code, revision, limit, unit, scope,
approval status. A later revision of the criterion never changes a past result.

### 3.5 Decision of a test

`decideTest(evaluations)` looks only at the mandatory criteria:

| Mandatory criteria                        | Outcome         | Decision         |
| ----------------------------------------- | --------------- | ---------------- |
| at least one `DOES_NOT_MEET`              | `DOES_NOT_MEET` | `FAIL`           |
| none failed, at least one `NOT_EVALUATED` | `INDETERMINATE` | `PENDING_REVIEW` |
| all `MEETS`                               | `MEETS`         | `PASS`           |

Every failed or unresolved mandatory criterion produces a reason, in English and
Arabic, with the value, the unit and the limit.

### 3.6 Overall status of a session

`evaluateOverall(tests, compatibilityStatus)` returns `PASS` only when all of the
following are true; otherwise it returns the reasons:

- the nine tests are executed (none is `NOT_EXECUTED`);
- no test has the decision `FAIL`;
- no test is `PENDING_REVIEW`;
- every mandatory criterion applied is `APPROVED`;
- the compatibility of the instrument with the method is `VERIFIED`.

| Situation                | Overall status   |
| ------------------------ | ---------------- |
| no test calculated       | `NOT_EVALUATED`  |
| at least one test `FAIL` | `FAIL`           |
| anything else missing    | `PENDING_REVIEW` |
| everything satisfied     | `PASS`           |

The overall status is provisional. `officialDecision` becomes `OFFICIAL_PASS` or
`OFFICIAL_FAIL` only when the approval workflow records a decision
(see [audit-trail.md](audit-trail.md)).

### 3.7 What `calibrationEngine.run` stores

`calibrationEngine.run(sessionId, actor)` requires `session:calculate` and runs in a
single IndexedDB transaction over the session, tests, raw readings, results, graphs,
criteria, device and audit tables. Steps 1 to 3 of the workflow must be complete and
the session must still be editable.

For each test it:

1. reads the raw readings and the frozen criteria of the test (`criteriaIds`);
2. validates; a test with no frozen criterion or with a criterion that no longer
   exists is blocked (`CRITERIA_NOT_FROZEN`, `CRITERION_MISSING`);
3. calculates, evaluates and decides;
4. replaces the previous results and graphs of the test — the raw readings are never
   touched;
5. records an audit event with the decision, the number of parameters and graphs, the
   warnings, the engine and formula versions and the code and revision of every
   criterion used.

A blocked test is reset to `NOT_STARTED` (no data) or `IN_PROGRESS` (partial data),
with the decision `NOT_EXECUTED`, and is recorded as blocked with the codes of its
issues. A mandatory criterion that has no calculated value in the test blocks the
test (`CRITERION_NOT_CALCULATED`).

When all tests are calculated, the session becomes `CALCULATED`, the calculation steps
of the workflow are completed and `officialDecision` is set to `PROVISIONAL`; otherwise
the session stays `IN_PROGRESS` with `officialDecision = NONE`. The transaction
commits everything or nothing.

## 4. Shared statistics (`engine/statistics.ts`)

| Function                   | Definition                                                         | Refuses                                                                                                           |
| -------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `divide(a, b)` (`calc.ts`) | a ÷ b                                                              | b = 0 (`DIVISION_BY_ZERO`)                                                                                        |
| `mean(values)`             | Σx ÷ n                                                             | an empty list (`NO_VALUES`)                                                                                       |
| `summarize(values)`        | mean, sample standard deviation with n − 1, %RSD, minimum, maximum | fewer than 2 values (`INSUFFICIENT_READINGS`)                                                                     |
| %RSD                       | (SD ÷ mean) × 100                                                  | mean = 0 → `null`                                                                                                 |
| `maxAbsolute(values)`      | largest absolute value                                             | an empty list (`NO_VALUES`)                                                                                       |
| `linearRegression(points)` | slope, intercept, Pearson r, R², predicted values, residuals       | fewer than 2 points (`INSUFFICIENT_READINGS`), zero variance in x (`ZERO_VARIANCE_X`) or in y (`ZERO_VARIANCE_Y`) |
| r                          | clamped to the interval −1 … 1                                     | —                                                                                                                 |

R² is reported as `r²`, as a separate value from r.

## 5. Issues

| Code                       | Severity | Meaning                                                                                       |
| -------------------------- | -------- | --------------------------------------------------------------------------------------------- |
| `NO_DATA`                  | error    | nothing has been entered for the test                                                         |
| `MISSING_ROW`              | error    | a row required by the measurement structure is absent                                         |
| `UNKNOWN_ROW`              | error    | a row that is not part of the structure was submitted                                         |
| `DUPLICATE_ROW`            | error    | the same row was submitted twice                                                              |
| `STRUCTURE_MISMATCH`       | error    | a value that is fixed by the structure was changed                                            |
| `MISSING_VALUE`            | error    | a required cell is empty                                                                      |
| `INVALID_NUMBER`           | error    | a cell that must be a number is not one                                                       |
| `INVALID_TEXT`             | error    | a cell that must be a text is not one                                                         |
| `IMPOSSIBLE_VALUE`         | error    | a value is outside the sanity bounds of its column or field                                   |
| `MISSING_INPUT`            | error    | a required input field is empty                                                               |
| `INVALID_INPUT`            | error    | an input field has a wrong type, an unknown option, a text that is too long or is not allowed |
| `INVALID_OPTION`           | error    | a value is not one of the options of the field                                                |
| `INVALID_DATE`             | error    | a date is not written `YYYY-MM-DD`                                                            |
| `TEXT_TOO_LONG`            | error    | a text exceeds the maximum length                                                             |
| `CONFIRMATION_REQUIRED`    | error    | a confirmation box is not ticked                                                              |
| `NO_VALUES`                | error    | no value is available for a mean or a comparison                                              |
| `INSUFFICIENT_READINGS`    | error    | fewer than two values for a standard deviation or a regression                                |
| `ZERO_VARIANCE_X`          | error    | the independent values of a regression do not vary                                            |
| `ZERO_VARIANCE_Y`          | error    | the measured responses of a regression do not vary                                            |
| `DIVISION_BY_ZERO`         | error    | a denominator is zero (HPLC-08 high-concentration area, HPLC-09 equal 0% and 100% responses)  |
| `AMBIGUOUS_MAXIMUM`        | error    | HPLC-05: the maximum response occurs at more than one wavelength                              |
| `CAPACITY_EXCEEDED`        | error    | HPLC-07: the configured maximum injection volume is below the volume required by the test     |
| `CRITERIA_NOT_FROZEN`      | error    | no acceptance criterion is frozen for the test                                                |
| `CRITERION_MISSING`        | error    | a frozen criterion no longer exists                                                           |
| `CRITERION_NOT_CALCULATED` | error    | a mandatory criterion has no calculated value in the test                                     |
| `COUNTER_DECREASED`        | warning  | HPLC-02: the previous recorded hours exceed the accumulated hours                             |
| `BLANK_EXCEEDS_HIGH`       | warning  | HPLC-08: the blank peak area exceeds the high-concentration peak area                         |

## 6. Versions

| Version                | Value                          | Meaning                                                                |
| ---------------------- | ------------------------------ | ---------------------------------------------------------------------- |
| `ENGINE_VERSION`       | `1.0.0`                        | The engine as a whole; stored with every result, graph and test        |
| `formulaVersion`       | `1.0`                          | Each test module has its own formula version; stored with every result |
| `INPUT_SCHEMA_VERSION` | `1`                            | Shape of the stored raw data                                           |
| method revision        | `methodCode` + `methodVersion` | The calibration method in force, copied into every result              |

Any change to a formula must change the `formulaVersion` of the test; any change to
the evaluation rules must change `ENGINE_VERSION`.

## 7. Tests

| Suite                      | File                                                   | What it proves                                                                                    |
| -------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Formula vectors            | `src/domain/calibration/engine/formulaVectors.test.ts` | 40 vectors computed independently in Python (`decimal` module) agree with the engine to 1 × 10⁻²⁸ |
| Engine                     | `src/domain/calibration/engine/*.test.ts`              | statistics, structure, inspection, evaluation, decisions, the nine modules                        |
| Data entry and calculation | `src/domain/calibration/*.test.ts`                     | storage rules, blocking issues, invalidation of a calculation, transactions                       |
| End to end                 | `e2e/calibration.e2e.ts`, `e2e/validation.e2e.ts`      | the sixteen-step scenario in the browser, rejection of impossible values                          |
