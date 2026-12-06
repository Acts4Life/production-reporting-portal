# Proposed production application platform

Status: design proposal. The v0.6.0 reporting application is a native Python/SQLite demo. This repository does not yet provide a Docker image, Compose deployment, HTTPS gateway, scheduled CSV importer or automatic browser catalog refresh. The pictures and this document describe the intended next phase.

## Scope and business purpose

Target stable production workflows with an expected useful life of years. Production experts define the need and validate the logic; AI assists coding, testing and documentation. Reuse a common software foundation while adapting the production logic. Evaluate each app against a purchased alternative using total cost, capability and support needs.

Selection, Glaze Line and Maintenance are example departments. Each application has its own versioned image and Compose project, business and technical owners, configuration and data. A department may ultimately use several focused applications. One application can be updated independently of the others; the shared host and network remain availability dependencies.

## Browser access and hosting

Approved phones, tablets and computers connect through a web browser on the plant network. A planned HTTPS reverse proxy routes internal application addresses to the appropriate service. The illustrative addresses use the reserved .example domain. Devices do not connect directly to SQLite or filesystem shares.

Each application keeps its own private app network and resource limits. A common gateway can route to the app networks. These proposed access controls and deployment definitions need a plant-approved implementation; they are not enabled by the current native demo.

## Storage outside containers

| Host folder example | Intended use | Container access |
| --- | --- | --- |
| /srv/plant-apps/selection/data/ | Selection's live database/configuration/state | Selection read/write |
| /srv/plant-apps/selection/archive/ | Timestamped Selection CSV exports | Selection read/write |
| /srv/plant-apps/glaze-line/data/ and archive/ | Glaze Line's separate data and exports | Glaze Line read/write |
| /srv/plant-apps/maintenance/data/ and archive/ | Maintenance's separate data and exports | Maintenance read/write |
| /srv/plant-imports/parts-inbox/ | Completed parts CSV files supplied by automation | Read-only to apps needing the catalog |

Bind mounts map those host folders into the intended app. Container replacement preserves the host data. Do not share one writable SQLite database between independent apps. Each database remains server-local; consistent database backups and CSV archives are copied to separate backup storage. An archive folder alone is not the backup plan. [Docker bind mounts](https://docs.docker.com/engine/storage/bind-mounts/)

## Planned parts-file ingestion

1. External company automation writes a temporary file in the inbox and renames it to a completed .csv filename.
2. An app's scheduled importer periodically reads completed new files from its read-only inbox mount.
3. It validates the whole file, including required columns, canonical type names, IDs, duplicates and every parent relationship.
4. It identifies catalog rows by the complete line/machine/problem-type/component/part ID path, records file hashes in its own data, and applies accepted changes atomically.
5. The config API exposes the new catalog version. A planned browser refresh then shows the latest choices through Machine → Problem Type → Component → Part.

The full CSV example is [data/parts.example.csv](data/parts.example.csv). The technical picture shows only its path-key columns for readability. Input files are not moved or rewritten by a read-only importer. Import outcomes/errors belong in each app's own data. A duplicate file is skipped; an invalid file retains the last good catalog. Historical report snapshots remain unchanged. Deactivating a catalog entry should preserve its old references rather than delete history.

## Planned CSV archives and recovery

Schedule exports into each app's host archive directory. Write a temporary export and rename it only after completion. CSV files provide interchange and human-readable archival snapshots; the live database remains the operational record. Take consistent database backups as well as archive copies, verify restore procedures and retain the prior image/config for a controlled rollout or rollback.

## Cost and value per application

Track the initial build separately from monthly operation. Build investment includes process mapping, AI use, development, testing and deployment. Monthly ownership includes allocated CPU/memory, storage, backups, maintenance and support. Resource usage is one part of total cost; agree an allocation rule for shared infrastructure.

Assign business and technical owners, establish a baseline and review actual results. Candidate measures include adoption, time released, reduced rework, traceability and vendor fees genuinely avoided. Separate cash savings from time released. Benefits and payback need evidence; this proposal does not claim measured production savings.

The executive focus is long-lived production tools and retained process knowledge. Supervisors and crews can use consistent information to understand work, share lessons and prioritize action. AI does not replace production acceptance, and containerization does not remove software maintenance.

## Rollout sequence

Start with one production workflow. Define its acceptance checks and expected service life, implement the container and persistent-data mapping, verify backups and independent updates, then pilot it with production users. Measure cost and outcomes before deciding to improve, expand or stop. Keep the existing native service and its records recoverable during the transition.
