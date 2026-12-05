# Deployment

The production build is a static site in `dist/`: HTML, JavaScript, CSS, fonts,
images, a web app manifest and a service worker. There is no server-side component
and no environment variable to configure.

## 1. Requirements

| Item                       | Requirement                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| Node.js                    | 20.19 or newer (the build and the tests run on Node 20 and 22)                             |
| npm                        | 10 or newer                                                                                |
| Browser on the workstation | Chromium, Edge or Firefox, current version; IndexedDB, service workers and `crypto.subtle` |
| Address                    | HTTPS, or `http://localhost` — a service worker is registered only on a secure origin      |
| Memory                     | 2 GB is enough for the build and for the tests; 4 GB is comfortable                        |

## 2. Build

```bash
npm ci
npm run validate     # typecheck, lint, unit tests, build
npm run build        # the build alone, into dist/
```

The build writes `dist/`:

| File                              | Content                                                          |
| --------------------------------- | ---------------------------------------------------------------- |
| `index.html`                      | The page, with the Content Security Policy in a `<meta>` element |
| `assets/*.js`, `assets/*.css`     | The bundles, with a hash in their name                           |
| `assets/*.woff`, `assets/*.woff2` | The fonts (Latin, Arabic)                                        |
| `brand/`, `favicon.png`           | The emblem and the icon                                          |
| `manifest.webmanifest`            | The web app manifest                                             |
| `sw.js`, `workbox-*.js`           | The service worker and its precache list                         |

The build is reproducible from the lockfile (`package-lock.json`); the application
version is the `version` of `package.json` and is written into every audit event and
every document.

Source maps are not emitted: generating them for the whole dependency tree needs more
memory than a small workstation has, and the application is debugged from its source.

## 3. Options for hosting

| Option                   | How                                               | Suitable for                         |
| ------------------------ | ------------------------------------------------- | ------------------------------------ |
| GitHub Pages             | Push to `main`; the workflow builds and publishes | The delivered setup                  |
| A folder of a web server | Copy `dist/` into the folder                      | An intranet server of the laboratory |
| The workstation itself   | `npm run preview` (port 4173)                     | A single workstation with no network |

Because every asset reference is relative (`base: './'`) and routing is hash-based,
the same `dist/` runs from any sub-path — `https://example.org/`, `https://example.org/lab/calibration/`
or a local preview — with no rewrite rule and no configuration.

### 3.1 GitHub Pages (the delivered setup)

`.github/workflows/deploy-pages.yml` runs on every push to `main` and on demand:

| Job                    | Steps                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| Quality gate and build | Checkout, Node 22, `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, upload `dist` |
| Deploy                 | Publish the artifact to GitHub Pages                                                                         |

A push to another branch does not deploy. The end-to-end suite is not part of the
workflow; it is run on the workstation before the merge (see [testing.md](testing.md)).

After a deployment, an operator who already has the application open receives the
notice "A new version is available" and decides when to reload.

### 3.2 A web server of the laboratory

Copy the content of `dist/` into a folder served over HTTPS. Add the response headers
that a `<meta>` element cannot carry (see [security.md](security.md)):

```
Content-Security-Policy: frame-ancestors 'none'
X-Frame-Options: DENY
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
```

The server must send the correct MIME types (`application/manifest+json` for the
manifest, `text/javascript` for the worker) and must not cache `sw.js` for a long
time, so that an update is found. Serve only `dist/`; do not expose the source, the
tests or the reference PDF.

### 3.3 The workstation itself

```bash
npm run build
npm run preview        # http://localhost:4173
```

The application is then used from `http://localhost:4173` in the browser of the
workstation. The data stay in that browser profile.

## 4. Installing on a workstation

1. Open the address of the application in Chromium or Edge.
2. Use the notice "Install the application", or the install icon of the address bar.
3. The application is added to the operating system and opens in its own window.
4. The first visit downloads and caches the shell; afterwards the application opens
   without a network connection.

The laboratory data are stored in the browser profile of the workstation. Use one
browser profile per workstation and do not clear the site data. See
[backup-restore.md](backup-restore.md) for the backup procedure.

## 5. Upgrading

| Step | Action                                                                                               |
| ---- | ---------------------------------------------------------------------------------------------------- |
| 1    | Export a backup of the current data (Backup & Restore, administrator profile)                        |
| 2    | Deploy the new version                                                                               |
| 3    | In the application, confirm the update notice, or use Settings → Offline & cache → Check for updates |
| 4    | Check Settings → About: the application version and the schema version                               |
| 5    | Verify a session and the audit history                                                               |

A schema upgrade runs automatically when the database is opened. The seed is
idempotent and never overwrites what the laboratory has changed. A backup taken by a
newer schema version cannot be restored by an older application; a backup taken by an
older version is accepted and its records receive the defaults of the new fields.

## 6. Release procedure of this repository

| Step | Command or action                                                                                              |
| ---- | -------------------------------------------------------------------------------------------------------------- |
| 1    | Work on the stage branch                                                                                       |
| 2    | `npx prettier --check .`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run test:e2e` |
| 3    | `npm run docs:generate` when the engine, the schema or the ambiguity register changed                          |
| 4    | Update `CHANGELOG.md`, `README.md` and the version in `package.json`                                           |
| 5    | Commit, merge into `main`, push                                                                                |
| 6    | Check the workflow run and the deployed site                                                                   |

The versions follow semantic versioning: the major number for a change of the stored
data that needs a migration, the minor number for a delivered stage, the patch number
for a fix.

## 7. Troubleshooting

| Symptom                               | Cause                                                                                              | What to do                                                                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| The application shows an old version  | The service worker still serves the previous shell                                                 | Settings → Offline & cache → Rebuild offline copy, then reload                                                            |
| The update notice does not appear     | The browser has not checked for a new worker yet                                                   | Settings → Offline & cache → Check for updates                                                                            |
| "The database could not be opened"    | Private browsing, a blocked upgrade because another tab holds an older version, or a damaged store | Close the other tabs and press "Retry"; restore a backup if the store is damaged                                          |
| The preview of a PDF stays empty      | The browser does not display PDF files inside a page                                               | Use Download PDF                                                                                                          |
| The application does not work offline | The service worker is not registered (not HTTPS, or private browsing)                              | Use HTTPS or `http://localhost`                                                                                           |
| The storage is full                   | Too many or too large attachments                                                                  | Export a backup, remove the attachments that are no longer needed, or restore the backup on a workstation with more space |
