# Home pilot, 2026-12-02

Open **http://192.168.10.14:8080/** while connected to Ryan's home network. This is a home test deployment with fictional data, HTTP and no employee authentication. It is not published to the internet and is not a work deployment. No firewall, public DNS or port-forwarding changes were made. The address is currently a DHCP lease; reserve it before a wider rollout. The LAN launcher will need an updated address after a move to work.

## Flash-drive launcher

The private GitHub release includes `ProductionReporting-Windows-Pilot.zip`. Extract it, copy the entire folder onto a flash drive, then copy that folder onto each Windows PC and double-click `ProductionReporting.exe`. Keep `portal-url.txt` beside it. A normal Windows shortcut can be placed on the desktop or Start menu. The launcher opens Microsoft Edge in an app window, falling back to the default browser if Edge is absent. It contains no database and does not install a local server. PCs need network access to the server and Windows with .NET Framework 4.x, but no Git, Node or Python.

This is a portable launcher, not an installer. It is unsigned; workplace policy may require IT approval. The executable was compiled successfully; it has not been manually launched on a separate physical PC. Build it on Windows with:

```powershell
.\launcher\build.ps1 -PortalUrl 'http://YOUR-SERVER:8080/'
```

## Server and storage

- Proxmox: nova-hive, VM **101**, name **nova-reporting**; Debian 13.
- 2 CPU cores, 4 GB RAM, 40 GB system disk; 100 GB separate data disk, serial `PORTALDATA`.
- Data mount `/srv/portal-data`, ext4, UUID `282324e8-758d-4215-bcaf-e206f576c87c`.
- Database `/srv/portal-data/reports.sqlite3`; WAL, full synchronous commits and a 15-second busy timeout.
- Application `/opt/production-reporting-portal`, owned by root; service runs as unprivileged `portal`.
- `portal.service` starts on boot and requires the data mount. It will not silently write the database onto the system disk when that mount is absent.
- `GET /api/health` reports `storage-warning` at 80% data-filesystem usage. This is a health indicator, not an external notification system.

The 100 GB is a thin-provisioned maximum, not guaranteed physical capacity. Monitor both Proxmox's thin pool and the guest filesystem. The two virtual disks share the host's physical SSD and therefore do not provide hardware redundancy.

## Saving, errors and exports

Server mode is explicitly labeled **Home pilot**. Required fields, valid employee IDs and line/machine/part relationships are checked again on the server; durations and timestamps are generated there. Reports survive reset, reload, service restart and VM reboot. A duplicate ID with changed contents is rejected. If a save fails, the form stays filled and can be retried. Leaving the page while a report is unsaved still discards that unfinished form; there is no offline queue.

Administrators can export on the VM; no anonymous report-listing/download endpoint is exposed:

```sh
sudo -u portal python3 /opt/production-reporting-portal/server/portal.py export --data /srv/portal-data --output /srv/portal-data/export-YYYYMMDD.csv
sudo -u portal python3 /opt/production-reporting-portal/server/portal.py check --data /srv/portal-data
```

Choose a new export filename each time. CSV values that could be interpreted as spreadsheet formulas are escaped.

## Backups and recovery

- VM: `portal-backup.timer` creates a consistent SQLite backup daily at 02:15 America/Chicago, retaining the latest **7** timestamped copies in `/srv/portal-data/backups/`.
- Off VM: Windows task **NovaPortalBackup** runs at 02:45 on nova-forge, using the existing SSH identity and normal interactive user session. It makes a consistent backup, copies it to NOVA `Infrastructure/Nova-Hive/portal-backups/`, verifies SHA-256, and retains **14** copies. Nova-forge must be on and Ryan signed in; missed jobs use StartWhenAvailable. The always-on VM backup still runs if the PC is off.
- Backup helper: NOVA `Infrastructure/Nova-Hive/portal-build-20261202/backup-portal.ps1`.
- These are report-database backups, not whole-VM backups. Source/deployment scripts are in GitHub. Backups contain report data and must stay private.

To restore, first stop `portal.service` and preserve the entire current data directory, including SQLite sidecar files. Verify the chosen backup with SQLite `PRAGMA integrity_check`. Copy it into a **new empty data directory** as `reports.sqlite3`, set owner `portal:portal`, then switch to that directory during a maintenance window. Do not overwrite a live database or mix a restored database with stale WAL/SHM files. For migration, mount a new disk, restore there, adjust the service's data path and ReadWritePaths together, test, then retain the old disk until acceptance.

Application rollback: previous files and unit definitions are saved under `/var/backups/portal-deploy-*` before each install. The initial fstab backup is `/var/backups/portal-provision/fstab.pre-data-20261202`. Stop the service, restore the previous application/units, reload systemd and start; changing the application does not replace the data disk. Preserve a consistent DB backup before any future schema change.

## Reproduce on another Debian VM

Attach a separate data disk, format/mount it at `/srv/portal-data`, and review `deploy/install.sh`. From this repository run `sudo sh deploy/install.sh`. That installer deliberately refuses to run without the data mount and does not format disks. Python 3 and systemd are the only server dependencies. Initial home-VM provisioning code lives separately in NOVA `Infrastructure/Nova-Hive/portal-build-20261202/`, with no credentials embedded.

## Verification

- Existing 7 JavaScript tests, including every 9,216 quarter-hour time pair, passed.
- Four Python integration tests passed on Windows and Debian: save/reopen/restore; 8 concurrent identical submissions producing one record; invalid selections and times rejected; HTTP static allowlist and cross-origin protection.
- Live Chromium tests passed at 1440×1100, 768×1024, 390×844 and 320×740. Four labeled fictional reports were saved. Each test dropped the first receipt after the server saved, then retried successfully with the same ID. No horizontal overflow or JavaScript page errors.
- VM reboot verified: data disk remounted, service started automatically, database integrity `ok`, exactly four reports retained.
- A consistent backup was copied off VM and SHA-256 verified. Browser evidence is retained in NOVA `Infrastructure/Nova-Hive/portal-build-20261202/browser-evidence/`.
- Physical work PCs, workplace network reachability, HTTPS, authentication, offline operation and high-volume production load have not been verified.
