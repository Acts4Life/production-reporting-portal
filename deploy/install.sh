#!/bin/sh
set -eu
# Run as root from an unpacked, reviewed source bundle on Ubuntu or Debian.
[ "$(id -u)" = 0 ] || { echo 'Run with sudo.' >&2; exit 1; }
cd "$(dirname "$0")/.."
sh deploy/preflight.sh
python3 -m unittest discover -s tests -v
id portal >/dev/null 2>&1 || useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin portal
mkdir -p /var/backups
backup_dir="$(mktemp -d /var/backups/portal-deploy-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX)"
echo "Deployment backups: $backup_dir"
if [ -d /opt/production-reporting-portal ]; then
    cp -a /opt/production-reporting-portal "$backup_dir/app"
fi
if [ -f /srv/portal-data/reports.sqlite3 ]; then
    python3 server/portal.py backup --config /opt/production-reporting-portal/data/config.json --data /srv/portal-data --output "$backup_dir/reports.sqlite3"
fi
for unit in portal.service portal-backup.service portal-backup.timer; do
    if [ -f "/etc/systemd/system/$unit" ]; then cp -p "/etc/systemd/system/$unit" "$backup_dir/"; fi
done
sh deploy/configure.sh "$PWD" /opt/production-reporting-portal
systemctl stop portal.service 2>/dev/null || true
# Config validation and seeding happen before stopping the running service.
for path in index.html leadership.html handoff.html css js server; do
    cp -R "$path" /opt/production-reporting-portal/
done
# The previous application was backed up above; retire its removed page.
rm -f /opt/production-reporting-portal/supervisor.html
cp -p data/config.example.json /opt/production-reporting-portal/data/config.example.json
cp -p data/handoff.example.json /opt/production-reporting-portal/data/handoff.example.json
chown -R root:root /opt/production-reporting-portal
chmod -R a+rX /opt/production-reporting-portal
chown portal:portal /srv/portal-data
chmod 700 /srv/portal-data
install -m 644 deploy/portal.service deploy/portal-backup.service deploy/portal-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now portal.service portal-backup.timer
systemctl is-active portal.service
curl --fail --silent --show-error --retry 15 --retry-delay 1 --retry-connrefused --max-time 3 http://127.0.0.1:8080/api/health
runuser -u portal -- python3 /opt/production-reporting-portal/server/portal.py check --data /srv/portal-data
echo
echo 'Installed. Open http://<this-server-LAN-address>:8080/ from a client on the same network.'
echo "Previous application and units (if any): $backup_dir"
