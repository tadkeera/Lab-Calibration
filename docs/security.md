# Security, limitations and compliance statement

## 1. Security model

The application runs entirely in the browser of the workstation where it is installed.
Data is stored in the browser's IndexedDB and in localStorage (UI preferences and the
active profile only).

| Aspect                  | Implementation                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication          | **None.** Selecting a local profile identifies the operator for the audit trail; it is not a login and provides no access control against a person with access to the workstation.                                                                                                                                                                                                                |
| Authorisation           | Role-based permission checks inside domain services (`requirePermission`). They record which profile performed each action; they do not protect against a local attacker.                                                                                                                                                                                                                         |
| Electronic signature    | Recording an approval in the browser is an attributed action, not a server-enforced electronic signature. The approval dialog states this before the decision is confirmed.                                                                                                                                                                                                                       |
| Transport               | No laboratory data is transmitted; the application makes no request to any other origin. When hosted, the static site should be served over HTTPS.                                                                                                                                                                                                                                                |
| Content Security Policy | The production build carries a strict policy in its `index.html` (section 2).                                                                                                                                                                                                                                                                                                                     |
| File integrity          | Attached source documents must be PDF files (checked by their first bytes), are limited to 50 MB, and are stored with a SHA-256 hash that is shown in the interface and written to the audit trail.                                                                                                                                                                                               |
| Audit trail             | Append-only event log; the application exposes no update or delete path for audit events.                                                                                                                                                                                                                                                                                                         |
| Backups                 | Backup files are produced locally, are **not encrypted** and are the laboratory's responsibility to store securely. Their integrity is checked with a SHA-256 hash of the canonical payload and of every attachment; a restore is refused when a hash does not match, when a record carries a `__proto__` property, when the file is larger than 256 MB or when it was written by a newer schema. |

### Roles

| Role                           | Permissions                                                                                                            |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Calibration Engineer           | Registers instruments, enters readings, executes tests, submits calibrations, views the audit trail                    |
| Calibration Department Manager | Reviews and approves, verifies instrument compatibility, configures and approves criteria, manages reference equipment |
| System Administrator           | Every permission, including the technical approvals (owner decision of 2026-12-04)                                     |

The permissions of a role are defined in code (`src/domain/shared/permissions.ts`) and are not
editable from the interface. Permissions are enforced in the browser only.

## 2. Content Security Policy

The policy is defined in `src/core/config/contentSecurityPolicy.ts` and written into the
built `index.html` by the build. The development server is left without it because it
injects an inline module script for hot reloading.

```
default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self';
style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:;
connect-src 'self' data: blob:; frame-src 'self' blob:; worker-src 'self';
manifest-src 'self'; form-action 'self'
```

| Directive                                                    | Why                                                                                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `script-src 'self'`                                          | Only the application bundles run. The build emits no inline script, so no `'unsafe-inline'`, hash or nonce is needed.                             |
| `style-src 'self' 'unsafe-inline'`                           | The component library creates `<style>` elements at runtime and writes style attributes during animations. Inline styles cannot execute script.   |
| `img-src`, `font-src`, `connect-src`                         | `data:` and `blob:` are needed by the QR code, the PDF preview and the page rasteriser used for PDF export. No remote origin is allowed anywhere. |
| `frame-src 'self' blob:`                                     | The preview of a report or certificate shows the generated PDF in an `<iframe>` of a `blob:` URL.                                                 |
| `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` | No plugin content, no base-tag redirection, no form submission to another origin.                                                                 |

**Why a `<meta>` element.** A static host such as GitHub Pages cannot send response
headers, and the application must run from any sub-path, so the policy travels with the
document.

**What it cannot do.** `frame-ancestors`, `X-Frame-Options` and HSTS are only honoured
in response headers. A server that hosts the application for the laboratory should add
(section 7):

```
Content-Security-Policy: frame-ancestors 'none'
X-Frame-Options: DENY
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
```

The document itself sends `referrer` = `no-referrer`.

**Limits.** `'self'` is the origin (scheme, host, port), not the folder of the
application. On a shared host such as `github.io` every site of the same account shares
that origin, so the policy protects against injected content and against requests to
other origins, not against another site of the same account.

**How it is verified.** `e2e/security.e2e.ts` proves in a real browser that the policy
is present in the built page, that an injected inline script and an image of another
origin are blocked, that every page, dialog and language works under the policy, and
that the production bundle contains no credential. The fixtures of
`e2e/helpers/app.ts` extend the check to every other end-to-end test: a console message
about the Content Security Policy, a `securitypolicyviolation` event, or a request to
another origin fails the test.

