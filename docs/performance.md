# Performance review

Stage 6 review of the speed, the size and the memory use of the application. All
measurements were taken on the test machine (2 GB of memory, Chromium, the production
build served by `vite preview` on `http://localhost:4173`) on 2026-12-04.

## 1. Summary

| Question                                    | Answer                                                                                                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does the application start quickly?         | Yes: 0.5 s on a cold load, 0.2 s when the shell is cached                                                                                                        |
| Is the calculation slow?                    | No: 0.3 s for a whole session with 30 flow readings                                                                                                              |
| Is data entry slow?                         | No: 2.4 s for the 30-row flow table, 32 s for a complete test through the keyboard                                                                               |
| Is the audit history slow with many events? | No: 0.15 s with 25 events, 0.17 s to display the table with 20,000 events                                                                                        |
| What is slow?                               | The PDF export: 25 s for 28 pages, about 0.9 s per page                                                                                                          |
| Is memory a problem?                        | No: 16 MB of JavaScript heap in normal use, 40–48 MB during a PDF export                                                                                         |
| Is the download large?                      | 5.4 MB precached (3.4 MB of code, 1.4 MB of fonts, 0.6 MB of images); the code is 1.1 MB after compression; it is downloaded once and then served from the cache |

The application is offline-first: the size of the download matters only on the first
visit of a workstation.

## 2. Size of the build

### 2.1 Bundles

| Bundle                                        | Raw          | Gzipped                | Loaded                   |
| --------------------------------------------- | ------------ | ---------------------- | ------------------------ |
| `antd` (Ant Design and icons)                 | 1,350 kB     | 424 kB                 | at start                 |
| `index` (application code)                    | 623 kB       | 183 kB                 | at start                 |
| `charts` (ECharts)                            | 567 kB       | 193 kB                 | at start                 |
| `data` (Dexie, Zod)                           | 155 kB       | 45 kB                  | at start                 |
| `i18n` (i18next, dayjs)                       | 55 kB        | 18 kB                  | at start                 |
| `react`                                       | 39 kB        | 14 kB                  | at start                 |
| `dist` (a dependency of the charting library) | 26 kB        | 10 kB                  | at start                 |
| CSS                                           | 59 kB        | 19 kB                  | at start                 |
| `jspdf.es.min`                                | 389 kB       | 128 kB                 | on the first PDF export  |
| `index.es` (dependency of jsPDF)              | 159 kB       | 53 kB                  | on the first PDF export  |
| `html2canvas.esm`                             | 202 kB       | 48 kB                  | never (see 2.3)          |
| `purify.es`                                   | 32 kB        | 12 kB                  | never (see 2.3)          |
| Fonts (Latin, Arabic, 3 families)             | about 1.4 MB | —                      | on demand by the browser |
| **Total**                                     | **5.1 MB**   | **1.1 MB** (code only) |                          |

The sizes are those printed by `npm run build`. The fonts are already compressed,
so gzip does not reduce them; the 1.1 MB is the JavaScript and the CSS together.

The vendor libraries are separate chunks (`react`, `antd`, `data`, `i18n`, `charts`),
so a change in the application code does not force the browser to download the
interface library again.

### 2.2 Precache of the service worker

The service worker precaches 104 entries, which are 100 different files (5.4 MB): the
page, the manifest, the icons, the stylesheet, the fonts and every bundle except the
two unused files of section 2.3. The PDF library and its dependency (548 kB) are part
of the precache, so a PDF can be exported without a network connection.

### 2.3 Files that are emitted but never used

`html2canvas.esm` (202 kB) and `purify.es` (32 kB) are emitted in `dist` although the
application never requests them: they are optional rendering helpers of the PDF
library, imported dynamically by its HTML-to-canvas feature, which this application
does not use. They are excluded from the precache (`globIgnores` in `vite.config.ts`),
so they are not downloaded and do not use storage. Removing them from the build would
require patching the PDF library; the gain is 234 kB on disk and nothing at run time.
This is recorded as a known limitation, not as a defect.

### 2.4 What was not done

- No route-level code splitting: every page is in the single `index` bundle (183 kB
  gzipped). With an offline-first application that is precached as a whole, the gain
  of splitting is small, and it would complicate the precache.
- No lazy loading of the charting library: it is used by the data-entry page and the
  results page, which are the core of the application.

## 3. Start-up

Measured with the Performance API and the `performance.memory` API of Chromium, on the
dashboard of an installation with the seed only.

| Measure                | Cold (first visit, empty cache) | Warm (shell served by the service worker) |
| ---------------------- | ------------------------------- | ----------------------------------------- |
| Application ready      | 508 ms                          | 201 ms                                    |
| DOM content loaded     | 171 ms                          | 98 ms                                     |
| First paint            | 64 ms                           | 68 ms                                     |
| First contentful paint | 256 ms                          | 188 ms                                    |
| Bytes transferred      | 1,007 B                         | 0 B                                       |
| JavaScript heap        | 16 MB                           | 16 MB                                     |

"Ready" is the moment the application shell is rendered and the database is open and
seeded. The time is dominated by opening IndexedDB and running the seed, not by the
network.

