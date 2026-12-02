# Production Reporting Portal v0.1

A dependency-free employee reporting demo. White, forest-green, touch-friendly single page for phone, tablet, desktop and kiosk. All employee names, machines and parts are fictional. No employer branding or workplace records.

## Run locally

From this repository directory, with Python 3 installed:

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open **http://127.0.0.1:8080/** in a modern browser. This is the tested user entry point. Serve the directory over HTTP; opening `index.html` with `file://` will prevent configuration loading in many browsers. No build, package install or external service is needed to use the portal. The Python server serves static files only.

## Flow

1. Search and select a fictional employee.
2. Select one of twelve production line buttons.
3. Select a machine for that line, then a part for that machine.
4. Select a problem category, downtime start and end in 15-minute increments.
5. Check the calculated minutes and hours; describe what happened and what was done.
6. Submit Report to see a simulated confirmation and inspect the JSON. Start new report clears every input, selection, calculation and receipt.

Every report field is required. A line change clears machine and part; a machine change clears part. Changing the employee search removes a selection when it no longer matches. Descriptions are trimmed and limited to 2,000 characters. Text is displayed as text, never interpreted as HTML.

The clock uses 24-hour values. An end earlier than the start means the next day. Equal times mean zero minutes. A report covers less than 24 hours; multiple days, time zones, dates and daylight-saving transitions are outside v0.1.

## Files and local submission boundary

- `index.html`: employee entry point and accessible labels.
- `css/styles.css`: responsive layout, green accents, large controls, focus states.
- `js/app.js`: configuration load, search, cascading selections, validation and confirmation.
- `js/submission.js`: pure duration/report helpers and `submitReport(report)` integration boundary.
- `data/config.json`: eight fictional employees, twelve lines, three machines per line, two parts per machine, six problem categories.
- `tests/`: Node logic tests and a development-only Playwright entry-point harness.
- `evidence/`: recorded browser checks and phone/tablet/desktop screenshots.

`buildReport(values, config)` verifies identifiers against the configuration and their parent-child relationships. The standardized report contains `schemaVersion`, `reportId` (UUID), `createdAt` (UTC ISO timestamp), `mode: "local-demo"`, employee/line/machine/part/problem objects with IDs and display names, `downtime` with start, end, minutes, hours and `crossesMidnight`, and description.

`submitReport` returns `{status: "simulated", transport: "none", report}`. No report is POSTed, downloaded, logged or saved to local/session storage. It exists only in page memory/DOM until reset, navigation or reload. The app performs a single same-origin GET for configuration plus ordinary static asset loads. There are no live endpoints, analytics, integrations, credentials or supervisor features. The content security policy limits assets and connections to the same origin and disables native form submission.

## Tests

Node 24 or a compatible recent Node version is needed for tests only:

```sh
npm test
```

The portal itself has no runtime dependencies. For optional browser tests, install Playwright as a separate development tool (not a portal dependency):

```sh
npm install --prefix ../.test-tools --no-audit --no-fund playwright
PLAYWRIGHT_BROWSERS_PATH="$PWD/../.browser-cache" ../.test-tools/node_modules/.bin/playwright install chromium
PLAYWRIGHT_BROWSERS_PATH="$PWD/../.browser-cache" PLAYWRIGHT_MODULE="$PWD/../.test-tools/node_modules/playwright/index.mjs" npm run test:browser
```

The browser harness starts a temporary loopback server on a free port, opens the same `index.html` entry point, exercises the flow at 1440×1100, 768×1024, 390×844 and 320×740, records network traffic, asserts layout measurements and saves eight full-page screenshots. It closes the server/browser afterwards. Environments without a writable system temp directory can set `TMPDIR` to a writable development directory for both browser installation and execution. Browser binaries and test tooling are excluded from the source artifact.

## Delivery and limits

Publication is conditional on existing authorized access. At build time the GitHub connector identified the account `Acts4Life`, but could not access `Acts4Life/production-reporting-portal` (404, absent or inaccessible). That connector exposes file/commit operations but no repository-creation operation. The GitHub CLI has no authenticated session; the alternate repository-creation integration has no active GitHub connection. No new connection, credentials, repository or Pages settings were created. There is no verified remote repository or public demo URL.

The local repository and source bundle can be reviewed and run without GitHub. Browser evidence covers Chromium emulation, not physical phones, iOS Safari, assistive technology certification or an unattended kiosk deployment. Nothing in this demo authenticates employees or stores operational reports. A future backend requires a separate approved design and a replacement submission implementation.
