# Build verification, 2026-12-02

## Successful executor steps

- `npm test` from the repository: exit 0, **7 tests passed, 0 failed**, including all **9,216** supported quarter-hour time pairs. Full output: `unit-results.txt`.
- Actual entry-point browser harness: exit 0, **4 viewport suites passed**. Chromium **159.0.8154.6**, Playwright **1.65.2**, Node **24.22.2**. Machine-readable results: `browser-results.json`.

Exact browser execution from the shared task workspace (repository parent):

```sh
FONTCONFIG_FILE="$PWD/.test-tools/fonts.conf" LD_LIBRARY_PATH="$PWD/.test-tools/sysroot/usr/lib/x86_64-linux-gnu:$PWD/.test-tools/sysroot/lib/x86_64-linux-gnu" TMPDIR="$PWD/.test-tools/tmp" PLAYWRIGHT_BROWSERS_PATH="$PWD/.browser-cache" PLAYWRIGHT_MODULE="$PWD/.test-tools/node_modules/playwright/index.mjs" node production-reporting-portal/tests/browser.mjs
```

This sandbox lacked browser libraries and font configuration. Development dependencies, browser binaries, extracted Debian Bookworm shared libraries, fonts and cache were placed only in sibling `.test-tools/` and `.browser-cache/` directories. No system packages were installed, no services restarted, and no visible desktop used. Those development directories are excluded from the source artifact. For an ordinary development environment, use the simpler README browser command.

## Entry-point acceptance checks

Each viewport suite opens the real `index.html` through loopback HTTP and exercises UI controls. It checks:

- Exact field order, all 12 line buttons and initial disabled machine/part fields.
- Empty-form rejection, unknown employee search, case-insensitive search and selection.
- Machine options filtered by line, part options filtered by machine, both cascading resets.
- 96 selectable times per clock plus the empty placeholder, quarter-hour values only.
- Same-day `08:00 → 09:15 = 75 minutes / 1.25 hours` and midnight `23:45 → 00:15 = 30 minutes / 0.50 hours`, with next-day label.
- Whitespace-only description rejection and removal of error messages after correction.
- Simulated JSON confirmation, selected IDs, correct duration, `mode: local-demo`.
- HTML-shaped description displayed as text with no interpreted image element.
- No local/session storage writes; no report network request. All observed requests are GETs for the entry HTML, stylesheet, two JS modules and fictional configuration, on the loopback origin.
- Start-new clears all selections, search, duration and receipt; configuration remains usable after reload.
- No JavaScript page errors, no horizontal document overflow, all line and submit buttons at least 44×44 CSS pixels.

| Layout | Viewport | Document width | Line grid | Screenshots |
| --- | --- | --- | --- | --- |
| Desktop | 1440×1100 | 1440 | 6 columns | desktop-filled.png, desktop-confirmation.png |
| Tablet | 768×1024 | 768 | 6 columns | tablet-filled.png, tablet-confirmation.png |
| Phone | 390×844 | 390 | 3 columns | mobile-filled.png, mobile-confirmation.png |
| Small phone | 320×740 | 320 | 3 columns | small-mobile-filled.png, small-mobile-confirmation.png |

Full-page screenshots were captured from Chromium. Desktop and phone filled screenshots were visually inspected after the final validation-message fix. The implementation's automated tests are distinct from the separate independent QA task NOV-982.

## Original build publication check

- Existing GitHub connector authenticated as `Acts4Life`.
- Connector metadata lookup for `Acts4Life/production-reporting-portal` returned **404 Not Found**, meaning absent or inaccessible. It is not a verified repository URL.
- The installed connector exposes file/tree/commit operations but has no repository-creation operation.
- `gh api user --jq .login` returned exit **4**, requesting CLI authentication. No credential files were read or printed.
- Tool discovery found a repository-creation operation in an alternate integration, but reported **no active GitHub connection** for that operation. It was not executed; no connection or credential change was requested.
- No remote push or Pages deployment occurred. No verified public repository or live demo URL is available. This is the brief's tested-source fallback.

Physical devices, Safari, screen readers, a production backend and unattended kiosk operation remain unverified. Reports intentionally disappear when leaving or resetting the page. Equal times mean zero; durations of 24 hours or more are not represented.

## GitHub handoff, 2026-12-02

The publication checks above describe the original sandbox build. Ryan subsequently requested a repository he can clone at work. The existing host GitHub CLI authenticated as `Acts4Life`; the tested source was copied out of the NOV-980 workspace without changing that workspace. All seven logic tests passed again on the Windows checkout, including all 9,216 time pairs. Desktop and phone screenshots from the independent QA run were visually reviewed. The README now includes private-repository clone instructions and Python launch commands for Windows, macOS and Linux. The repository remains a local simulation with no persistent report storage.
