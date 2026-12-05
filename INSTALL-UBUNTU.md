# Install on an Ubuntu server with Claude Code

Use this repository to reproduce the portal at work. No connection to another
installation is required. The source repository is public; keep real config and reports private. Target: **Ubuntu
Server 24.04 LTS**, Python 3.12 and systemd.
Ubuntu installation rehearsal results are recorded in `evidence/ubuntu-install.md`.

## 1. Prepare the server

Suggested pilot VM: 2 cores, **4 GB RAM minimum** (8 GB gives Claude more room),
40 GB system disk and a separate 100 GB data disk. Give it a stable work-LAN
address using your normal IT process. Internet access is needed to install
packages, authenticate Claude and clone the public source repo. The running portal
does not need an internet connection. Set the server's timezone deliberately;
backup timer times follow that timezone.

From a normal user account with authorized sudo access:

```sh
sudo apt-get update
sudo apt-get install -y git curl ca-certificates python3 sqlite3 util-linux iproute2 gh
```

Install Claude Code as that normal user using Anthropic's official installer:

```sh
curl -fsSL https://claude.ai/install.sh -o /tmp/claude-install.sh
bash /tmp/claude-install.sh
export PATH="$HOME/.local/bin:$PATH"
claude --version
```

Run `claude` and complete sign-in yourself. Do not use `sudo claude`. If your
company manages Claude installation or access, use its approved method instead.
Official instructions: https://code.claude.com/docs/en/quickstart

## 2. Authenticate GitHub and clone

```sh
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git
gh repo clone Acts4Life/production-reporting-portal
cd production-reporting-portal
git rev-parse HEAD
claude
```

The public source can also be cloned anonymously with HTTPS. If using GitHub
CLI, complete its browser sign-in yourself; never paste tokens into a prompt. GitHub SSH cloning is also fine
if you already have an authorized work SSH identity.

Paste this into Claude **after entering the cloned repository**:

> Install this existing Production Reporting Portal on this Ubuntu server for
> a LAN pilot. Read CLAUDE.md and INSTALL-UBUNTU.md and follow them. Inspect this
> server and identify the separate data disk before making changes. Preserve
> existing data and services. Use deploy/install.sh, not the static demo server.
> Run the installation checks, verify report persistence and backup integrity,
> and give me the actual work-network URL. I will handle sign-ins and any sudo
> password prompts. Do not use home-network addresses or copy home test reports.

## 3. Mount the data disk

If `/srv/portal-data` is already a separate mounted filesystem, reuse it after
checking ownership and available space. Do not reformat it. Otherwise inspect:

```sh
lsblk -o NAME,PATH,SIZE,TYPE,FSTYPE,MOUNTPOINTS,MODEL,SERIAL
findmnt
```

Identify the new empty data disk from the hypervisor configuration and its
serial/size. The following is an **example for a confirmed new empty disk**;
replace `/dev/disk/by-id/REPLACE_WITH_CONFIRMED_DATA_DISK` with its actual stable
device path. These commands deliberately refuse a disk that has signatures,
partitions or mounted contents. Do not choose a device just because it is named
`sdb`; never select the system disk.

```sh
DATA_DEVICE=/dev/disk/by-id/REPLACE_WITH_CONFIRMED_DATA_DISK
test -b "$DATA_DEVICE" || exit 1
lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS,SERIAL "$DATA_DEVICE"
# Continue only after confirming that this is the intended new empty data disk.
sudo bash -s -- "$DATA_DEVICE" <<'SH'
set -euo pipefail
device=$(readlink -f "$1")
test "$(lsblk -dn -o TYPE "$device")" = disk
test "$(lsblk -nr -o NAME "$device" | wc -l)" -eq 1
test -z "$(lsblk -nr -o MOUNTPOINTS "$device" | tr -d '[:space:]')"
test -z "$(wipefs --no-act --noheadings "$device")"
if blkid "$device" >/dev/null 2>&1; then echo 'Disk has an existing filesystem/signature'; exit 1; fi
if mountpoint -q /srv/portal-data; then echo 'Data path is already mounted'; exit 1; fi
if grep -Eq '[[:space:]]/srv/portal-data[[:space:]]' /etc/fstab; then echo 'Data path already configured in fstab'; exit 1; fi
test ! -d /srv/portal-data || test -z "$(ls -A /srv/portal-data)"
mkfs.ext4 -L PORTALDATA "$device"
mkdir -p /srv/portal-data
cp -p /etc/fstab "/etc/fstab.pre-portal-$(date -u +%Y%m%dT%H%M%SZ)"
uuid=$(blkid -s UUID -o value "$device")
printf 'UUID=%s /srv/portal-data ext4 defaults,nodev,nosuid,noexec,nofail,x-systemd.device-timeout=10s 0 2\n' "$uuid" >> /etc/fstab
systemctl daemon-reload
mount /srv/portal-data
findmnt /srv/portal-data
SH
```

