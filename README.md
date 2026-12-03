# Production Reporting Portal v0.2.1 LAN pilot

A dependency-free employee reporting demo. White, forest-green, touch-friendly single page for phone, tablet, desktop and kiosk. All employee names, machines and parts are fictional. No employer branding or workplace records.

## Install on your Ubuntu server at work

Start with **[INSTALL-UBUNTU.md](INSTALL-UBUNTU.md)**. It includes Claude Code installation, private GitHub cloning, the exact deployment prompt, separate-data-disk preparation, service installation and acceptance checks. **[CLAUDE.md](CLAUDE.md)** is the entry file for Claude when opened inside this repository. Use this same repository at work; no connection to the home server or new implementation is needed.

The static demo commands below do not save reports. For the shared server, Claude should use `sudo sh deploy/install.sh` after the data disk is mounted.

## Home server pilot

The new pilot server saves reports centrally in SQLite on a separate data disk. See [HOME-PILOT.md](HOME-PILOT.md) for the live home address, Windows flash-drive launcher, backups, export, deployment and migration instructions. Use fictional test information only. The original static demo remains available using the commands below; static mode still discards submissions.

## Clone and run at work

Repository: [Acts4Life/production-reporting-portal](https://github.com/Acts4Life/production-reporting-portal). This repository is private; sign in to GitHub as an account with access when cloning. GitHub Desktop's **Clone repository** also works.

With Git and Python 3 installed, open a terminal in the folder where you keep projects:

```sh
git clone https://github.com/Acts4Life/production-reporting-portal.git
cd production-reporting-portal
```

On Windows:

```powershell
py -m http.server 8080 --bind 127.0.0.1
```

On macOS or Linux:

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open **http://127.0.0.1:8080/** in a modern browser. This is the tested user entry point. Serve the directory over HTTP; opening `index.html` with `file://` will prevent configuration loading in many browsers. No build, package install or external service is needed to use the portal. The Python server serves static files only.

Keep the terminal open while using the portal; press **Ctrl+C** to stop it. If Windows has Python but no `py` launcher, use `python` instead. For later updates, run `git pull --ff-only` from the repository directory when your working tree is clean. If Git is unavailable, use GitHub's **Code → Download ZIP**, extract it and run the same Python command inside the extracted folder.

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

In static mode, `submitReport` returns `{status: "simulated", transport: "none", report}` without saving anything. The pilot server adds `submissionMode: "server-pilot"` to its configuration response, enabling a same-origin POST to `/api/reports`. The server validates selections, recalculates duration, assigns the saved timestamp and commits the report before returning `{status: "saved", transport: "server", report}`. An unchanged retry uses the same report ID and returns the existing receipt. Report bodies are not logged; no browser storage, analytics, third-party integration or supervisor dashboard is included.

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

This release is distributed through the private GitHub repository above. The home pilot runs privately on the home LAN. There is no public deployment or GitHub Pages deployment.

The local repository and source bundle can be reviewed and run without GitHub. Browser evidence covers Chromium emulation, not physical phones, iOS Safari, assistive technology certification or an unattended kiosk deployment. The home server saves fictional reports but does not authenticate employees. Work deployment, HTTPS and access control require a separate rollout configuration.

## Change record

- 2026-12-02: Added an Ubuntu/Claude deployment handoff, read-only preflight checks, installer backend tests and readiness polling, consistent pre-update DB backups, and repeat-install verification. The home VM was not changed by this handoff. Documentation/install backups remain in the NOVA workspace under `Packages/Paperclip-Sandbox/backups/production-reporting-portal-20261202/*pre-ubuntu-handoff-20261202`.

- 2026-12-02: Added a private home-server pilot with validated SQLite saving, idempotent retries, backup/export tools, Debian systemd deployment and a small Windows EXE launcher. Static demo behavior remains available. Detailed deployment, verification and backup record: [HOME-PILOT.md](HOME-PILOT.md). Previous README: NOVA `Packages/Paperclip-Sandbox/backups/production-reporting-portal-20261202/README.md.pre-server-20261202`.

- 2026-12-02: Prepared the existing v0.1 build for Ryan's private GitHub repository, retained the independent QA browser evidence, re-ran all seven logic tests, and added Windows/macOS/Linux clone and launch instructions. Original build remains in the NOV-980 Paperclip workspace; documentation backups are in the NOVA workspace at `Packages/Paperclip-Sandbox/backups/production-reporting-portal-20261202/`.
