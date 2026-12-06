# LAN pilot operations

This is operating guidance for the optional Python pilot, not evidence that this source version is deployed. Use a site-approved server address; no live address, device identifier or report data belongs in this public repository.

## Start and clients

Copy `data/config.example.json` to `data/config.json` for local fictional tests. Start with `python3 server/portal.py serve --data ./var --host 127.0.0.1 --port 8080`. The server defaults to loopback; LAN binding requires an intentional operator choice. Unlike a static HTTP server, it serves the explicit pilot bootstrap and saves reports centrally. The page labels this mode and its saving behavior. The pilot supplies no authentication or HTTPS, so use fictional data until site access controls and data handling are approved.

The Windows launcher source/build script is in `launcher/`. Build on Windows with .NET Framework using `launcher/build.ps1 -PortalUrl http://SERVER-ADDRESS:8080/`, replacing the placeholder. Keep the generated `portal-url.txt` beside `ProductionReporting.exe`; change the text file when moving servers. Clients need a browser and network access, not a local database, Python or Node. The launcher is unsigned and may need site approval.

## Deployment and storage

Review [INSTALL-UBUNTU.md](INSTALL-UBUNTU.md) before installation. The existing installer targets a systemd server, application files under `/opt/production-reporting-portal`, and a separately mounted data filesystem at `/srv/portal-data`. It does not format disks or change networking. It checks mount and port readiness, runs backend tests, backs up the existing application/database/units, preserves the existing installed configuration, then starts the service and polls health.

On a fresh installation it copies a supplied local `data/config.json`, otherwise the fictional example, and validates it. Subsequent installs never overwrite an existing config. An invalid installed config fails before stopping the running service. Keep a separate private copy of production configuration and database backups.

SQLite reports survive application reset/reload and service restart. The server validates selections/dates, computes duration and supplies saved timestamps. Duplicate identical UUID submissions return the existing record; changed contents with the same UUID are rejected. A failed save preserves the filled form for retry; there is no offline queue. Leaving the page discards unsaved work.

## Backup, export and recovery

The existing backup service/timer creates consistent SQLite backups on the data filesystem and retains seven timestamped copies. Arrange and verify a separate site-approved off-server copy. Check both guest free space and physical backing capacity; two virtual disks on one physical disk are not redundancy. `/api/health` returns `storage-warning` at 80% filesystem use; it is not an external notification service.

Administrative commands, after replacing paths as appropriate:

```sh
python3 server/portal.py check --data ./var
python3 server/portal.py backup --data ./var --output ./backup-UNIQUE.sqlite3
python3 server/portal.py export --data ./var --output ./export-UNIQUE.csv
```

Backup and export output paths must be new files. CSV adds optional start/end dates and duration units; old undated rows export empty dates. Spreadsheet formula-like text is escaped. There is no anonymous report listing/export endpoint.

For restoration, stop the service during an approved maintenance window, preserve the current whole data directory including SQLite sidecars, verify backup integrity, and restore into a new empty directory as `reports.sqlite3`. Set correct ownership and switch the service's data path and writable-path restriction together. Never overwrite a running database or mix restored data with old WAL/SHM files. Retain the previous directory until acceptance.

For application rollback, the installer saves previous app files and units under its printed `/var/backups/portal-deploy-*` directory. Restore those under an approved maintenance procedure while preserving the data filesystem and consistent database backup. Older application code cannot represent optional dates; rehearse rollback before adopting dated reports. No live service, reboot or deployment acceptance is established by this source handoff.

## Catalog hierarchy and existing records

Schema 2.0 catalogs nest machine/problem type/component/part collections. Keep the runtime config private and back it up before replacing it. `configuration.upgrade_config` makes a compatibility catalog that preserves every existing ID/name under General components; site-specific or CSV-derived component assignments require an explicit mapping. The installer preserves existing valid configuration and does not assign real parts to guessed components.

New form submissions carry component snapshots. Existing reports are not rewritten. Mixed-version CSV exports include a Component column, empty for historical rows that never recorded one. A retried saved UUID is compared with the original selection IDs and input values, allowing an identical retry even if the current catalog was later renamed or changed.

The parts CSV template documents a future importer; no scheduled folder watcher is installed by this release. Reusing the history seed after changing its catalog may correctly reject a conflicting existing seed ID rather than rewrite old demo records. Do not reseed the live history to migrate the catalog.
