"""Home pilot server: static portal, validated SQLite reports, backup/export CLI.

Standard library only. Bind to a private LAN; no authentication is supplied by
this home pilot. Never expose directly to the internet or use real work data.
"""
import argparse
import csv
from contextlib import contextmanager, closing
import datetime as dt
import json
import os
from pathlib import Path
import re
import shutil
import sqlite3
import uuid
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from configuration import validate_config, problem_types_for_machine
from reporting import dashboard
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parents[1]
APP_VERSION = '0.7.0-demo'
ASSETS = {'/': ('index.html', 'text/html; charset=utf-8'),
          '/index.html': ('index.html', 'text/html; charset=utf-8'),
          '/css/styles.css': ('css/styles.css', 'text/css'),
          '/js/app.js': ('js/app.js', 'text/javascript'),
          '/js/i18n.js': ('js/i18n.js', 'text/javascript'),
          '/leadership': ('leadership.html', 'text/html; charset=utf-8'),
          '/today': ('handoff.html', 'text/html; charset=utf-8'),
          '/this-week': ('handoff.html', 'text/html; charset=utf-8'),
          '/js/handoff.js': ('js/handoff.js', 'text/javascript'),
          '/js/dashboard.js': ('js/dashboard.js', 'text/javascript'),
          '/css/dashboard.css': ('css/dashboard.css', 'text/css'),
          '/js/submission.js': ('js/submission.js', 'text/javascript'),
          '/js/static-app.js': ('js/static-app.js', 'text/javascript'),
          '/js/pilot-app.js': ('js/pilot-app.js', 'text/javascript'),
          '/js/submission-pilot.js': ('js/submission-pilot.js', 'text/javascript')}

def now():
    return dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00', 'Z')

