import concurrent.futures
from contextlib import closing
import importlib.util
import json
from pathlib import Path
import sqlite3
import copy
import subprocess
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
import uuid

spec = importlib.util.spec_from_file_location('portal', Path(__file__).resolve().parents[1] / 'server/portal.py')
portal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(portal)

def report():
    return {'schemaVersion': '1.0', 'mode': 'server-pilot', 'reportId': str(uuid.uuid4()),
        'employee': {'id': 'demo-employee-01'}, 'line': {'id': 'line-01'},
        'machine': {'id': 'demo-l01-m1'}, 'part': {'id': 'DEMO-L01-M1-P1'},
        'problem': {'id': 'mechanical'}, 'downtime': {'start': '23:45', 'end': '00:15', 'durationMinutes': 999},
        'description': ' Fictional pilot test. '}

class ServerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = portal.Store(self.temp.name, portal.ROOT / 'tests/fixtures/config.legacy.json')

    def tearDown(self):
        self.temp.cleanup()

    def test_persist_reopen_and_restore(self):
        saved = self.store.save(report())
        self.assertEqual(saved['downtime']['durationMinutes'], 30)
        self.assertTrue(saved['downtime']['crossesMidnight'])
        self.assertEqual(saved['description'], 'Fictional pilot test.')
        reopened = portal.Store(self.temp.name, portal.ROOT / 'tests/fixtures/config.legacy.json')
        backup = reopened.backup(Path(self.temp.name) / 'backup.sqlite3')
        with closing(sqlite3.connect(backup)) as db:
            self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0], 'ok')
            self.assertEqual(json.loads(db.execute('SELECT payload FROM reports').fetchone()[0]), saved)

    def test_concurrent_retries_and_conflict(self):
        raw = report()
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            saved = list(pool.map(self.store.save, [raw] * 8))
        self.assertTrue(all(r == saved[0] for r in saved))
        raw['description'] = 'Different contents'
        with self.assertRaises(FileExistsError):
            self.store.save(raw)
        with self.store.connect() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM reports').fetchone()[0], 1)

    def test_invalid_reports_do_not_save(self):
        for field in report():
            raw = report()
            del raw[field]
            with self.assertRaises((ValueError, KeyError, TypeError)):
                self.store.save(raw)
        raw = report()
        raw['line']['id'] = 'line-02'
        with self.assertRaises(ValueError):
            self.store.save(raw)
        raw = report()
        raw['downtime']['start'] = '08:07'
        with self.assertRaises(ValueError):
            self.store.save(raw)

    def test_dated_duration_and_persistence(self):
        for start, end, first, last, minutes in [
            ('23:45', '00:15', '2026-12-04', '2026-12-05', 30),
            ('00:00', '00:00', '2024-02-28', '2024-03-01', 2880),
            ('00:00', '00:00', '1900-02-28', '1900-03-01', 1440),
            ('23:45', '00:00', '2026-12-31', '2027-01-01', 15),
            ('00:00', '00:00', '0099-12-31', '0100-01-01', 1440),
            ('00:00', '00:00', '2026-03-08', '2026-03-09', 1440),
            ('00:00', '00:00', '2026-11-01', '2026-11-02', 1440),
            ('08:00', '09:15', '2026-12-04', '', 75),
            ('08:00', '09:15', '', '2026-12-04', 75),
            ('08:00', '08:00', '2026-12-04', '2026-12-04', 0),
        ]:
            raw = report()
            raw['downtime'].update(start=start, end=end, startDate=first, endDate=last)
            saved = self.store.save(raw)
            downtime = saved['downtime']
            self.assertEqual(downtime['durationMinutes'], minutes)
            self.assertEqual(downtime['durationHours'], minutes / 60)
            self.assertEqual(downtime['durationDays'], minutes / 1440)
            different = bool(first and last and first != last)
            self.assertEqual(downtime['multiDay'], different)
            self.assertEqual(downtime['crossesMidnight'], different)
            self.assertEqual((downtime['startDate'], downtime['endDate']), (first, last))
            self.assertEqual(self.store.save(raw), saved)
        with self.store.connect() as db:
            payload = json.loads(db.execute('SELECT payload FROM reports WHERE id=?', (saved['reportId'],)).fetchone()[0])
            self.assertEqual(payload, saved)

    def test_invalid_dates_and_negative_ranges(self):
        for bad in [None, 0, False, [], {}, ' ', '2026-2-04', '2026-12-04T00:00:00Z',
                    '2026-12-04\n', '2026-13-01', '2026-04-31', '2025-02-29', '1900-02-29', '0000-01-01', '10000-01-01']:
            for key in ['startDate', 'endDate']:
                raw = report()
                raw['downtime'].update(start='08:00', end='09:00')
                raw['downtime'][key] = bad
                with self.assertRaises((ValueError, TypeError)):
                    self.store.save(raw)
        for first, last in [('2026-12-04', '2026-12-04'), ('2026-12-04', ''), ('', '2026-12-04'), ('2026-12-05', '2026-12-04')]:
            raw = report()
            raw['downtime'].update(startDate=first, endDate=last)
            with self.assertRaises(ValueError):
                self.store.save(raw)

    def test_legacy_saved_record_retry_without_rewriting(self):
        raw = report()
        saved = self.store.normalize(raw)
        for key in ['startDate', 'endDate', 'durationDays', 'multiDay']:
            del saved['downtime'][key]
        saved['createdAt'] = '2026-01-01T00:00:00Z'
        with self.store.connect() as db:
            db.execute('INSERT INTO reports VALUES (?, ?, ?)', (saved['reportId'], saved['createdAt'], json.dumps(saved)))
        self.assertEqual(self.store.save(raw), saved)
        raw['downtime'].update(startDate='2026-12-04', endDate='2026-12-05')
        with self.assertRaises(FileExistsError):
            self.store.save(raw)

    def test_config_validation_and_fresh_config_lookup(self):
        template = self.store.config
        for bad in [None, [], {}, {**template, 'schemaVersion': 1}]:
            with self.assertRaises(ValueError):
                portal.validate_config(bad)
        locations = [lambda c: (c, 'employees'), lambda c: (c, 'lines'), lambda c: (c, 'problems'),
                     lambda c: (c['lines'][0], 'machines'), lambda c: (c['lines'][0]['machines'][0], 'parts')]
        for locate in locations:
            for bad in [None, {}, [], [None], [{}]]:
                c = copy.deepcopy(template)
                parent, key = locate(c)
                parent[key] = bad
                with self.assertRaises(ValueError):
                    portal.validate_config(c)
            for field in ['id', 'name']:
                for bad in ['', '  ', None, 1]:
                    c = copy.deepcopy(template)
                    parent, key = locate(c)
                    parent[key][0][field] = bad
                    with self.assertRaises(ValueError):
                        portal.validate_config(c)
            c = copy.deepcopy(template)
            parent, key = locate(c)
            parent[key].append(copy.deepcopy(parent[key][0]))
            with self.assertRaises(ValueError):
                portal.validate_config(c)
        for size in [1, 2, 7, 19]:
            c = {'schemaVersion': '1.0', 'employees': [{'id': 'e', 'name': 'Demo'}], 'problems': [{'id': 'p', 'name': 'Demo'}],
                 'lines': [{'id': str(i), 'name': 'Demo', 'machines': [{'id': 'm', 'name': 'Demo', 'parts': [{'id': 'p', 'name': 'Demo'}]}]} for i in range(size)]}
            self.assertIs(portal.validate_config(c), c)
        missing = Path(self.temp.name) / 'missing.json'
        with self.assertRaisesRegex(ValueError, 'Missing config'):
            portal.Store(Path(self.temp.name) / 'new-data', missing)
        invalid = Path(self.temp.name) / 'invalid.json'
        invalid.write_text('{}')
        with self.assertRaises(ValueError):
            portal.Store(Path(self.temp.name) / 'new-data', invalid)
        self.assertFalse((Path(self.temp.name) / 'new-data').exists())

    @unittest.skipUnless(__import__('shutil').which('sh'), 'POSIX shell unavailable')
    def test_installer_seeds_fresh_and_preserves_existing_config(self):
        target = Path(self.temp.name) / 'installed'
        configure = str(portal.ROOT / 'deploy/configure.sh')
        template_source = Path(self.temp.name) / 'template-source'
        (template_source / 'data').mkdir(parents=True)
        __import__('shutil').copy2(portal.ROOT / 'tests/fixtures/config.legacy.json', template_source / 'data/config.example.json')
        __import__('shutil').copytree(portal.ROOT / 'server', template_source / 'server')
        subprocess.run(['sh', configure, str(template_source), str(target)], check=True, capture_output=True)
        destination = target / 'data/config.json'
        original = destination.read_bytes()
        self.assertEqual(json.loads(original), self.store.config)
        production = copy.deepcopy(self.store.config)
        production['employees'][0]['name'] = 'Different fictional name'
        destination.write_text(json.dumps(production))
        before = destination.read_bytes()
        subprocess.run(['sh', configure, str(template_source), str(target)], check=True, capture_output=True)
        self.assertEqual(destination.read_bytes(), before)
        # A caller's existing custom config seeds a fresh installation.
        source = Path(self.temp.name) / 'source'
        (source / 'data').mkdir(parents=True)
        (source / 'data/config.json').write_text(json.dumps(production))
        __import__('shutil').copytree(portal.ROOT / 'server', source / 'server')
        other = Path(self.temp.name) / 'other'
        subprocess.run(['sh', configure, str(source), str(other)], check=True, capture_output=True)
        self.assertEqual(json.loads((other / 'data/config.json').read_text()), production)

    def test_cli_exports_legacy_and_dated_rows(self):
        raw = report()
        raw['downtime'].update(startDate='2026-12-04', endDate='2026-12-05')
        raw['description'] = '=fictional spreadsheet text'
        self.store.save(raw)
        legacy = self.store.normalize(report())
        for key in ['startDate', 'endDate', 'durationDays', 'multiDay']:
            del legacy['downtime'][key]
        legacy['createdAt'] = '2026-01-01T00:00:00Z'
        with self.store.connect() as db:
            db.execute('INSERT INTO reports VALUES (?, ?, ?)', (legacy['reportId'], legacy['createdAt'], json.dumps(legacy)))
        output = Path(self.temp.name) / 'export.csv'
        subprocess.run([__import__('sys').executable, str(portal.ROOT / 'server/portal.py'), 'export',
                        '--config', str(portal.ROOT / 'tests/fixtures/config.legacy.json'), '--data', self.temp.name,
                        '--output', str(output)], check=True, capture_output=True)
        with output.open(encoding='utf-8-sig', newline='') as source:
            rows = list(__import__('csv').DictReader(source))
        self.assertEqual(rows[0]['Start date'], '')
        self.assertEqual(rows[0]['End date'], '')
        self.assertEqual(rows[1]['Start date'], '2026-12-04')
        self.assertEqual(rows[1]['End date'], '2026-12-05')
        self.assertEqual(rows[1]['Description'], "'=fictional spreadsheet text")
        self.assertEqual(float(rows[1]['Days']), 30 / 1440)

    def test_http_boundary(self):
        server = portal.make_server(self.store, port=0)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = 'http://127.0.0.1:' + str(server.server_port)
        try:
            with urllib.request.urlopen(base + '/data/config.json') as response:
                self.assertEqual(json.load(response)['submissionMode'], 'server-pilot')
            for path in ['/.git/config', '/server/portal.py', '/var/reports.sqlite3', '/api/reports']:
                with self.assertRaises(urllib.error.HTTPError) as error:
                    urllib.request.urlopen(base + path)
                self.assertEqual(error.exception.code, 404)
            with urllib.request.urlopen(base + '/') as response:
                self.assertIn(b'js/pilot-app.js', response.read())
            for path in ['/js/pilot-app.js', '/js/submission-pilot.js', '/js/static-app.js']:
                with urllib.request.urlopen(base + path) as response:
                    self.assertEqual(response.status, 200)
            raw = report()
            request = urllib.request.Request(base + '/api/reports', data=json.dumps(raw).encode(),
                headers={'Content-Type': 'application/json', 'Origin': base})
            with urllib.request.urlopen(request) as response:
                self.assertEqual(json.load(response)['status'], 'saved')
            invalid = report()
            invalid['downtime'].update(startDate='2026-12-04', endDate='2026-12-04')
            invalid_request = urllib.request.Request(base + '/api/reports', data=json.dumps(invalid).encode(),
                headers={'Content-Type': 'application/json', 'Origin': base})
            with self.assertRaises(urllib.error.HTTPError) as error:
                urllib.request.urlopen(invalid_request)
            self.assertEqual(error.exception.code, 400)
            request.add_header('Origin', 'http://unrelated.example')
            with self.assertRaises(urllib.error.HTTPError) as error:
                urllib.request.urlopen(request)
            self.assertEqual(error.exception.code, 403)
        finally:
            server.shutdown()
            server.server_close()
            thread.join()

if __name__ == '__main__':
    unittest.main()
