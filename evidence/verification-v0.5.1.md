# v0.5.1 verification - December 5, 2026

This record covers the current fictional-data native demo and source publication. It contains no deployment address, runtime config, report export or database.

## Automated checks

- Nine Node logic/configuration tests passed, including all undated quarter-hour combinations, strict dates, scoped identifiers, description handling and static local-only receipts.
- All 19 backend tests passed on Linux for this source build. Coverage includes persistence/retry behavior, HTTP boundaries, configuration preservation, dashboard overlap/clipping/daily rollups, default calendar ranges, pagination and retired-page redirection.
- History tests validate all 750 generated reports against a reduced arbitrary configuration, deterministic UUIDs, exact 425/325 monthly counts, repeat-safe seeding, preservation of existing payloads and rollback on a conflicting seed ID.
- Windows passed 18 applicable backend tests; its POSIX installer case was skipped.
- JavaScript syntax and the README image paths were checked before publication. Shell scripts use LF line endings through .gitattributes.

## Live browser observations

The native demo's report submission, saved receipt, service-restart persistence, leadership filters/charts, ticket detail, interface translations and phone/tablet layout were inspected. After adding history, October 2026 showed 425 reports and November showed 325. Page two of November's ticket history and a fictional ticket detail were checked. The former Supervisor address redirected to Leadership, with no Supervisor navigation remaining. No browser console errors were observed in those checks.

Existing report payloads matched a pre-update backup exactly. Before/after SQLite backups passed checksum and integrity checks on a separate client. These are functional demo observations; authentication, HTTPS and production readiness are outside this release.

The optional Playwright harnesses are development tools and were not rerun as a full scripted viewport matrix for this publication. The pilot harness now checks the current two-page navigation instead of a removed decorative badge. Earlier scripted browser-matrix results are historical and are documented in their release-specific files.
