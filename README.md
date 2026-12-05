# SBDMA Laboratory Calibration Management System

Offline-first web application for the **National Quality Control Laboratory – Aden** of the
Supreme Board for Drugs and Medical Appliances (SBDMA), Republic of Yemen.

The system manages HPLC calibration sessions, keeps every acceptance limit traceable to its
source document, page, method revision and approval status, and produces calibration reports
and certificates with the official laboratory letterhead.

> **Release status: 0.6.0 — all six delivery stages are delivered.** This release adds the
> security, performance and accessibility reviews, the end-to-end test suite and the complete
> documentation. See [docs/implementation-plan.md](docs/implementation-plan.md).

## What is delivered

| Area                                                                                                             | Status    |
| ---------------------------------------------------------------------------------------------------------------- | --------- |
| Application shell: official header, navigation, light/dark themes, English + Arabic (RTL)                        | Delivered |
| Dashboard with live database counters and roadmap                                                                | Delivered |
| Acceptance-criteria registry with source document, page, method revision, approval status, append-only revisions | Delivered |
| Source documents and calibration methods registry with local PDF storage (SHA-256)                               | Delivered |
| Audit history (append-only event log with filters)                                                               | Delivered |
| Settings: organization, local profiles, roles and permissions, storage, offline cache, about                     | Delivered |
| LAB DEVICE registry: instrument cards (View, Edit, History, Start Calibration, Archive), compatibility review    | Delivered |
| Reference equipment registry with certificates, validity and out-of-service state                                | Delivered |
| Calibration sessions: unique ID, 11-step workflow, nine test records, cancellation                               | Delivered |
| Raw data entry for the nine HPLC tests, calculation and statistics engine, graphs                                | Delivered |
| Calibration results dashboard, technical review, approve / reject / request correction, Approval Center          | Delivered |
| Calibration reports and PDF certificates with the official letterhead, QR code, session exports                  | Delivered |
| Backup and restore of the local database with integrity checks (administrator)                                   | Delivered |
| Progressive web app: manifest, service worker, offline operation, update on request                              | Delivered |
| Content Security Policy, file validation, reduced motion                                                         | Delivered |
| End-to-end tests (Playwright), accessibility scans, security tests                                               | Delivered |

## Quick start

```bash
npm ci
npm run dev        # http://localhost:5173
npm run validate   # typecheck + lint + tests + production build
```

Other commands:

| Command                 | Purpose                                                   |
| ----------------------- | --------------------------------------------------------- |
| `npm run typecheck`     | TypeScript strict check                                   |
| `npm run lint`          | ESLint                                                    |
| `npm run format:check`  | Prettier                                                  |
| `npm test`              | Vitest (unit and component tests, jsdom + fake-indexeddb) |
| `npm run build`         | Production build in `dist/`                               |
| `npm run preview`       | Serve the production build locally                        |
| `npm run test:e2e`      | Playwright against the production build                   |
| `npm run docs:generate` | Regenerate the generated reference documents              |

## Technology

React 18 · TypeScript (strict) · Vite 6 · Ant Design 5 · Dexie (IndexedDB) · i18next
(English / Arabic) · Zod · decimal.js (calculation engine) · ECharts (graphs) · jsPDF and
modern-screenshot (PDF export) · qrcode · Workbox (service worker) · Vitest + Testing Library ·
Playwright + axe-core · GitHub Actions (Pages).

The application runs entirely in the browser. All laboratory data is stored locally in
IndexedDB; there is no backend and no cloud synchronisation.

## Project layout

```
src/
  app/            application shell, router, providers, navigation, roadmap
  components/     reusable UI (official header, status tags, provenance trail, …)
  core/           configuration, database schema and seed, services, hooks, i18n, utilities
  domain/         business rules: criteria, audit, identity, documents, methods, attachments…
  features/       pages: dashboard, lab device, reference equipment, calibration records,
                  calibration data entry and results, approval center, acceptance criteria,
                  reports and certificates, backup and restore, audit history, settings
  pwa/            service worker registration, install, update and offline notices
  locales/        English and Arabic dictionaries
  styles/ theme/  design tokens and global styles
  test/           test environment
e2e/              Playwright tests and their helpers
docs/             project documentation
scripts/          documentation generator
```

