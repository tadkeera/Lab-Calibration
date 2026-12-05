# Acceptance-criteria governance

The purpose of the registry is that the system never reduces a calibration to a bare PASS or
FAIL. Every limit that participates in a decision keeps its **source document, page number,
method revision and approval status**, and every evaluated result keeps an immutable snapshot of
the criterion revision that produced it.

## What a criterion stores

| Group          | Fields                                                                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identity       | `code`, `revision`, `testCode`, `parameterKey`, parameter (EN/AR), description (EN/AR)                                                                                                                                               |
| Limit          | `operator` (`LTE`, `GTE`, `LT`, `GT`, `BETWEEN`), `evaluationMode` (`DIRECT`, `ABSOLUTE_DEVIATION`, `PERCENTAGE_DEVIATION`), `limitValue`, `limitMin`, `limitMax`, `unit`, `scope` (`EACH_READING`, `EACH_SETPOINT`, `TEST_OVERALL`) |
| Classification | `criterionClass` (`MEASUREMENT_TOLERANCE`, `MAINTENANCE_THRESHOLD`, `METHOD_VALIDATION`), `mandatory`                                                                                                                                |
| Source         | `sourceDocumentId`, `sourceDocumentCode`, `sourceDocumentTitle`, `sourceRevision`, `sourcePages`, `sourceSection`, `sourceQuote` (verbatim text), transcription document and section                                                 |
| Method         | `methodId`, `methodCode`, `methodVersion`                                                                                                                                                                                            |
| Origin         | `origin` (`SOURCE_DOCUMENT`, `USER_SPECIFIED`, `TECHNICAL_INTERPRETATION`, `PENDING_DECISION`), `ambiguityRefs`                                                                                                                      |
| Lifecycle      | `supersedesId`, `supersededById`, `effectiveFrom`, `effectiveTo`                                                                                                                                                                     |
| Approval       | `approvalStatus`, `approvedBy`, `approvedByName`, `approvalDate`, `approvalNote`                                                                                                                                                     |

## Approval states

| State                        | Meaning                                                        | May support an official PASS? |
| ---------------------------- | -------------------------------------------------------------- | ----------------------------- |
| `APPROVED`                   | Formally approved by the laboratory with approver and date     | Yes                           |
| `PENDING_TECHNICAL_APPROVAL` | Defined but not approved; usable for a provisional result only | No                            |
| `NOT_CONFIGURED`             | No limit defined; the parameter is reported for information    | No                            |
| `SUPERSEDED`                 | Replaced by a newer revision; kept for traceability            | No                            |

All 14 criteria shipped with the application are unapproved. Their quotations and page
references were verified verbatim against the 32-page PDF supplied by the laboratory on
2026-12-04. The document states that it is a working template and not an approved SOP, and
page 32 requires that no overall PASS is issued until the source discrepancies are resolved and
the acceptance criteria are confirmed in the approved SOP.

## Revisions are append-only

Editing a criterion never mutates the stored record:

1. A new revision _n + 1_ is created with the new content and `approvalStatus =
PENDING_TECHNICAL_APPROVAL`.
2. Revision _n_ becomes `SUPERSEDED`, receives `supersededById` and an `effectiveTo` timestamp.
3. An audit event records the previous value, the new value and the reason for the change.

A superseded revision cannot be revised or approved again. A criterion without a limit cannot be
approved. Withdrawing an approval requires a reason and returns the criterion to
`PENDING_TECHNICAL_APPROVAL`.

## Permissions

| Action                       | Permission           | Role                              |
| ---------------------------- | -------------------- | --------------------------------- |
| Create or revise a criterion | `criteria:configure` | Department manager, administrator |
| Approve or withdraw approval | `criteria:approve`   | Department manager                |

The administrator does not hold technical approval permissions (separation of duties).

## Scientific safeguards encoded in the seed

- **Pearson r and R² are separate parameters.** For HPLC-06 and HPLC-07 the mandatory criterion
  is Pearson r ≥ 0.99; R² is seeded as an informational parameter without a limit.
- **The UV lamp limit is a maintenance threshold.** The configurable 1000-hour limit (specified
  by the project owner in place of the historical 2000 hours) is classified
  `MAINTENANCE_THRESHOLD` and is never treated as a calibration tolerance.
- **Technical interpretations are visible.** The HPLC-09 gradient deviation (percentage points
  versus relative percent, AMB-01) is stored with origin `TECHNICAL_INTERPRETATION` and remains
  unapproved.
- **Flow rate.** The mandatory criterion applies to each of the 30 readings (10 per setpoint);
  the per-setpoint %RSD limit is not configured because the reference does not define one
  (AMB-12).
- **Instrument compatibility.** The seeded method references a Shimadzu LC-2030 PLUS while the
  registered instrument is a PerkinElmer. The method stays in `DRAFT` and official approval is
  blocked until instrument-specific compatibility is verified.

Each criterion also records the section of the master engineering prompt in which the
requirement was first transcribed, so the path from the source document to the application is
complete. The complete list of seeded criteria with their sources is in
[04-hplc-test-catalogue.md](04-hplc-test-catalogue.md); the open decisions are in
[03-requirements-and-ambiguity-register.md](03-requirements-and-ambiguity-register.md).
