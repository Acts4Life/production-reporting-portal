import copy
import datetime as dt
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import urllib.request
import urllib.error
import threading
import uuid

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('demo_portal', ROOT/'server/portal.py')
portal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(portal)


class DashboardTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.store = portal.Store(self.temp.name, ROOT/'tests/fixtures/config.legacy.json')

    def tearDown(self):
        self.temp.cleanup()

    def save(self, start='23:00', end='01:00', first='2026-12-01', last='2026-12-02', **overrides):
        report = {'schemaVersion':'1.0', 'mode':'server-pilot', 'reportId':str(uuid.uuid4()),
                  'employee':{'id':'demo-employee-01'}, 'line':{'id':'line-01'}, 'machine':{'id':'demo-l01-m1'},
                  'part':{'id':'DEMO-L01-M1-P1'}, 'problem':{'id':'mechanical'},
                  'downtime':{'start':start,'end':end,'startDate':first,'endDate':last},
                  'description':'Fictional dashboard verification <img src=x onerror=alert(1)>'}
        report.update(overrides)
        return report, self.store.save(report)

    def query(self, **overrides):
        query = {'from':['2026-12-01'],'to':['2026-12-02']}
        query.update({key:[str(value)] for key,value in overrides.items()})
        return self.store.dashboard(query)

    def test_default_period_includes_two_previous_months_and_handles_new_year(self):
        for today,expected in [(dt.date(2026,12,5),'2026-10-01'),(dt.date(2027,1,2),'2026-11-01')]:
            result=portal.dashboard([],self.store.config,{},today=today)
            self.assertEqual(result['period'],{'from':expected,'to':today.isoformat()})

    def test_ticket_numbers_persist_and_retry_without_new_sequence(self):
        raw, saved = self.save()
        self.assertEqual(saved['ticketNumber'],'PR-000001')
        self.assertEqual(saved['incidentDate'],'2026-12-01')
        self.assertEqual(self.store.save(raw),saved)
        reopened = portal.Store(self.temp.name, ROOT/'tests/fixtures/config.legacy.json')
        self.assertEqual(reopened.save(raw),saved)
        _, second = self.save()
        self.assertEqual(second['ticketNumber'],'PR-000002')

    def test_handoff_uses_plant_calendar_days_across_year_and_includes_overnight(self):
        self.save(first='2026-12-31', last='2027-01-01')
        self.save(start='08:00', end='08:00', first='2027-01-01', last='2027-01-01',
                  employee={'id': self.store.config['employees'][1]['id']})
        self.save(first='2027-01-02', last='2027-01-03')
        with self.store.connect() as db:
            rows = db.execute('SELECT t.number,r.payload FROM reports r JOIN ticket_numbers t ON t.report_id=r.id').fetchall()
        def summary(preset, day, offset=0):
            return portal.dashboard(rows, self.store.config, {'period':[preset], 'limit':['1'], 'offset':[str(offset)]}, today=day)
        friday = dt.date(2027, 1, 1)
        today = summary('today', friday, 1)
        self.assertEqual(today['period'], {'from':'2027-01-01', 'to':'2027-01-01'})
        self.assertEqual((today['total'], len(today['reports']), today['summary']['machineMinutes']), (2, 1, 60))
        self.assertEqual([person['tickets'] for person in today['reporters']], [1, 1])
        week = summary('week', friday)
        self.assertEqual(week['period'], {'from':'2026-12-28', 'to':'2027-01-01'})
        self.assertEqual((week['total'], week['summary']['machineMinutes']), (2, 120))
        sunday = summary('week', dt.date(2027, 1, 3))
        self.assertEqual(sorted(person['tickets'] for person in sunday['reporters']), [1, 2])
        monday = summary('week', dt.date(2027, 1, 4))
        self.assertEqual(monday['period'], {'from':'2027-01-04', 'to':'2027-01-04'})
        self.assertEqual((monday['total'], monday['reporters']), (0, []))
        with self.assertRaises(ValueError):
            self.query(period='today')

    def test_daily_split_clipping_overlap_and_filters_reconcile(self):
        self.save()
        self.save(start='23:30',end='00:30')
        result = self.query()
        self.assertEqual(result['summary']['reports'],2)
        self.assertEqual(result['summary']['machineMinutes'],120)
        self.assertEqual(result['summary']['reportedMinutes'],180)
        self.assertEqual(result['summary']['overlapReports'],2)
        self.assertEqual([item['minutes'] for item in result['daily']],[60,60])
        self.assertEqual(result['byLine'][0]['minutes'],120)
        self.assertEqual(result['byProblem'][0]['minutes'],180)
        clipped = self.query(**{'from':'2026-12-02'})
        self.assertEqual(clipped['summary']['machineMinutes'],60)
        self.assertEqual(clipped['summary']['reportedMinutes'],90)
        self.assertEqual(clipped['reports'][0]['downtime']['durationMinutes'],60)
        self.assertEqual(self.query(line='line-02')['summary']['reports'],0)
        self.assertEqual(self.query(problem='electrical')['summary']['reports'],0)

    def test_zero_duration_and_scoped_duplicate_machine_ids(self):
        self.save(start='08:00',end='08:00',first='2026-12-01',last='2026-12-01')
        result = self.query()
        self.assertEqual(result['summary']['reports'],1)
        self.assertEqual(result['summary']['machineMinutes'],0)
        self.assertEqual(result['summary']['overlapReports'],0)
        self.assertEqual(result['summary']['averageMinutes'],0)
        self.store.config['lines'][1]['name'] = self.store.config['lines'][0]['name']
        other = self.store.config['lines'][1]['machines'][0]
        other['id'] = 'demo-l01-m1'
        other['name'] = self.store.config['lines'][0]['machines'][0]['name']
        self.save()
        self.save(line={'id':'line-02'}, machine={'id':other['id']}, part={'id':other['parts'][0]['id']})
        separate = self.query()
        self.assertEqual(separate['summary']['machineMinutes'],240)
        self.assertEqual(separate['summary']['machines'],2)
        self.assertEqual(len(separate['byLine']),2)
        self.assertEqual(len(separate['byMachine']),2)

    def test_legacy_rows_receive_numbers_without_payload_rewrite(self):
        _, saved = self.save()
        saved.pop('ticketNumber'); saved.pop('incidentDate')
        saved['createdAt']='2026-12-01T17:00:00Z'
        saved['downtime']['startDate']=''; saved['downtime']['endDate']=''
        original = json.dumps(saved)
        with self.store.connect() as db:
            db.execute('UPDATE reports SET payload=? WHERE id=?',(original,saved['reportId']))
            db.execute('DELETE FROM ticket_numbers')
        reopened = portal.Store(self.temp.name, ROOT/'tests/fixtures/config.legacy.json')
        result = reopened.dashboard({'from':['2026-12-01'],'to':['2026-12-02']})
        self.assertEqual(result['total'],1)
        self.assertTrue(result['reports'][0]['ticketNumber'].startswith('PR-'))
        self.assertEqual(result['reports'][0]['dateBasis'],'submission')
        with reopened.connect() as db:
            self.assertEqual(db.execute('SELECT payload FROM reports').fetchone()[0],original)

    def test_pagination_uses_all_filtered_rows_for_totals_and_invalid_filters_fail(self):
        for _ in range(4): self.save()
        result = self.query(limit=2,offset=2)
        self.assertEqual(len(result['reports']),2)
        self.assertEqual(result['total'],4)
        self.assertEqual(result['summary']['machineMinutes'],120)
        for query in [{'from':'bad'},{'to':'2026-11-30'},{'from':'2024-01-01'}, {'line':'bad'}, {'machine':'demo-l01-m1'}, {'line':'line-02','machine':'demo-l01-m1'}, {'limit':'101'}, {'offset':'-1'}]:
            with self.assertRaises(ValueError): self.query(**query)

    def test_http_dashboard_assets_queries_and_no_mutation_endpoint(self):
        self.save()
        server = portal.make_server(self.store,'127.0.0.1',0)
        thread = threading.Thread(target=server.serve_forever,daemon=True); thread.start()
        base = f'http://127.0.0.1:{server.server_port}'
        try:
            for path in ['/leadership','/today','/this-week','/js/handoff.js','/js/dashboard.js','/css/dashboard.css']:
                with urllib.request.urlopen(base+path) as response: self.assertEqual(response.status,200)
            with urllib.request.urlopen(base+'/supervisor') as response:
                self.assertEqual(response.url,base+'/leadership')
                self.assertNotIn(b'/supervisor',response.read())
            self.assertFalse((ROOT/'supervisor.html').exists())
            with urllib.request.urlopen(base+'/api/dashboard?from=2026-12-01&to=2026-12-02') as response:
                data=json.load(response)
            self.assertEqual(data['summary']['machineMinutes'],120)
            self.assertIn('<img',data['reports'][0]['description'])
            request = urllib.request.Request(base+'/api/dashboard',data=b'{}',headers={'Content-Type':'application/json'})
            with self.assertRaises(urllib.error.HTTPError) as caught: urllib.request.urlopen(request)
            self.assertEqual(caught.exception.code,404)
            for path,code in [('/api/dashboard?from=bad',400),('/server/reporting.py',404),('/var/reports.sqlite3',404)]:
                with self.assertRaises(urllib.error.HTTPError) as caught: urllib.request.urlopen(base+path)
                self.assertEqual(caught.exception.code,code)
        finally:
            server.shutdown();server.server_close();thread.join()


if __name__ == '__main__': unittest.main()
