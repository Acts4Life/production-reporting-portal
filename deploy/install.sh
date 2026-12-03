#!/bin/sh
set -eu
# Run as root from an unpacked, reviewed source bundle on Debian.
[ "$(id -u)" = 0 ] || { echo 'Run with sudo.' >&2; exit 1; }
mountpoint -q /srv/portal-data || { echo 'Mount the separate data disk at /srv/portal-data first.' >&2; exit 1; }
cd "$(dirname "$0")/.."
id portal >/dev/null 2>&1 || useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin portal
backup_dir="/var/backups/portal-deploy-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$backup_dir"
if [ -d /opt/production-reporting-portal ]; then
    cp -a /opt/production-reporting-portal "$backup_dir/app"
fi
for unit in portal.service portal-backup.service portal-backup.timer; do
    if [ -f "/etc/systemd/system/$unit" ]; then cp -p "/etc/systemd/system/$unit" "$backup_dir/"; fi
done
systemctl stop portal.service 2>/dev/null || true
mkdir -p /opt/production-reporting-portal
for path in index.html css js data server; do
    cp -R "$path" /opt/production-reporting-portal/
done
chown -R root:root /opt/production-reporting-portal
chmod -R a+rX /opt/production-reporting-portal
chown portal:portal /srv/portal-data
chmod 700 /srv/portal-data
install -m 644 deploy/portal.service deploy/portal-backup.service deploy/portal-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now portal.service portal-backup.timer
systemctl is-active portal.service
echo "Previous application and units (if any): $backup_dir"