## Documentation

| Document                                                                                   | Content                                                                            |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [docs/implementation-plan.md](docs/implementation-plan.md)                                 | Delivery stages, scope and quality gates                                           |
| [docs/architecture.md](docs/architecture.md)                                               | Layers, data model, state, i18n, theming                                           |
| [docs/database-schema.md](docs/database-schema.md)                                         | The 19 stores, their keys, indexes and fields (generated)                          |
| [docs/indexeddb.md](docs/indexeddb.md)                                                     | Transactions, seed, migrations, reactive reads, storage failures                   |
| [docs/calibration-engine.md](docs/calibration-engine.md)                                   | From a raw reading to the decision of a test and of a session                      |
| [docs/calibration-methods.md](docs/calibration-methods.md)                                 | The nine tests: inputs, readings, formulas, graphs, criteria (generated)           |
| [docs/acceptance-criteria-governance.md](docs/acceptance-criteria-governance.md)           | How limits are stored, revised, approved and traced                                |
| [docs/requirements-and-ambiguity-register.md](docs/requirements-and-ambiguity-register.md) | Open scientific decisions (generated)                                              |
| [docs/audit-trail.md](docs/audit-trail.md)                                                 | What is recorded, when, and how the trail is protected                             |
| [docs/backup-restore.md](docs/backup-restore.md)                                           | The backup file, inspection, merge and replace                                     |
| [docs/pdf-certificates.md](docs/pdf-certificates.md)                                       | Reports and certificates: content, layout, PDF export, digest, QR                  |
| [docs/pwa.md](docs/pwa.md)                                                                 | Service worker, precache, updates, cache management                                |
| [docs/security.md](docs/security.md)                                                       | Security model, Content Security Policy, review, limitations, compliance statement |
| [docs/performance.md](docs/performance.md)                                                 | Bundle sizes, start-up, task times, memory                                         |
| [docs/accessibility.md](docs/accessibility.md)                                             | WCAG 2.1 A/AA audit, fixes, contrast, reduced motion                               |
| [docs/testing.md](docs/testing.md)                                                         | Unit, end-to-end and accessibility suites; the quality gate                        |
| [docs/deployment.md](docs/deployment.md)                                                   | Build, hosting options, installation, upgrades                                     |
| [CHANGELOG.md](CHANGELOG.md)                                                               | Release history                                                                    |

## Important limitations

- The authoritative reference is a working template, not an approved SOP. Every seeded limit was
  verified against the PDF supplied on 2026-12-04, but all criteria remain
  `PENDING_TECHNICAL_APPROVAL` and cannot support an official PASS decision until the laboratory
  approves them. The PDF is not distributed with the application; attach it under
  Acceptance criteria → Source documents.
- Selecting a local profile is **not** authentication, and approving in the browser is not a
  server-enforced electronic signature.
- A backup file contains the complete database in plain text and is **not encrypted**; it must be
  stored as a controlled record. Restoring a backup is the only way to move data to another
  workstation: there is no server and no synchronisation.
- The PDF is a rasterised image of each page: its text is not selectable or searchable. The
  on-screen document and the print stylesheet are the accessible versions.
- The QR code of a certificate carries the document number, the session, the revision and the
  beginning of the record digest; it does not link to an online verification service.
- The Content Security Policy travels in the `index.html` because a static host cannot send
  headers. `frame-ancestors`, `X-Frame-Options` and HSTS need a server that sends them.
- `npm audit` reports nine advisories in test and build tooling and in two libraries; none is
  exploitable in the way this application uses them, and every fix is a major upgrade that needs
  the owner's approval. See [docs/security.md](docs/security.md).
- The system makes no claim of 21 CFR Part 11 or ISO/IEC 17025 compliance.

## Deployment

The production build is a static site (`dist/`) with relative asset paths and hash routing, so
it can be hosted from any folder. It also contains `manifest.webmanifest` and the service
worker `sw.js`; the worker is registered only over HTTPS or on localhost. The workflow
`.github/workflows/deploy-pages.yml` runs typecheck, lint, tests and build, then publishes to
GitHub Pages on every push to `main`. See [docs/deployment.md](docs/deployment.md).
