import json
import datetime as dt
from pathlib import Path
import tempfile
import unittest
from test_dashboard import portal, ROOT
from demo_history import build_history, seed_history, seed_reports


class DemoHistoryTests(unittest.TestCase):
    def test_handoff_sample_replays_the_two_views_without_duplicate_tickets(self):
        sample = json.loads((ROOT/'data/handoff.example.json').read_text(encoding='utf-8'))
        with tempfile.TemporaryDirectory() as temp:
            store = portal.Store(temp, ROOT/'data/config.example.json')
            self.assertEqual(seed_reports(store, sample), {'added':18, 'alreadyPresent':0})
            self.assertEqual(seed_reports(store, sample), {'added':0, 'alreadyPresent':18})
            with store.connect() as db:
                rows = db.execute('SELECT t.number,r.payload FROM reports r JOIN ticket_numbers t ON t.report_id=r.id').fetchall()
            for period, count, reporters, minutes in [('today', 7, 4, 180), ('week', 18, 6, 540)]:
                view = portal.dashboard(rows, store.config, {'period':[period]}, today=dt.date(2026,12,19))
                self.assertEqual(view['total'], count)
                self.assertEqual(len(view['reporters']), reporters)
                self.assertEqual(sum(person['tickets'] for person in view['reporters']), count)
                self.assertEqual(view['summary']['machineMinutes'], minutes)

    def test_history_uses_config_relationships_dates_and_deterministic_ids(self):
        config=json.loads((ROOT/'tests/fixtures/config.legacy.json').read_text())
        config['employees']=config['employees'][:1]
        config['lines']=config['lines'][:1]
        config['lines'][0]['machines']=config['lines'][0]['machines'][:1]
        config['lines'][0]['machines'][0]['parts']=config['lines'][0]['machines'][0]['parts'][:1]
        config['problems']=config['problems'][:1]
        rows=build_history(config,2026)
        self.assertEqual(rows,build_history(config,2026))
        self.assertEqual(len({row['reportId'] for row in rows}),750)
        self.assertEqual(sum(row['downtime']['startDate'].startswith('2026-10') for row in rows),425)
        self.assertEqual(sum(row['downtime']['startDate'].startswith('2026-11') for row in rows),325)
        self.assertTrue(all(row['downtime']['startDate'][:7]==row['downtime']['endDate'][:7] for row in rows))
        with tempfile.TemporaryDirectory() as temp:
            config_path=Path(temp)/'config.json'
            config_path.write_text(json.dumps(config))
            store=portal.Store(temp,config_path)
            for row in rows:
                normalized=store.normalize(row)
                self.assertGreater(normalized['downtime']['durationMinutes'],0)

    def test_seed_is_atomic_idempotent_and_preserves_existing_reports(self):
        with tempfile.TemporaryDirectory() as temp:
            store=portal.Store(temp,ROOT/'tests/fixtures/config.legacy.json')
            raw=build_history(store.config,2026)[0]
            raw['reportId']='11111111-1111-4111-8111-111111111111'
            raw['description']='Existing fictional report: preserve exactly.'
            saved=store.save(raw)
            with store.connect() as db: original=db.execute('SELECT payload FROM reports').fetchone()[0]
            self.assertEqual(seed_history(store,2026)['added'],750)
            with store.connect() as db:
                snapshot=dict(db.execute('SELECT id,payload FROM reports'))
                self.assertEqual(snapshot[saved['reportId']],original)
                self.assertEqual(db.execute('SELECT count(*) FROM ticket_numbers').fetchone()[0],751)
            self.assertEqual(seed_history(store,2026)['added'],0)
            with store.connect() as db: self.assertEqual(dict(db.execute('SELECT id,payload FROM reports')),snapshot)
            october=store.dashboard({'from':['2026-10-01'],'to':['2026-10-31']})
            november=store.dashboard({'from':['2026-11-01'],'to':['2026-11-30']})
            self.assertEqual(october['total'],426)
            self.assertEqual(november['total'],325)
            self.assertEqual(len(november['reports']),25)
            self.assertAlmostEqual(sum(item['minutes'] for item in november['daily']),november['summary']['machineMinutes'])
            self.assertGreater(len(november['byLine']),1)
            self.assertGreater(len(november['byProblem']),1)
            # A changed pre-existing seed record aborts all additions in the transaction.
            with store.connect() as db:
                first=build_history(store.config,2027)[-1]
                normalized=store.normalize(first)
                normalized['description']='Different contents under a reserved seed ID.'
                db.execute('INSERT INTO reports VALUES (?,?,?)',(first['reportId'],'2026-12-05T00:00:00Z',json.dumps(normalized)))
            with self.assertRaises(ValueError): seed_history(store,2027)
            with store.connect() as db: self.assertEqual(db.execute('SELECT count(*) FROM reports').fetchone()[0],752)


if __name__=='__main__': unittest.main()
