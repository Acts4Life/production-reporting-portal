# Production Reporting Portal Backend Plan

Planning record: December 4, 2026.

Build one self-contained application for downtime reporting, supervisor follow-up and leadership dashboards. Use the Ubuntu server for a shared functional demo, running the application directly as a managed service. Containerize after stakeholders approve the demo. Freshservice is outside this design.

## Implementation status: December 4, 2026

The native v0.5.0 demo now includes saved ticket receipts, supervisor history/details, leadership charts and shared date/equipment/category filters. Existing records remain intact. Totals merge overlapping events per machine; category charts show summed report duration. The actual home demo VM runs Debian 13 with systemd and SQLite, following the same native hosting design. Docker remains the phase after demo approval.

Supervisor notes, corrections/history, active repair assignments, authenticated roles and comparisons between periods remain planned. The current pages are read-only views of fictional data on a trusted LAN. This status records the implemented subset; the design below remains the roadmap.

## Updated scope: December 5, 2026

The user removed the separate Supervisor page. Reporting and Leadership remain; Leadership already includes ticket history and details. The fictional demo history now includes 425 October and 325 November 2026 reports, with existing submissions preserved. The roadmap below is historical; any future supervisor workflow should be reconsidered within the remaining pages. Docker still follows demo acceptance.

## Catalog update: December 5, 2026

The selected equipment path is now Machine → Problem Type → Component → Part. Future parts CSV rows must identify all of these levels, with line and stable IDs, so the UI can narrow the part list. Schema 2.0 reports snapshot component details while historical reports retain their original data. Scheduled file scanning, atomic CSV ingestion and configuration refresh remain later work; this native demo adds the hierarchy and illustrative CSV format.

## Expanded container and production-software proposal

See [CONTAINER-ARCHITECTURE.md](CONTAINER-ARCHITECTURE.md) and the README's proposed visual guides for independent department applications, host-mounted persistence, CSV inbox/archive flows and app-level cost/value tracking. These remain proposals; the current implementation is the native v0.6.0 demo with the four-level part lookup.

## Application pages

| Page | Purpose |
| --- | --- |
| Employee reporting | Keep the current simple form, save submissions reliably, and return a ticket number and saved confirmation. |
| Supervisor dashboard | Search and filter reports by date, line, machine and category; review records, add notes, correct classifications and track follow-up. Add assignment and repair statuses if the active-ticket workflow is selected. |
| Leadership dashboard | Show reported downtime trends, recurring problems, affected equipment and comparisons across reporting periods. Allow charts to open the records behind each total. |

All pages share one backend and database. English, Italian and Spanish remain interface choices; configured names, identifiers and report fields stay consistent, and entered text is preserved.

## Hosting sequence

| Stage | Host | How it runs |
| --- | --- | --- |
| Current visual preview | This Windows PC | The static demo simulates submissions and does not save reports. |
| Shared functional demo | Ubuntu server | The backend runs directly under systemd, saves records to SQLite and serves the reporting and dashboard pages to browsers on the local network. Docker is not required for this stage. |
| After demo approval | The same Ubuntu server can remain the host | Package the application in Docker, managed with Compose, with persistent data mounted separately. A different host is optional, not required by containerization. |

The existing Python/SQLite pilot provides a starting point for validation, saving, repeat-submission handling, backups and CSV export. Extend and test that foundation alongside the new dashboard features. Existing Ubuntu deployment guidance is in [INSTALL-UBUNTU.md](INSTALL-UBUNTU.md); service and storage definitions are under `deploy/`.

For the shared demo, browsers connect to one server URL. The server owns the database on its local disk. Browser clients do not open the SQLite file directly. This arrangement fits SQLite's documented server-side uses for modest workloads. [SQLite guidance](https://www.sqlite.org/whentouse.html)

## Records and workflow

The backend validates identifiers and parent-child relationships, calculates downtime, commits the record, and only then returns a saved receipt. A retried submission must return the same ticket rather than create another record.

Each report needs a stable ID, a readable ticket number, employee and equipment references, problem category, description, occurrence dates and times, downtime and a separate submission timestamp. Default the incident date to today while allowing backdated entries, so charts group events by when they occurred. Preserve original report details and record supervisor corrections and notes in an update history.

Equipment downtime and ticket status are separate measurements. Reviewing or closing a ticket tomorrow must not add a day to the equipment's downtime. Define rules for duplicate and overlapping reports before publishing rollups, so one stoppage does not inflate the totals. Distinguish reported machine downtime from line downtime when several machines stop together.

Start dashboards with reported downtime, event counts, daily/weekly/monthly trends, top affected lines and machines, and recurring problem categories. Availability and OEE require additional production and schedule data and are later scope.

Use backend-enforced roles for supervisor editing and leadership access. The employee dropdown identifies the employee named in a report; it does not authenticate a supervisor. Build the shared demo with fictional records and suitable demo accounts.

## Implementation sequence

1. Add durable submission and a searchable report history. Confirm ticket numbers, validation, repeat-submission behavior and persistence after restart.
2. Add supervisor review, notes and correction history. Add assignment and active-issue statuses if that workflow is selected.
3. Add leadership charts and shared filters. Reconcile every summary with the underlying report list and defined overlap rules.
4. Package the native Ubuntu demo with startup, backups, exports, sample history and a separate reset operation for fictional demo data. Keep application assets local so normal operation does not depend on an external service.
5. Demonstrate the full workflow to stakeholders, collect feedback and agree on the accepted behavior.
6. After approval, add and test the Docker image and Compose deployment, preserving the accepted workflow and records.

## Prepare for containerization during development

Keep application code, configuration and persistent data separate from the start. Follow the existing deployment conventions: application code under `/opt/production-reporting-portal`, with the intended separate data mount at `/srv/portal-data`. Make runtime paths, port and facility timezone configurable. Keep real configuration, database files, backups and credentials out of Git and application images.

For the later container deployment, keep the database on persistent storage outside the container's writable layer. A bind mount can retain the existing data directory on the Ubuntu host; a managed volume is another option after its storage and backup location are agreed. Mount runtime configuration separately. Container replacement must preserve report data. [Docker persistence guidance](https://docs.docker.com/guides/docker-concepts/running-containers/sharing-local-files)

Plan the native-to-container transition as a controlled handover: take a consistent backup, stop native application writes, start the container with the intended data and permissions, verify records and dashboard totals, test restart persistence and backups, and retain a rollback path. Keep the same browser address where practical. Containerization changes application packaging; database schema changes remain separate migrations.

## Demo acceptance

- A submitted report receives a saved receipt and survives application and server restarts.
- An unchanged retry produces one record; invalid selections or dates are rejected.
- Supervisor notes and corrections have a history, and roles enforce access.
- Dashboard totals reconcile with saved reports, including the agreed duplicate and overlap rules.
- Interface language changes preserve English configuration values and entered data.
- Backup restoration is demonstrated with disposable data, and resetting sample data cannot affect retained records.

## Open decisions

The first workflow decision remains unanswered: do employees submit completed downtime reports, or open tickets when equipment stops and update them when production resumes? Support for both is possible, but it changes required fields, supervisor actions and dashboard measures.

Also agree on the first supervisor filters and charts, who may correct records, the facility timezone and shift boundaries, and the target Ubuntu host's actual storage and network settings before deployment.

This is a saved design plan. Backend implementation, Ubuntu deployment and containerization follow a separate request to carry out that work.