## 3. Security review of stage 6

The review was made on 2026-12-04 against the source, the production build and the
browser. It found and fixed the following.

| #   | Finding                                                                                                                                                             | Fix                                                                                                                                       | Evidence                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | No Content Security Policy: any script injected into the page would run with the rights of the application.                                                         | The policy of section 2 is written into the built document.                                                                               | `e2e/security.e2e.ts`, 5 tests                                             |
| 2   | An attached file was trusted by its declared MIME type; a file renamed to `.pdf` with HTML content could be opened as an HTML document of the application's origin. | The first five bytes must be `%PDF-` at upload and again when the file is opened; the stored and opened type is always `application/pdf`. | `src/domain/attachments/attachmentsService.test.ts`, `e2e/security.e2e.ts` |
| 3   | A backup file was parsed with `JSON.parse`, which makes `__proto__` an own property of the parsed object.                                                           | A record or table that carries a `__proto__` property is refused (`hasUnsafeProperty`).                                                   | `src/domain/backup/backupFile.test.ts`, `storageFailures.test.ts`          |
| 4   | A backup file of any size was read into memory.                                                                                                                     | Files larger than 256 MB are refused before they are read.                                                                                | `src/domain/backup/backupFile.test.ts`                                     |
| 5   | The offline cache settings listed and deleted every cache of the origin, including the caches of another site hosted on the same origin.                            | Only caches whose name starts with `workbox-` and ends with the scope of this registration are listed and deleted.                        | `src/pwa/serviceWorker.test.ts`                                            |
| 6   | The document sent the full referrer to the host.                                                                                                                    | `referrer` = `no-referrer`.                                                                                                               | `index.html`                                                               |
| 7   | Animations and transitions ran for operators who asked their system for reduced motion.                                                                             | A `prefers-reduced-motion` block in `src/styles/global.css`.                                                                              | manual review                                                              |

Checked and found sound:

- **Injection.** No `eval`, `new Function`, `innerHTML`, `outerHTML`,
  `insertAdjacentHTML`, `dangerouslySetInnerHTML` or `Object.assign` call in `src`. All
  text is rendered by React; the only `<iframe>` shows a PDF of a `blob:` URL that the
  application generated itself.
- **Network.** No `fetch`, `XMLHttpRequest`, `WebSocket` or `sendBeacon` in `src`.
- **Secrets.** No credential in the source or in the bundle (test 4 of the security
  suite). The only environment-specific value is the version from `package.json`.
- **Storage.** `localStorage` holds four values: the language and the theme (one
  preferences object), the active profile id and the collapsed state of the sidebar.
  IndexedDB holds the laboratory data, unencrypted, as the browser stores it.
- **Dependencies.** No runtime dependency was added in stage 6.

## 4. Data protection

- Clearing the browser's site data deletes the local database. Regular backups are essential;
  they are exported from Backup and restore by the System Administrator.
- A backup contains every record of the workstation in plain text, including the audit trail and
  the attachments. Anyone who can read the file can read the laboratory data.
- The database is per browser profile and per device; there is no synchronisation between
  devices and no cloud storage.
- Anyone with access to the browser profile can read and alter the IndexedDB stores with
  the developer tools. The audit trail is append-only through the application, not
  through the browser.

## 5. Compliance statement

The system is a laboratory tool that supports good documentation practice. It **does not claim**
compliance with 21 CFR Part 11, EU GMP Annex 11 or ISO/IEC 17025. Any regulatory use requires
the laboratory's own validation and qualification.

An approval, a rejection or a correction request is recorded with the active local profile,
the role, the timestamp, the session revision and the reason. Because the profile is selected
in the browser and is not authenticated, this record is an attributed entry in a local,
append-only log: it is not a legally binding electronic signature, and anyone with access to
the workstation or to the browser profile can alter the underlying storage.

## 6. Limitations

### Scientific limitations

- The authoritative reference (32-page PDF) was supplied on 2026-12-04 and every seeded
  quotation and page reference was verified against it. The document is a working template, not
  an approved SOP, so all criteria remain `PENDING_TECHNICAL_APPROVAL` until the laboratory
  approves them. The PDF is not distributed with the application; attach it to the document
  record so reviewers can open the cited pages.
- Twenty of the twenty-one registered scientific decisions are open (see the ambiguity
  register). The software does not resolve them; it records the current behaviour and the
  decision required. AMB-21 records that the reference defines no calibration interval, so an
  approved calibration sets the calibration date of the instrument and leaves the next due
  date empty.