Formatting is the only destructive preparation step. It is separate from the
installer so running or updating the application cannot erase a disk. If any
guard fails, stop and inspect; do not remove guards to make it run.

## 4. Install and verify

Before first launch copy the fictional template locally if needed:

```sh
test -e data/config.json || cp data/config.example.json data/config.json
```

The ignored local config must remain untracked. A fresh installer uses a supplied
local config or the example. An existing installed config is preserved and
validated before stopping the service; source config never overwrites it.


From the repository:

```sh
sudo sh deploy/preflight.sh
sudo sh deploy/install.sh
systemctl status portal.service --no-pager
systemctl list-timers portal-backup.timer --no-pager
curl --fail http://127.0.0.1:8080/api/health
sudo -u portal python3 /opt/production-reporting-portal/server/portal.py check --data /srv/portal-data
hostname -I
```

Choose the actual work LAN address from `ip -br address`; exclude loopback,
Docker bridges and unrelated VPN addresses. Open `http://WORK-SERVER-IP:8080/`
from a workstation on that network. Create a clearly fictional test report.
Check the report count using the command above, restart `portal.service`, and
confirm the count is unchanged. Do not submit real employee or operational data
until workplace approval, access control and HTTPS are configured.

The installer checks for a separate mount and refuses a port conflict. It runs
the Python integration suite, backs up any existing DB/application/units, starts
the service and polls health. If it fails, inspect `journalctl -u portal -n 60`;
do not claim success or rebuild the app from scratch. Rollback files are under
the printed `/var/backups/portal-deploy-*` directory. No automatic firewall or
DNS changes are made. If UFW or network policy blocks clients, ask the network
owner for the narrow work-subnet-to-server TCP 8080 rule.

## 5. Backups, launcher and handoff

`portal-backup.timer` runs at 02:15 in the server's local timezone and keeps seven
consistent DB copies on the data disk. Verify one immediately:

```sh
sudo systemctl start portal-backup.service
sudo journalctl -u portal-backup.service -n 10 --no-pager
sudo ls -lh /srv/portal-data/backups/
```

Open the newest backup with `sudo sqlite3 /actual/backup.sqlite3 'PRAGMA integrity_check;'`.
Arrange a copy to your approved work backup destination before collecting real
records. The home Windows backup task is not installed or needed at work.
See HOME-PILOT.md for recovery mechanics; use work paths and addresses.

For Windows clients, download `ProductionReporting-Windows-Work-Pilot.zip` from an approved build artifact,
extract it, and edit **`portal-url.txt`** to the actual work URL. Keep it beside
`ProductionReporting.exe`; copy both onto PCs from the flash drive. No rebuild
is needed just to change the URL. Any placeholder or previous installation address must be replaced before use. The unsigned launcher may require approval under work policy.

The final handoff should list: installed commit, Ubuntu version, actual URL,
data disk/mount/free space, restart-persistence result, database integrity, daily
backup timer and off-server backup status, and whether a real workstation was
tested. Claude can exit after installation; systemd keeps the portal running.

For updates: review `git status`, pull with `git pull --ff-only` only when clean,
then run `sudo sh deploy/install.sh` again. No disk formatting is needed.
