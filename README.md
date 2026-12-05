# Production Reporting Portal v0.5.1 demo

A production-reporting demo built with HTML, CSS and vanilla JavaScript, with an optional Python/SQLite backend for saved tickets and a leadership dashboard. No build step, npm runtime dependencies or external service is required. Names and equipment are fictional. The static preview simulates submissions; the Python pilot saves reports centrally.

The source repository [Acts4Life/production-reporting-portal](https://github.com/Acts4Life/production-reporting-portal) is public. Keep real employee/equipment configuration, reports, backups and credentials outside version control. This source update makes no claim about live deployments.

## Workflow and architecture

These diagrams describe the saved-report Python/SQLite pilot. Open either picture to view it at full resolution.

### Reporting workflow

![Five-step reporting workflow: choose equipment, describe downtime, submit, receive a saved ticket, then review Leadership.](docs/images/reporting-workflow.png)

### Engineering architecture and data flow

![Browser HTML/CSS/JavaScript exchanges HTTP and JSON with a Python backend; the server validates and saves reports in SQLite and returns dashboard rollups.](docs/images/engineering-data-flow.png)

Both database boxes in the engineering diagram represent the same SQLite file, shown once for writes and once for reads. Interface translation preserves configured names and entered text.

## Saved reporting and dashboards

Run the Python pilot to save reports and serve two pages: `/` for reporting and `/leadership` for downtime charts, filtered ticket history and details. The retired `/supervisor` address redirects to leadership. The current dashboards are read-only fictional-data demos for a trusted LAN. Authentication, supervisor corrections/notes and active repair assignments remain planned follow-ups.

The server assigns stable ticket numbers and preserves old report payloads. Dashboard filters cover date, line, machine and category. Downtime totals merge overlapping intervals per machine and split multi-day stops across calendar days; category charts show summed reported duration. The period limits are inclusive calendar dates and a maximum of 367 days. Old undated reports use their submission date, which is identified in ticket details. The configured server timezone applies to those defaults. Leadership opens from the first day of the month two months ago through today, refreshes every 30 seconds while visible and provides manual refresh.

Use `python3 -m unittest discover -s tests -v` for all backend and dashboard tests. Native deployment uses the existing installer and a separate data mount. Docker remains a later packaging phase.

## Fictional demonstration history

To populate a disposable demo explicitly, run `python3 server/demo_history.py --data ./var --config data/config.json --year 2026 --apply`. Back up an existing demo database first. This adds 425 fictional October reports and 325 fictional November reports, using the configured employee/equipment/category relationships. Stable report UUIDs make repeating the same seed idempotent; existing reports are preserved. Omit `--apply` for a count preview. This is a local CLI operation, not a browser/API endpoint. No sample database, real config or report export belongs in Git.

## Backend and dashboard plan

The saved [backend and dashboard plan](BACKEND-PLAN.md) records the original roadmap, current two-page scope and implementation sequence. The shared demo runs directly on a Debian or Ubuntu server as a managed service. Containerization follows stakeholder approval of the demo, with persistent data kept separate from application packaging.
## Start the static demo

On Windows, double-click **`launcher/Start Local Demo.cmd`** to start the demo on this PC and open it in your browser at **http://127.0.0.1:8765/**. Python 3 must be available as `python.exe`. The server runs in the background on loopback only. Use `launcher/Stop Local Demo.cmd` to stop it. The launcher preserves any existing local configuration and uses the fictional example when no config is present. Logs and process state stay in ignored `var/`.

The **English**, **Italian**, and **Spanish** tabs translate the interface. English is the default on each page load. Labels, help, buttons, validation, duration units and confirmations change immediately. Dropdown choices, line names, empty-option prompts, example input text and anything you enter remain in English or exactly as entered. Language changes preserve selected equipment, times, dates, description and receipt. Report JSON stays in the original English schema and configured names; no language preference is stored. Starting a new report keeps the current interface language until reload.

Clone or unpack the source, then copy the fictional template before the first launch. Existing local configuration should be preserved when updating.

PowerShell:

```powershell
git clone https://github.com/Acts4Life/production-reporting-portal.git
cd production-reporting-portal
if (!(Test-Path data/config.json)) { Copy-Item data/config.example.json data/config.json }
py -m http.server 8080 --bind 127.0.0.1
```

Unix:

```sh
git clone https://github.com/Acts4Life/production-reporting-portal.git
cd production-reporting-portal
test -e data/config.json || cp data/config.example.json data/config.json
python3 -m http.server 8080 --bind 127.0.0.1
```

Open **http://127.0.0.1:8080/**. Any static HTTP server works; `file://` is unsupported because the page loads JSON and ES modules over HTTP. Missing or invalid configuration produces a setup message rather than an incomplete form. Static loading fetches only same-origin resources; submission simulates an in-memory receipt with a UUID and timestamp. Reload or Start new report discards it. There is no browser storage, report POST or offline queue in the static flow, even if a config contains an old `submissionMode` property.

## Configuration and fields

`data/config.example.json` is the committed fictional template. **`data/config.json` is ignored and must remain untracked**; do not force-add it. Ignoring it does not hide what a static HTTP server serves, so use fictional information in any public demo. Real configuration must be supplied locally to an appropriately controlled installation.

The schema is `schemaVersion: "1.0"`, `employees: [{id,name}]`, `lines: [{id,name,machines:[{id,name,parts:[{id,name}]}]}]`, and `problems: [{id,name}]`. Every array must be nonempty; any nonempty size is supported. IDs and names must be nonempty strings. IDs are unique within employees, lines and problems respectively, within each line's machines, and within each machine's parts. Reusing machine or part IDs under different parents is valid. The exported pure `validateConfig` validates on load and again inside `buildReport`; the pilot validates config before opening a database.

Field order is Employee (plain select), production line (generated buttons), machine, part, problem, start time, end time and description. Machine waits for a line; part waits for a machine. Changing line clears machine and part; changing machine clears part. Each time select provides all 96 quarter-hour values. Description is required, trimmed and limited to 2,000 characters. Names, descriptions and JSON render as text, never HTML. Controls have at least 44px touch targets and visible keyboard focus.

## Optional dates and duration

Each time has an adjacent **+ Add date** button. It reveals a labeled optional date input and exposes `aria-expanded`; Remove date clears and hides it. Start new report clears dates, hides inputs and resets selections, duration, errors and receipt.

`calculateDowntime(start, end, startDate = '', endDate = '')` returns `durationMinutes`, `durationHours`, `durationDays`, `crossesMidnight` and `multiDay`.

- With neither date, minutes are exactly `(endMinutes - startMinutes + 1440) % 1440`. An earlier end wraps into the next day; equal times mean zero. Display uses minutes / hours (two decimal places) with a next-day note when wrapping.
- With either date, the absent date resolves internally to the supplied date. Supplied values must be strict `YYYY-MM-DD`, real Gregorian dates in years 0001 through 9999. Empty string means absent; null, whitespace and malformed or impossible dates are invalid. An omitted JavaScript argument also defaults to empty.
- Any dated end before start is an error, including an earlier time on the same date or with only one date supplied. Same-date nonnegative ranges display minutes/hours and have `multiDay: false`.
- Different resolved dates have `multiDay: true` and display days (four decimal places), even for less than 24 hours. For example, 23:45 on December 4 to 00:15 on December 5 is 30 minutes, 0.5 hours and **30/1440 days**, displayed as 0.0208 days. Stored numeric values are unrounded. `crossesMidnight` is true for any forward date boundary and for an undated time wrap.

Dates/times represent civil calendar readings without timezone conversion. Each calendar day is exactly 1,440 minutes. Calculations ignore DST, host timezone and UTC offsets; this is not an elapsed-instant clock across DST changes. `buildReport` preserves the supplied date strings, leaving absent ones empty, while fallback happens only during calculation.

## Separate LAN pilot

The original pilot, deployment scripts and Windows launcher remain available. See [INSTALL-UBUNTU.md](INSTALL-UBUNTU.md), [HOME-PILOT.md](HOME-PILOT.md) and [CLAUDE.md](CLAUDE.md) for installation and recovery guidance. The pilot is a fictional-data LAN test without authentication or HTTPS; access and data handling need site review before real use.

For a disposable local pilot after copying the example:

```sh
python3 server/portal.py serve --data ./var --host 127.0.0.1 --port 8080
```

The Python server explicitly serves the `pilot-app.js` bootstrap at its index route. That imports `submission-pilot.js` for POST; neither is imported by `static-app.js`. `submitReport` remains a local-only simulated boundary. Config cannot switch static transport. The pilot revalidates IDs, relationships, description and dates, recomputes durations and supplies server timestamps. SQLite stores the date and duration fields in its existing JSON payload, without a table migration. Old undated records remain readable, exportable and idempotently retryable; a reused UUID with changed report contents is rejected.

The server defaults to `data/config.json` beside the application, independent of working directory, with `--config PATH` for explicit alternate config. Missing config fails with copy instructions before DB creation. The installer initializes a fresh target from a local config if supplied, otherwise from the fictional example. It validates and preserves any existing installed config even when the source has a different local config. It backs up the previous application and database before installation; its existing mount, port and service checks remain. Tests use examples and temporary fixtures, never the ignored real config.

## Verification

Node.js 20+ and Python 3.10+ are development tools, not browser runtime dependencies:

```sh
node --test tests/report.test.mjs
python3 -m unittest discover -s tests -v
sh -n deploy/install.sh deploy/configure.sh deploy/preflight.sh
```

Node tests exercise config validation at each scope, arbitrary sizes, every undated quarter-hour pair, strict calendar/leap/year/month/DST boundaries, single-date fallback, invalid/negative ranges, relationships, trimmed text, XSS preservation and a local receipt with network/storage access guarded against. Python tests cover central saving, restore/integrity, concurrent retries, legacy payloads, dates, config seeding/preservation and HTTP allowlisting/origin checks. The installer tests only manipulate temporary directories; tests do not deploy or manage services.

The optional Playwright harness requires separately installed development tooling and Chromium. It is not an application dependency. With Playwright available:

```sh
node tests/browser.mjs
```

Or point `PLAYWRIGHT_MODULE` to an existing Playwright module entry. It serves the example fixture in memory at the config route, so no real config is needed. It checks desktop, tablet and phone field order, cascades, optional date validation/reset, full receipt flow, no POST/storage, XSS text rendering, overflow and 44px controls. Results/screenshots go to `evidence/`. `tests/pilot-browser.mjs` is a separate explicit integration test that saves fictional reports only to `PORTAL_TEST_URL`; use a disposable local pilot for verification. Set `TMPDIR` (Unix) or `TEMP` (Windows) to a writable directory if necessary.

See [v0.5.1 verification](evidence/verification-v0.5.1.md) for current checks and limitations. Earlier verification files describe their named historical releases. Launcher compilation, service installation, physical browsers and live deployment require their respective environments and are not implied by unit test results.

## Changes

- **2026-12-05, GitHub documentation:** Published the v0.5.1 build with reporting-workflow and engineering data-flow pictures embedded above.

- **2026-12-05, v0.5.1 demo:** Removed the Supervisor page; leadership retains charts, ticket history and details. Added an idempotent fictional-history seed for October/November and a default range that includes both prior months.

- **2026-12-04, v0.5.0 demo:** Added saved ticket numbers, supervisor report history/details, leadership charts, shared filters, overlap handling and read-only dashboard APIs. The live demo preserves existing data and native service deployment.

- **2026-12-04, backend planning:** Saved the reporting and dashboard plan in BACKEND-PLAN.md, including a native Ubuntu shared demo followed by containerization after demo approval. Ticket workflow remains an open design decision.

- **2026-12-04, section shading:** Added soft green equipment, blue downtime and lavender description panels with matching edge accents. Input fields stay white for clear contrast.

- **2026-12-04, local layout update:** Compact language controls at the top right with US, Italy and Spain flag icons; removed the promotional copy, section introductions, footer and long hints. Form labels, validation and English report values are preserved.

- **2026-12-04, v0.4.0:** Added English/Italian/Spanish interface tabs while preserving English configured values and report data, plus Windows start/stop launchers for a local static demo. Language switching keeps in-progress reports and receipts intact.

- **2026-12-04, v0.3.0:** Optional independent start/end dates, strict civil calendar validation, multi-day duration fields/display, plain employee select, arbitrary scoped configuration validation, ignored local config plus fictional template, local-only static receipt and explicit separate pilot transport. Pilot preserves dated payloads and legacy undated idempotency; installer preserves existing configuration. Updated tests and public-source/setup documentation.
- 2026-12-02, v0.2.1: Existing Python SQLite pilot, systemd deployment/preflight, backup/export and Windows launcher handoff. Retained in this release.