- The calibration method is a draft and references a Shimadzu LC-2030 PLUS while the registered
  instrument is a PerkinElmer. Methods are not assumed to transfer between instruments.

### Operational limitations

- No laboratory data is seeded; the system starts empty.
- A certificate can only be issued for an approved or superseded calibration that carries an
  official decision; every other calibration produces a report. The PDF is a rasterised image of
  each page: its text is not selectable or searchable. The QR code of a certificate does not
  link to an online verification service.
- The application can be installed and works offline after the first load; the service worker
  requires HTTPS or localhost. A new version is activated only when the operator accepts the
  update.
- A calculated session reports PASS only as an overall status of the calculation, and only when
  every mandatory criterion is approved and the instrument compatibility is verified. With the
  seeded criteria (all pending technical approval) the overall status is PENDING REVIEW and the
  approval is blocked: the calibration can only be rejected or returned for a correction.
- An approved session is locked. A correction of an approved calibration requires a new
  calibration session; the approved record is superseded and kept.
- An instrument cannot receive an official approval until its method compatibility has been
  verified by the technical reviewer; the automatic assessment never marks compatibility as
  verified.
- The production build loads the Ant Design library as a separate cached chunk of about 1.35 MB
  (424 kB gzipped) and the charting library as another chunk of about 567 kB (193 kB gzipped);
  the application code itself is about 623 kB (183 kB gzipped). The PDF libraries are loaded
  only when a PDF is exported. The service worker precaches 100 files (about 5.4 MB).

### Dependency advisories

`npm audit` of 2026-12-04 reports **nine** advisories (2 critical, 1 high, 6 moderate) in
nine packages. None of them is in code that runs in the browser on the workstation; all
of them are in build or test tooling or in a library whose affected input is not used
here.

| Package           | Severity | Advisory                                                                           | Runs on the workstation?                          | Fix                             |
| ----------------- | -------- | ---------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------- |
| `vitest`          | critical | Path traversal / arbitrary file read through the mock redirect of `@vitest/mocker` | No — test runner                                  | `vitest` 4.1.12 (major)         |
| `tinypool`        | critical | Prototype pollution in worker options leading to code execution                    | No — worker pool of the test runner               | `vitest` 4.1.12 (major)         |
| `@vitest/mocker`  | moderate | Code injection through manual mock registration                                    | No — test runner                                  | `vitest` 4.1.12 (major)         |
| `zod`             | high     | Memory exhaustion while validating oversized constrained collections               | Yes — form and backup validation                  | `zod` 4.6.7 (major)             |
| `i18next`         | moderate | Deep merge recurses into inherited built-ins (denial of service)                   | Yes — merges the bundled dictionaries at start-up | `i18next` 26.7.2 (major)        |
| `vite-plugin-pwa` | moderate | Depends on the vulnerable `workbox-build`, `glob` and `minimatch`                  | No — build time                                   | `vite-plugin-pwa` 1.1.0 (major) |
| `workbox-build`   | moderate | Depends on `glob`                                                                  | No — build time                                   | `vite-plugin-pwa` 1.1.0 (major) |
| `glob`            | moderate | Cancellation bypass; an absolute `ignore` pattern can be bypassed                  | No — build time                                   | `vite-plugin-pwa` 1.1.0 (major) |
| `minimatch`       | moderate | Denial of service through glob-part amplification                                  | No — build time                                   | `vite-plugin-pwa` 1.1.0 (major) |

For the two libraries that run on the workstation the affected inputs are not
attacker-controlled: `i18next` merges the bundled translation files, and `zod` validates
what the local operator types and a backup file, which is limited to 256 MB and is
produced by the laboratory itself. The practical risk is low. Every fix is a major
upgrade that changes behaviour and needs the owner's approval; they are **not scheduled**
in this delivery. The recommendation is to upgrade `vitest` first (it removes both
critical advisories and touches nothing that runs on the workstation), then `zod` 4 and
`i18next` 26 in a later maintenance release.

## 7. Hosting recommendations

When the laboratory hosts the application on its own server instead of GitHub Pages:

1. Serve it over HTTPS only, with HSTS.
2. Send the response headers listed in section 2.
3. Serve only the contents of `dist`; do not expose the source, the tests or the
   reference PDF.
4. Restrict access to the workstation or to the laboratory network.
5. Keep the browser profile of the workstation protected by the operating system
   account.
