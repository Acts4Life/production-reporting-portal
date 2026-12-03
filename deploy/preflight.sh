#!/bin/sh
# Read-only installation checks. Does not install packages, format or mount disks.
set -eu
fail() { echo "Preflight: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || fail 'Run with sudo.'
for command in python3 systemctl mountpoint findmnt useradd runuser curl ss; do
    command -v "$command" >/dev/null || fail "Missing $command. See INSTALL-UBUNTU.md prerequisites."
done
python3 -c 'import sys, sqlite3; assert sys.version_info >= (3,10), "Python 3.10+ required"' || fail 'Python/SQLite unavailable.'
[ -d /run/systemd/system ] || fail 'A booted server with systemd is required.'
mountpoint -q /srv/portal-data || fail 'Mount a separate data disk at /srv/portal-data first. See INSTALL-UBUNTU.md.'
[ "$(findmnt -n -o TARGET --target /srv/portal-data)" = /srv/portal-data ] || fail 'Unexpected data mount.'
if ss -ltnH 'sport = :8080' | grep -q .; then
    systemctl is-active --quiet portal.service || fail 'Port 8080 is occupied by another service; leave it intact and resolve the port choice first.'
fi
echo 'Preflight passed. Data mount:'
findmnt /srv/portal-data
df -h / /srv/portal-data