## 4. The main tasks

Measured through the real interface with Playwright, one session with the flow-rate
test (30 readings) and one session with the nine tests.

| Task                             | Time   | Notes                                                                                            |
| -------------------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| Fill the 30-row flow table       | 2.4 s  | 60 cells, typed one by one                                                                       |
| Complete data entry of one test  | 31.7 s | includes the inputs and the table; the time is the typing speed of the test, not the application |
| Run the calculation              | 0.30 s | validation, 9 tests, results, graphs, audit event, in one transaction                            |
| Render the graphs                | 0.47 s | 18 graphs                                                                                        |
| Audit history with 25 events     | 0.15 s |                                                                                                  |
| Open the report                  | 0.46 s | 28 pages laid out and measured                                                                   |
| Export the PDF (28 pages)        | 24.8 s | 5.9 MB; about 0.9 s per page                                                                     |
| JavaScript heap after the export | 16 MB  | back to the level before the export                                                              |

The calculation is far below the perception threshold. The PDF export is the only
slow operation; it shows a progress bar and is discarded if the operator leaves the page.

### 4.1 PDF export in detail

| Measure              | Value                                                           |
| -------------------- | --------------------------------------------------------------- |
| Pages                | 21 (certificate of nine tests) to 28 (report with raw readings) |
| Time per page        | about 0.8–1.2 s                                                 |
| File size            | 4.0 MB (certificate) to 5.9 MB (report)                         |
| Peak JavaScript heap | 40–48 MB                                                        |
| Resolution           | 192 dpi (each page is an image)                                 |

Each page is rasterised to a PNG and placed on an A4 page. The export yields to the
event loop between pages so that the browser can reclaim the temporary buffers and
repaint the progress indicator; without this the memory of the tab grows with every
page. The heap returns to 16 MB after the export.

A text-based PDF (selectable text, smaller file) would be faster to produce and
smaller, but it would need a second layout engine and could no longer be guaranteed to
match the on-screen document and the print output. The image approach was kept for
fidelity; it is documented in [pdf-certificates.md](pdf-certificates.md).

### 4.2 Audit history with many events

20,000 synthetic audit events were written into IndexedDB in one transaction and the
audit history page was opened.

| Measure                    | Value  |
| -------------------------- | ------ |
| Write 20,000 events        | 2.2 s  |
| Read all events (`getAll`) | 1.1 s  |
| Display the table          | 0.17 s |

The page reads every event and filters in memory; the table shows one page of rows.
With 20,000 events the read takes about one second, which is acceptable for a local
tool. A laboratory produces a few thousand events per year.

## 5. Memory

| Situation                                | JavaScript heap |
| ---------------------------------------- | --------------- |
| Start, dashboard                         | 16 MB           |
| Data entry, calculation, graphs, reports | 16 MB           |
| During a PDF export                      | 40–48 MB        |

The application holds no large state in memory: the pages read from IndexedDB through
live queries and render one page of rows at a time. The temporary buffers of the PDF
export are released between pages.

The limits that protect a small workstation are the 50 MB limit of an attachment and
the 256 MB limit of a backup file.

## 6. Database

- Every child table is indexed by `sessionId` (and by `[sessionId+testCode]`,
  `[sessionId+timestamp]` where it is queried), so a session is read with indexed
  queries and never with a full scan.
- A calculation replaces the results and the graphs of a test with deterministic
  identifiers, so a recalculation does not leave orphans.
- All writes of a workflow step run in one transaction, so a failure leaves no
  partial state and no retry loop.
- The seed is idempotent and runs once per seed version.

## 7. Findings

| #   | Finding                                                                     | Decision                                                                                                                                                                           |
| --- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | The PDF export is slow (about 1 s per page).                                | Kept, with a progress bar and a documented explanation. A text PDF is a possible future improvement if the laboratory needs selectable text.                                       |
| 2   | `html2canvas.esm` and `purify.es` are emitted although they are never used. | Excluded from the precache; removal from the build is left to a future upgrade of the PDF library.                                                                                 |
| 3   | The interface library is large (422 kB gzipped).                            | Accepted: it is cached after the first visit and the application is offline-first. Tree-shaking was verified by the size of the bundle, which did not grow with unused components. |
| 4   | The report of a session with nine tests has 28 pages.                       | Accepted: the report is a complete record. The certificate, which omits the raw readings, has 21 pages.                                                                            |
| 5   | The audit history reads every event before filtering.                       | Accepted at the measured scale (1.1 s for 20,000 events). An index-based filter would be needed only beyond about 100,000 events.                                                  |

## 8. How to reproduce the measurements

The measurements of sections 3 and 4 were taken with temporary Playwright scripts that
drove the real interface and read the Performance API; the scripts were removed after
the review. A permanent performance test is not part of the suite, because timing
assertions are unreliable on a shared machine. The bundle sizes are read from `dist`:

```bash
npm run build
ls -l dist/assets
```

## 9. Limits of this review

- One machine, one browser (Chromium), one dataset. The numbers are indicative, not
  guarantees.
- Firefox and Safari were not measured.
- The behaviour with a database of several hundred megabytes (many attachments) was
  not measured.