class Store:
    def __init__(self, data, config_path=None):
        config_path = Path(config_path) if config_path is not None else ROOT / 'data/config.json'
        if not config_path.is_file():
            raise ValueError('Missing config: copy data/config.example.json to data/config.json, or supply --config.')
        self.config = validate_config(json.loads(config_path.read_text(encoding='utf-8')))
        self.data = Path(data)
        self.data.mkdir(parents=True, exist_ok=True)
        self.path = self.data / 'reports.sqlite3'
        with self.connect() as db:
            db.execute('PRAGMA journal_mode=WAL')
            db.execute('CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, created TEXT NOT NULL, payload TEXT NOT NULL)')
            db.execute('CREATE TABLE IF NOT EXISTS ticket_numbers (number INTEGER PRIMARY KEY AUTOINCREMENT, report_id TEXT NOT NULL UNIQUE)')
            db.execute('INSERT INTO ticket_numbers (report_id) SELECT id FROM reports WHERE NOT EXISTS (SELECT 1 FROM ticket_numbers WHERE report_id=reports.id) ORDER BY created,id')

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=15)
        try:
            db.execute('PRAGMA synchronous=FULL')
            with db:
                yield db
        finally:
            db.close()

    def normalize(self, raw):
        if not isinstance(raw, dict) or raw.get('schemaVersion') not in ('1.0', '2.0') or (self.config['schemaVersion'] == '2.0' and raw.get('schemaVersion') != '2.0') or raw.get('mode') != 'server-pilot':
            raise ValueError('Unsupported report format.')
        report_id = str(uuid.UUID(str(raw['reportId'])))
        if any(not isinstance(raw.get(key), dict) for key in ['employee', 'line', 'machine', 'part', 'problem', 'downtime']):
            raise ValueError('Missing report selections.')
        def choose(items, value):
            item = next((i for i in items if i['id'] == value['id']), None)
            if item is None:
                raise ValueError('Choose valid employee and equipment selections.')
            return item
        employee = choose(self.config['employees'], raw['employee'])
        line = choose(self.config['lines'], raw['line'])
        machine = choose(line['machines'], raw['machine'])
        problem = choose(self.config['problems'], raw['problem'])
        component = None
        if raw['schemaVersion'] == '2.0':
            branch = choose(problem_types_for_machine(machine, self.config), raw['problem'])
            component = choose(branch['components'], raw['component'])
            part = choose(component['parts'], raw['part'])
        else:
            part = choose(machine['parts'], raw['part'])
        start, end = raw['downtime']['start'], raw['downtime']['end']
        if any(not isinstance(t, str) or not re.fullmatch(r'(?:[01][0-9]|2[0-3]):(?:00|15|30|45)', t) for t in (start, end)):
            raise ValueError('Choose times in 15-minute increments.')
        minute = lambda t: int(t[:2]) * 60 + int(t[3:])
        start_date = raw['downtime'].get('startDate', '')
        end_date = raw['downtime'].get('endDate', '')
        def calendar_date(value):
            if not isinstance(value, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value):
                raise ValueError('Use dates in YYYY-MM-DD format.')
            return dt.date.fromisoformat(value)
        if start_date != '':
            calendar_date(start_date)
        if end_date != '':
            calendar_date(end_date)
        multi_day = False
        if start_date == '' and end_date == '':
            duration = (minute(end) - minute(start)) % 1440
            crosses_midnight = end < start
        else:
            first, last = calendar_date(start_date or end_date), calendar_date(end_date or start_date)
            duration = (last - first).days * 1440 + minute(end) - minute(start)
            if duration < 0:
                raise ValueError('End date and time must not be before start date and time.')
            multi_day = last != first
            crosses_midnight = last > first
        description = raw['description']
        if not isinstance(description, str) or not 1 <= len(description.strip()) <= 2000:
            raise ValueError('Enter a description of 1 to 2,000 characters.')
        report = {'schemaVersion': raw['schemaVersion'], 'reportId': report_id, 'mode': 'server-pilot',
                  'description': description.strip(),
                  'downtime': {'start': start, 'end': end, 'durationMinutes': duration,
                               'startDate': start_date, 'endDate': end_date,
                               'durationHours': duration / 60, 'durationDays': duration / 1440,
                               'crossesMidnight': crosses_midnight, 'multiDay': multi_day}}
        selections = [('employee', employee), ('line', line), ('machine', machine), ('problem', problem)]
        if component is not None:
            selections.append(('component', component))
        for key, value in selections + [('part', part)]:
            report[key] = {'id': value['id'], 'name': value['name']}
        return report

    def save(self, raw):
        # Retries use the original saved selection IDs, even after catalog changes.
        def signature(value):
            if not isinstance(value, dict) or value.get('schemaVersion') not in ('1.0', '2.0') or value.get('mode') != 'server-pilot':
                raise ValueError('Unsupported report format.')
            fields = ['employee', 'line', 'machine', 'problem']
            if value['schemaVersion'] == '2.0':
                fields.append('component')
            fields.append('part')
            selected = tuple(value[key]['id'] for key in fields)
            downtime = value['downtime']
            description = value['description']
            if not isinstance(description, str) or not 1 <= len(description.strip()) <= 2000:
                raise ValueError('Enter a description of 1 to 2,000 characters.')
            return (value['schemaVersion'], selected, downtime['start'], downtime['end'],
                    downtime.get('startDate', ''), downtime.get('endDate', ''), description.strip())

        requested = signature(raw)
        report_id = str(uuid.UUID(str(raw['reportId'])))
        with self.connect() as db:
            # Take the write lock before checking the ID, making concurrent retries safe.
            db.execute('BEGIN IMMEDIATE')
            existing = db.execute('SELECT payload FROM reports WHERE id=?', (report_id,)).fetchone()
            if existing:
                saved = json.loads(existing[0])
                if signature(saved) != requested:
                    raise FileExistsError('This report ID has already been saved with different contents.')
                return saved
            report = self.normalize(raw)
            report['createdAt'] = now()
            report['incidentDate'] = report['downtime'].get('startDate') or report['downtime'].get('endDate') or dt.date.today().isoformat()
            number = db.execute('INSERT INTO ticket_numbers (report_id) VALUES (?)', (report['reportId'],)).lastrowid
            report['ticketNumber'] = f'PR-{number:06d}'
            db.execute('INSERT INTO reports VALUES (?, ?, ?)',
                       (report['reportId'], report['createdAt'], json.dumps(report, ensure_ascii=False)))
        return report

    def dashboard(self, query):
        with self.connect() as db:
            rows = db.execute('SELECT t.number,r.payload FROM reports r JOIN ticket_numbers t ON t.report_id=r.id').fetchall()
        return dashboard(rows, self.config, query)

    def backup(self, destination):
        target = Path(destination)
        if target.resolve() == self.path.resolve() or target.exists():
            raise ValueError('Choose a new backup filename.')
        target.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as source, closing(sqlite3.connect(target)) as backup:
            source.backup(backup)
            if backup.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise RuntimeError('Backup integrity check failed')
        return target

