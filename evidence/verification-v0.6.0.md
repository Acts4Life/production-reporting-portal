# v0.6.0 hierarchy verification - December 5, 2026

The new catalog and report model support Machine → Problem Type → Component → Part. New tests validate every parent relationship, scoped duplicate IDs, arbitrary nonempty counts, canonical names, missing components, future CSV example paths, mixed-version export and original-record retry behavior after catalog changes. The existing duration, configuration, storage and HTTP regression tests remain focused on explicit legacy fixtures.

Fourteen Node tests passed. All 28 backend tests passed on Linux, including the added regression that checks preservation of every original fictional part ID and Unicode name. Twenty-six Windows backend tests passed before that regression was added; its targeted hierarchy suite also passed on Windows. The Windows POSIX installer case was skipped.

An isolated browser preview verified the field order, disabled descendants, narrowed part lists, component/problem/line cascading resets, translated labels with unchanged English options, schema 2.0 saving and ticket details. A legacy ticket remained readable with Component shown as Not recorded. Phone layout at 390 pixels had no horizontal overflow and all visible controls met 44-pixel height. No JavaScript console errors were observed.

The optional Playwright harnesses were adapted to the new path. A full scripted browser viewport matrix was not rerun. The scheduled CSV watcher/importer remains future work; data/parts.example.csv is a mapping example only. The approved native update preserved all 757 original report payloads exactly. A new component-aware verification report survived service restart; identical schema 1.0 and 2.0 retries were confirmed. October and November totals remained 425 and 325. Before/after database copies passed checksum and integrity checks on another client. The live browser verified the complete hierarchy, exact Unicode part names, Spanish labels, filtered parts and saved component details. Automatic CSV ingestion remains future work.

## GitHub publication checks

The publication refreshes both current-app diagrams to v0.6.0 and includes four clearly labeled future/business guides. The full parts hierarchy appears in the native workflow and planned CSV lookup. The container plan distinguishes implemented native behavior from future Docker, proxy, CSV-import and browser-refresh work. README image paths and PNG signatures are checked, and the exact committed image blobs are verified after publishing. No runtime configuration, database, archive or private operational record is included.

Publication rerun: all 14 Node tests and 27 applicable Windows backend tests passed; the POSIX installer case was skipped on Windows. The same runtime code passed all 28 backend tests on Linux during the verified native deployment.
