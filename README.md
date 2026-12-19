# Production Reporting Portal v0.7.0 demo

A production-reporting demo built with HTML, CSS and vanilla JavaScript, with an optional Python/SQLite backend for saved tickets and a leadership dashboard. No build step, npm runtime dependencies or external service is required. Names and equipment are fictional. The static preview simulates submissions; the Python pilot saves reports centrally.

The source repository [Acts4Life/production-reporting-portal](https://github.com/Acts4Life/production-reporting-portal) is public. Keep real employee/equipment configuration, reports, backups and credentials outside version control. This source update makes no claim about live deployments.

## Architecture and visual guides

The live pilot has two shift handoff tabs. **Today** (`/today`) shows incidents that touch the server’s local calendar day. **This Week** (`/this-week`) runs from Monday through today. Both show the latest incidents first, ticket counts by employee, affected machines and machine downtime within the period. Each employee’s count covers all result pages. Overnight events appear in each period they touch.

### Try the shift handoff sample

The [18 fictional tickets](data/handoff.example.json) recreate the December 14–19, 2026 demo. From the project root, load them into a local pilot that uses the example catalog:

```sh
python3 server/demo_history.py --handoff --config data/config.example.json --data ./var --apply
```

Omit `--apply` to preview the count. Repeating the import preserves existing tickets. The sample uses fixed incident dates. To replay it after December 19, open **Leadership** and enter either date range below. Totals are for the sample alone.

| Period | Tickets | Employees who reported | Machine downtime |
| --- | ---: | ---: | ---: |
| December 19, 2026 | 7 | 4 | 3 hours |
| December 14–19, 2026 | 18 | 6 | 9 hours |

For a shift-change walkthrough, start with Alex Meadow’s two Saturday tickets on the Line 1 feeder. Both mention a narrow tote catching at the guide. The later ticket tells the incoming shift what to record if it happens again. Another ticket crosses midnight, so Saturday includes the final 30 minutes of Friday night’s sensor stop.

### Native reporting architecture introduced in v0.6.0

The current application runs directly with Python and SQLite. The form follows **Machine → Problem Type → Component → Part**, after Employee and Production line. The two pictures below describe the implemented reporting and leadership flow. Open a picture to view it at full resolution.

![Current v0.6.0 reporting workflow: select the full equipment hierarchy, describe downtime, submit, receive a saved ticket, and review Leadership.](docs/images/reporting-workflow.png)

![Current v0.6.0 engineering architecture: browser requests and JSON responses, Python validation of the full hierarchy, SQLite commits and dashboard rollups.](docs/images/engineering-data-flow.png)

The two database views in the engineering picture refer to the same SQLite file, shown for its write and read paths. Interface translation preserves configured names and entered text.

### Proposed container platform and production-software strategy

The following pictures are **future designs and business proposals**, not deployed features. They show independent applications for Selection, Glaze Line and Maintenance, persistent host folders, CSV archives, a planned parts-file importer, and a strategy for AI-assisted software built around long-lived production workflows. Docker, HTTPS routing, scheduled CSV ingestion and browser catalog refresh still require implementation and validation.

See the [proposed container architecture and operating model](CONTAINER-ARCHITECTURE.md) for the detailed design and cost/value approach. Expand a guide below; each image also opens at full resolution.

<details>
<summary>Proposed container architecture - technical view</summary>

![Proposed independently built department containers, browser access, per-app host storage, CSV archives, backups and the full machine/problem-type/component/part import path.](docs/images/proposed-container-architecture.png)

</details>

<details>
<summary>Proposed container platform - production-manager view</summary>

![Plain-language proposed platform: any approved browser device, separate department apps, preserved records, CSV archives, automatic parts updates and the four-level part lookup.](docs/images/proposed-container-overview.png)

</details>

<details>
<summary>Production management - business benefits and shared understanding</summary>

![Proposed benefits of AI-assisted custom production apps, supervisor insight, shared lessons and a build/run/maintain cost-and-value scorecard.](docs/images/production-business-benefits.png)

</details>

<details>
<summary>Executive strategy - long-lived production software</summary>

![CFO, COO and CEO perspectives on AI-assisted custom production software, independent containers, expected service life, internal knowledge and measured total ownership cost.](docs/images/executive-production-strategy.png)

</details>

## Find parts through four levels

The form now follows **Machine → Problem Type → Component → Part**, after Employee and Production line. Every choice narrows the next dropdown. A parent change clears and disables the remaining selections until their new parents are chosen. Labels translate into English, Italian or Spanish; catalog values and entered text stay unchanged.

The schema 2.0 catalog nests `lines[].machines[].problemTypes[].components[].parts[]`. The top-level `problems` array remains the canonical problem-type ID/name catalog for reporting and dashboard compatibility; each machine enables its own subset. IDs are unique within each parent collection. The same component or part ID may appear under another parent, so all levels must be supplied and validated together.

New schema 2.0 reports store the selected `problem`, `component` and `part` ID/name snapshots. Both JavaScript and Python validate the complete path. Older schema 1.0 reports remain unchanged and readable; their missing component is displayed as “Not recorded.” Identical retries return the original report even after catalog names or availability change. A new submission cannot omit the component when using a schema 2.0 catalog.

The fictional example has multiple problem types, components and small filtered part lists per machine. Existing flat catalogs still load through a clearly named General component; no real component assignments are guessed. The installer continues preserving existing configuration. An explicit catalog upgrade can be prepared with `configuration.upgrade_config` and validated before replacing a private runtime config under backup.

### Future parts CSV

[data/parts.example.csv](data/parts.example.csv) illustrates the future import mapping: `line_id,line_name,machine_id,machine_name,problem_type_id,problem_type_name,component_id,component_name,part_id,part_name,active`. The full ID path is the row key. Names are display labels; import logic must not infer relationships from names alone.

The scheduled CSV watcher/importer remains planned. A future importer will validate complete parent paths, update the catalog atomically, preserve historical reports and expose the refreshed hierarchy through the config API. The template does not activate an import folder, watcher or automatic refresh in this release. The current-application pictures above include the v0.6.0 hierarchy. The proposed CSV/container pictures illustrate future integration work.

## Saved reporting and dashboards

Run the Python pilot to save reports at `/`, review shift handoffs at `/today` and `/this-week`, and explore downtime charts and filtered ticket history at `/leadership`. The handoff pages refresh every minute while visible and have a manual Refresh button. The retired `/supervisor` address redirects to Leadership. The dashboards are read-only fictional-data demos for a trusted LAN.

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

The current example uses `schemaVersion: "2.0"`, `employees: [{id,name}]`, `lines: [{id,name,machines:[{id,name,problemTypes:[{id,name,components:[{id,name,parts:[{id,name}]}]}]}]}]`, and `problems: [{id,name}]`. Schema 1.0 flat machine-parts catalogs remain supported for compatibility. Every array must be nonempty; any nonempty size is supported. IDs and names must be nonempty strings. IDs are unique within employees, lines and problems respectively, within each line's machines, and within each machine's problem types, each problem type's components and each component's parts. Reusing machine or part IDs under different parents is valid. The exported pure `validateConfig` validates on load and again inside `buildReport`; the pilot validates config before opening a database.

Field order is Employee (plain select), production line (generated buttons), Machine, Problem Type, Component, Part, start time, end time and description. Each equipment dropdown waits for its parent. Changing a line, machine, problem type or component clears all descendants. Each time select provides all 96 quarter-hour values. Description is required, trimmed and limited to 2,000 characters. Names, descriptions and JSON render as text, never HTML. Controls have at least 44px touch targets and visible keyboard focus.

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
node --test tests/report.test.mjs tests/hierarchy.test.mjs
python3 -m unittest discover -s tests -v
sh -n deploy/install.sh deploy/configure.sh deploy/preflight.sh
```

Node tests exercise config validation at each scope, arbitrary sizes, every undated quarter-hour pair, strict calendar/leap/year/month/DST boundaries, single-date fallback, invalid/negative ranges, relationships, trimmed text, XSS preservation and a local receipt with network/storage access guarded against. Python tests cover central saving, restore/integrity, concurrent retries, legacy payloads, dates, config seeding/preservation and HTTP allowlisting/origin checks. The installer tests only manipulate temporary directories; tests do not deploy or manage services.

The optional Playwright harness requires separately installed development tooling and Chromium. It is not an application dependency. With Playwright available:

```sh
node tests/browser.mjs
```

Or point `PLAYWRIGHT_MODULE` to an existing Playwright module entry. It serves the example fixture in memory at the config route, so no real config is needed. It checks desktop, tablet and phone field order, cascades, optional date validation/reset, full receipt flow, no POST/storage, XSS text rendering, overflow and 44px controls. Results/screenshots go to `evidence/`. `tests/pilot-browser.mjs` is a separate explicit integration test that saves fictional reports only to `PORTAL_TEST_URL`; use a disposable local pilot for verification. Set `TMPDIR` (Unix) or `TEMP` (Windows) to a writable directory if necessary.

See [v0.6.0 verification](evidence/verification-v0.6.0.md) for the current hierarchy checks and limitations. Earlier verification files describe their named historical releases. Launcher compilation, service installation, physical browsers and live deployment require their respective environments and are not implied by unit test results.

## Changes

- **2026-12-05, architecture publication:** Published the v0.6.0 build and refreshed current workflow/data-flow pictures. Added proposed container, production-manager and executive strategy guides, with explicit implementation status and a separate container operating-model plan.

- **2026-12-05, v0.6.0 demo:** Added Machine → Problem Type → Component → Part selection, nested catalog validation, component snapshots, mixed-version history/export support, and a future CSV mapping template.

- **2026-12-05, GitHub documentation:** Published the v0.5.1 build with reporting-workflow and engineering data-flow pictures embedded above.

- **2026-12-05, v0.5.1 demo:** Removed the Supervisor page; leadership retains charts, ticket history and details. Added an idempotent fictional-history seed for October/November and a default range that includes both prior months.

- **2026-12-04, v0.5.0 demo:** Added saved ticket numbers, supervisor report history/details, leadership charts, shared filters, overlap handling and read-only dashboard APIs. The live demo preserves existing data and native service deployment.

- **2026-12-04, backend planning:** Saved the reporting and dashboard plan in BACKEND-PLAN.md, including a native Ubuntu shared demo followed by containerization after demo approval. Ticket workflow remains an open design decision.

- **2026-12-04, section shading:** Added soft green equipment, blue downtime and lavender description panels with matching edge accents. Input fields stay white for clear contrast.

- **2026-12-04, local layout update:** Compact language controls at the top right with US, Italy and Spain flag icons; removed the promotional copy, section introductions, footer and long hints. Form labels, validation and English report values are preserved.

- **2026-12-04, v0.4.0:** Added English/Italian/Spanish interface tabs while preserving English configured values and report data, plus Windows start/stop launchers for a local static demo. Language switching keeps in-progress reports and receipts intact.

- **2026-12-04, v0.3.0:** Optional independent start/end dates, strict civil calendar validation, multi-day duration fields/display, plain employee select, arbitrary scoped configuration validation, ignored local config plus fictional template, local-only static receipt and explicit separate pilot transport. Pilot preserves dated payloads and legacy undated idempotency; installer preserves existing configuration. Updated tests and public-source/setup documentation.
- 2026-12-02, v0.2.1: Existing Python SQLite pilot, systemd deployment/preflight, backup/export and Windows launcher handoff. Retained in this release.