def make_server(store, host='127.0.0.1', port=8080):
    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(10)

        def send(self, status, value, mime='application/json'):
            body = json.dumps(value).encode() if mime == 'application/json' else value
            self.send_response(status)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('X-Frame-Options', 'DENY')
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            path = urlsplit(self.path).path
            if path == '/supervisor':
                self.send_response(302)
                self.send_header('Location', '/leadership')
                self.send_header('Content-Length', '0')
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
            elif path == '/api/health':
                usage = shutil.disk_usage(store.data)
                self.send(200, {'status': 'ok' if usage.used / usage.total < .8 else 'storage-warning',
                                'mode': 'server-pilot', 'version': APP_VERSION, 'dataFreeBytes': usage.free})
            elif path == '/api/dashboard':
                try:
                    self.send(200, store.dashboard(parse_qs(urlsplit(self.path).query, keep_blank_values=True)))
                except (ValueError, OverflowError):
                    self.send(400, {'error': 'Choose valid dates, configured filters and a period no longer than 367 days.'})
            elif path == '/data/config.json':
                self.send(200, {**store.config, 'submissionMode': 'server-pilot'})
            elif path in ASSETS:
                filename, mime = ASSETS[path]
                body = (ROOT / filename).read_bytes()
                if filename == 'index.html':
                    # The pilot server explicitly selects the POST bootstrap. Static files do not.
                    body = body.replace(b'js/static-app.js', b'js/pilot-app.js')
                self.send(200, body, mime)
            else:
                self.send(404, {'error': 'Not found'})

        def do_POST(self):
            if self.path != '/api/reports':
                return self.send(404, {'error': 'Not found'})
            # JSON-only and no CORS; reject cross-site browser submissions.
            if self.headers.get('Origin') not in (None, 'http://' + self.headers.get('Host', '')):
                return self.send(403, {'error': 'Use the portal on this server to submit reports.'})
            if self.headers.get_content_type() != 'application/json':
                return self.send(415, {'error': 'JSON required'})
            try:
                size = int(self.headers.get('Content-Length', '0'))
                if not 0 < size <= 16384 or self.headers.get('Transfer-Encoding'):
                    return self.send(413, {'error': 'Invalid request size'})
                raw = json.loads(self.rfile.read(size))
                report = store.save(raw)
                self.send(200, {'status': 'saved', 'transport': 'server', 'report': report})
            except FileExistsError as error:
                self.send(409, {'error': str(error)})
            except (ValueError, KeyError, TypeError, StopIteration, UnicodeError):
                self.send(400, {'error': 'Complete every required field using valid pilot selections.'})
            except (sqlite3.Error, OSError):
                self.send(503, {'error': 'The server could not save your report. Your form is still here; please retry.'})

        def log_message(self, format, *args):
            # Request paths/statuses only; never log report bodies.
            super().log_message(format, *args)

    return ThreadingHTTPServer((host, port), Handler)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['serve', 'backup', 'export', 'check'])
    parser.add_argument('--data', default=os.environ.get('PORTAL_DATA_DIR', './var'))
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8080)
    parser.add_argument('--output')
    parser.add_argument('--config', help='Configuration path; defaults to data/config.json beside the application')
    args = parser.parse_args()
    store = Store(args.data, args.config)
    if args.action == 'serve':
        make_server(store, args.host, args.port).serve_forever()
    elif args.action == 'backup':
        backup_dir = store.data / 'backups'
        print(store.backup(args.output or str(backup_dir / ('reports-' + dt.datetime.now(dt.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ') + '.sqlite3'))))
        if not args.output:
            backups = sorted(p for p in backup_dir.glob('reports-*.sqlite3')
                             if re.fullmatch(r'reports-\d{8}T\d{12}Z\.sqlite3', p.name))
            for previous in backups[:-7]:
                previous.unlink()
    elif args.action == 'check':
        with store.connect() as db:
            print(json.dumps({'integrity': db.execute('PRAGMA integrity_check').fetchone()[0],
                              'reports': db.execute('SELECT count(*) FROM reports').fetchone()[0]}))
    elif args.action == 'export':
        if not args.output:
            parser.error('--output is required')
        with store.connect() as db, open(args.output, 'x', newline='', encoding='utf-8-sig') as output:
            writer = csv.writer(output)
            writer.writerow(['Report ID', 'Saved UTC', 'Employee', 'Line', 'Machine', 'Problem Type', 'Component', 'Part', 'Start', 'End', 'Start date', 'End date', 'Minutes', 'Hours', 'Days', 'Description'])
            for (payload,) in db.execute('SELECT payload FROM reports ORDER BY created'):
                r = json.loads(payload)
                row = [r['reportId'], r['createdAt'], *[r[k]['name'] for k in ['employee', 'line', 'machine', 'problem']], r.get('component', {}).get('name', ''), r['part']['name'],
                       r['downtime']['start'], r['downtime']['end'], r['downtime'].get('startDate', ''), r['downtime'].get('endDate', ''),
                       r['downtime']['durationMinutes'], r['downtime']['durationHours'], r['downtime'].get('durationDays', r['downtime']['durationMinutes'] / 1440), r['description']]
                writer.writerow(["'" + v if isinstance(v, str) and v.lstrip().startswith(('=', '+', '-', '@')) else v for v in row])

if __name__ == '__main__':
    main()
