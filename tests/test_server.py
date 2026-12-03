import concurrent.futures
from contextlib import closing
import importlib.util
import json
from pathlib import Path
import sqlite3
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
        self.store = portal.Store(self.temp.name)

    def tearDown(self):
        self.temp.cleanup()

    def test_persist_reopen_and_restore(self):
        saved = self.store.save(report())
        self.assertEqual(saved['downtime']['durationMinutes'], 30)
        self.assertTrue(saved['downtime']['crossesMidnight'])
        self.assertEqual(saved['description'], 'Fictional pilot test.')
        reopened = portal.Store(self.temp.name)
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
            raw = report()
            request = urllib.request.Request(base + '/api/reports', data=json.dumps(raw).encode(),
                headers={'Content-Type': 'application/json', 'Origin': base})
            with urllib.request.urlopen(request) as response:
                self.assertEqual(json.load(response)['status'], 'saved')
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
