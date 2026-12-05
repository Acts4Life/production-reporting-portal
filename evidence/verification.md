# v0.3.0 verification — 2026-12-04 Central

The implementation was prepared through Paperclip using GPT-6.1 with high reasoning, then independently reviewed and tested before the GitHub update. Every baseline source hash was checked against Git blobs at `718ecc5eac0a8be95848e1bfba694f2bdf2ba12b`. Final review corrected the days-only display and widened date controls on small phones.

## Passed checks

- `node --test tests/report.test.mjs`: **9 passed**, including all 9,216 undated quarter-hour pairs, calendar boundaries and errors, single-date fallback, arbitrary nonempty configuration sizes, scoped IDs, report relationships, trimmed description limits, and a local receipt with network/storage access guarded against.
- `python3 -m unittest discover -s tests -p test_server.py -v`: **10 passed** on Linux. Covers save/reopen/backup, concurrent retries/conflicts, HTTP protections, dated reports, legacy retries without rewriting stored records, CSV dates, malformed config, and configuration initialization/preservation. Windows also passed its nine applicable tests; its POSIX installer test was skipped there and passed on Linux.
- `node --check` on every `js/*.js` and `tests/*.mjs`: passed.
- `sh -n deploy/install.sh deploy/configure.sh deploy/preflight.sh`: passed.
- `node tests/browser.mjs`: **4 static viewport suites passed**, at 1440×1100, 768×1024, 390×844 and 320×740. Checks plain employee selection, field order, cascading resets, 96 time options, optional date errors/fallback/reset, days-only display for different dates, receipt flow, text-only rendering, no report network traffic or browser storage, no horizontal overflow and control targets of at least 44px.
- `node tests/pilot-browser.mjs`: **4 pilot viewport suites passed** against a disposable loopback server with temporary SQLite data. Checks dated saving, lost-receipt retries with the same UUID, preserved form contents after failure, reset/reload, overflow and JavaScript errors. The database contained exactly four unique dated reports after the retry tests. The temporary server and database were closed afterwards.
- Desktop and small-phone screenshots were visually inspected. Full date values are visible on narrow screens. Generated screenshots and browser JSON are ignored local artifacts; obsolete tracked screenshots were removed.
- Tests used the fictional example or temporary fixtures, without requiring ignored `data/config.json`. Git ignore/tracking checks confirmed that the local configuration is excluded and the example is tracked.

Browser verification used Chromium 159.0.8154.6 and existing Playwright 1.65.2 development tooling, with its previously extracted libraries/fonts. No application dependencies or system packages were installed. Logic tests also passed on Node.js 26.4.0; Linux checks used Node.js 24.22.2 and Python 3.13.5.

## Limits

These are source and disposable local-test results. No existing live server, system service, deployment, network configuration or production data was changed. Ubuntu/systemd installation, Windows launcher compilation, physical phones, iOS Safari and assistive-technology certification were not tested for this release. `ubuntu-install.md` is historical baseline evidence and is labeled accordingly.
