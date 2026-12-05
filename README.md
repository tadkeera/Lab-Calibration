# SBDMA Laboratory Calibration Management System

Offline-first web application for the **National Quality Control Laboratory – Aden** of the
Supreme Board for Drugs and Medical Appliances (SBDMA), Republic of Yemen.

The system manages HPLC calibration sessions, keeps every acceptance limit traceable to its
source document, page, method revision and approval status, and produces calibration reports
and certificates with the official laboratory letterhead.

> **Release status: 0.5.0 — Stage 5 of 6 (reports and certificates, backup and restore, offline
> install).** Hardening, end-to-end tests and the delivery report follow in stage 6. See
> [docs/00-implementation-plan.md](docs/00-implementation-plan.md).

## What is delivered in this release

| Area                                                                                                             | Status    |
| ---------------------------------------------------------------------------------------------------------------- | --------- |
| Application shell: official header, navigation, light/dark themes, English + Arabic (RTL)                        | Delivered |
| Dashboard with live database counters and roadmap                                                                | Delivered |
| Acceptance-criteria registry with source document, page, method revision, approval status, append-only revisions | Delivered |
| Source documents and calibration methods registry with local PDF storage (SHA-256)                               | Delivered |
| Audit history (append-only event log with filters)                                                               | Delivered |
| Settings: organization, local profiles, roles and permissions, storage, about                                    | Delivered |
| LAB DEVICE registry: instrument cards (View, Edit, History, Start Calibration, Archive), compatibility review    | Delivered |
| Reference equipment registry with certificates, validity and out-of-service state                                | Delivered |
| Calibration sessions: unique ID, 11-step workflow (steps 1–11 active), nine test records, cancellation           | Delivered |
| Raw data entry for the nine HPLC tests, calculation and statistics engine, graphs                                | Delivered |
| Calibration results dashboard, technical review, approve / reject / request correction, Approval Center          | Delivered |
| Calibration reports and PDF certificates with the official letterhead, QR code, session exports                  | Delivered |
| Backup and restore of the local database with integrity checks (administrator)                                   | Delivered |
| Progressive web app: manifest, service worker, offline operation, update on request                              | Delivered |
| End-to-end tests, final delivery report                                                                          | Stage 6   |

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
| `npm test`              | Vitest (unit and component tests, jsdom + fake-indexeddb) |
| `npm run build`         | Production build in `dist/`                               |
| `npm run preview`       | Serve the production build locally                        |
| `npm run docs:generate` | Regenerate the generated reference documents              |

## Technology

React 18 · TypeScript (strict) · Vite 6 · Ant Design 5 · Dexie (IndexedDB) · i18next
(English / Arabic) · Zod · decimal.js (calculation engine) · ECharts (graphs) · jsPDF and
modern-screenshot (PDF export) · qrcode · Workbox (service worker) · Vitest + Testing Library ·
GitHub Actions (Pages).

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
docs/             project documentation
scripts/          documentation generator
```

## Documentation

| Document                                                                                         | Content                                                 |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| [docs/00-implementation-plan.md](docs/00-implementation-plan.md)                                 | Delivery stages, scope and quality gates                |
| [docs/01-architecture.md](docs/01-architecture.md)                                               | Layers, data model, state, i18n, theming                |
| [docs/02-acceptance-criteria-governance.md](docs/02-acceptance-criteria-governance.md)           | How limits are stored, revised, approved and traced     |
| [docs/03-requirements-and-ambiguity-register.md](docs/03-requirements-and-ambiguity-register.md) | Open scientific decisions (generated)                   |
| [docs/04-hplc-test-catalogue.md](docs/04-hplc-test-catalogue.md)                                 | The nine tests and their seeded criteria (generated)    |
| [docs/05-security-and-limitations.md](docs/05-security-and-limitations.md)                       | Security model, known limitations, compliance statement |
| [CHANGELOG.md](CHANGELOG.md)                                                                     | Release history                                         |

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
- The system makes no claim of 21 CFR Part 11 or ISO/IEC 17025 compliance.

## Deployment

The production build is a static site (`dist/`) with relative asset paths and hash routing, so
it can be hosted from any folder. It also contains `manifest.webmanifest` and the service
worker `sw.js`; the worker is registered only over HTTPS or on localhost. The workflow
`.github/workflows/deploy-pages.yml` runs typecheck, lint, tests and build, then publishes to
GitHub Pages on every push to `main`.
