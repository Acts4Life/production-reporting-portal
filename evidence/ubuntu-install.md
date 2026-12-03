# Ubuntu installation rehearsal — 2026-12-02 Central

Test environment: official `docker.io/library/ubuntu:24.04` image, reporting
Ubuntu 24.04.5 LTS; Python 3.12, systemd 255.4. Disposable rootless Podman
containers on nova-forge's existing Linux test engine, with systemd as PID 1.
The installation data path was an isolated tmpfs mount, not a physical disk.
The home portal VM was not changed.

## Passed

- Fresh `sh deploy/install.sh`: dependency/mount/port preflight, all four Python
  integration tests, unprivileged portal service creation, health readiness,
  database integrity `ok` and empty initial database.
- Save one labeled fictional report through the installed HTTP API.
- Restart `portal.service`, then run the installer a second time. The report
  survived, with exactly one row and integrity `ok`.
- The repeat install created a consistent pre-update database backup under
  `/var/backups/portal-deploy-*`; that backup independently opened with the same
  one report and integrity `ok`.
- Run `portal-backup.service`; its backup independently opened with one report
  and integrity `ok`. Portal service and daily backup timer were enabled.
- A second clean Ubuntu container without `/srv/portal-data` mounted was
  rejected by preflight with exit 1 and an actionable message. This is expected
  refusal, not an installation failure.

Rehearsal support scripts are retained outside the distributable app in NOVA
`Infrastructure/Nova-Hive/portal-build-20261202/ubuntu-rehearsal.Containerfile`
and `ubuntu-verify.sh`. Test containers were stopped after verification.

## Limits

This verifies real Ubuntu packages, systemd units and repeat installation in
containers. It does not verify an Ubuntu VM reboot, physical-disk formatting,
workplace firewall/routing, off-server work backups, Claude/GitHub sign-in or a
workstation browser. The home Debian VM's separate ext4 disk and reboot were
verified during the earlier home deployment. The Ubuntu guide requires checks
on the actual work server rather than treating either rehearsal as proof of
workplace readiness.
