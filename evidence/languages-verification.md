# v0.4.0 local language preview — 2026-12-04 Central

English is the default. The English, Italian and Spanish controls translate the interface while preserving English configuration names, dropdown prompts, example input text and all entered values. Language changes preserve in-progress selections/dates, validation state and existing receipt JSON. No locale is stored in reports or browser storage.

Verified:

- Nine Node report/configuration tests passed. Translation dictionaries have matching, nonempty keys; error mapping and duration interpolation were checked.
- All four static browser viewport suites passed at 1440×1100, 768×1024, 390×844 and 320×740, including switching through every language on filled reports and date errors, Spanish submission with English JSON, translated confirmations without receipt changes, and language-preserving reset. No horizontal overflow, report network traffic, browser storage or JavaScript errors; controls meet the 44px target check.
- Ten Python backend tests passed on Linux. Windows passed its nine applicable backend tests; the POSIX installer test was skipped there.
- Four disposable pilot browser viewport suites passed, including translated saving notices, dated saving and lost-response retries. Exactly four unique reports were stored despite retries; the temporary server/database were closed.
- The running Windows demo was opened and checked in the PC's browser in English, Italian and Spanish, then left in English for testing.
- The Windows launcher passed initial startup, reuse, stop/restart and Windows PowerShell invocation. It binds only to loopback and preserves the ignored local configuration. Runtime state/logs remain under ignored `var/`.

The local static demo remains running at `http://127.0.0.1:8765/` for user testing. It simulates submissions without saving reports. No existing deployed pilot or hosting configuration was changed. These language changes are local source changes pending user review; this record does not claim a GitHub push.
