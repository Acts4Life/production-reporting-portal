# Production Reporting Portal: deployment handoff

The operator wants this existing application installed on an Ubuntu server at work.
Read `README.md`, then **`INSTALL-UBUNTU.md`** before taking deployment actions.
Use the implementation in this repository; do not generate a replacement app.

## Scope and source of truth

- Keep the deployment on the work LAN. This is still a fictional-data pilot,
  without employee authentication or HTTPS. Do not call it production-ready.
- Discover this server's actual OS, addresses, existing services and disk layout.
  `HOME-PILOT.md` describes generic pilot operations, not site configuration.
  Discover the actual target environment; never copy another site's configuration.
- Server data belongs on a separate mounted disk at `/srv/portal-data`.
  Application code belongs in `/opt/production-reporting-portal`.
- The installer never formats a disk. Inspect `lsblk -f` and `findmnt`; if the
  intended data disk is ambiguous, ask the operator which disk to use before writing it.
  Never format a disk with existing data or initialize the OS disk. Follow the
  explicit new-empty-disk steps in INSTALL-UBUNTU.md only after identifying it.
- Preserve existing reports. Updates use consistent SQLite backups and retain
  the old application/units. Never delete or replace a live database.
- Use available authorized permissions. The operator performs GitHub/Claude sign-ins
  and enters sudo passwords himself. Never collect, print, store or commit them.
  Do not run Claude itself as root or enable passwordless sudo to simplify setup.
- Do not modify firewall, DNS, public routing or unrelated services automatically.
  If client access is blocked, report the exact issue and proposed narrow change.
- `deploy/install.sh` performs dependency/mount/port checks, runs backend tests,
  installs systemd units and checks health. Do not substitute the static Python
  file-server command: it does not save reports.

## Completion

Complete the checks in INSTALL-UBUNTU.md. Report the installed commit, actual
work URL, data mount, database integrity, backup timer, test results and anything
not verified. Confirm a test report survives a service restart. A server-side
curl result alone does not prove another workstation can reach it. A VM reboot
requires the operator's approval if this server has other workloads.

The portal works when Claude exits; Claude is a setup tool, not a runtime
dependency. No model API, home server or external integration is needed to run it.
