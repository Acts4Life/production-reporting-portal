import copy
import csv
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
import uuid

from test_dashboard import portal, ROOT
from configuration import validate_config, upgrade_config
from demo_history import build_history, seed_history


def report():
    return {'schemaVersion':'2.0','mode':'server-pilot','reportId':str(uuid.uuid4()),
            'employee':{'id':'demo-employee-01'},'line':{'id':'line-01'},'machine':{'id':'demo-l01-m1'},
            'problem':{'id':'mechanical'},'component':{'id':'drive'},'part':{'id':'DEMO-L01-M1-P1'},
            'downtime':{'start':'08:00','end':'09:15','startDate':'2026-12-05','endDate':'2026-12-05'},
            'description':'Fictional component selection check.'}


class HierarchyTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.store=portal.Store(self.temp.name,ROOT/'data/config.example.json')

    def tearDown(self): self.temp.cleanup()

    def test_server_requires_every_parent_and_stores_canonical_component(self):
        raw=report()
        raw['component']['name']='Client-supplied name must be ignored'
        raw['downtime']['durationMinutes']=99999
        saved=self.store.save(raw)
        self.assertEqual(saved['schemaVersion'],'2.0')
        self.assertEqual(saved['component'],{'id':'drive','name':'Drive assembly'})
        self.assertEqual(saved['downtime']['durationMinutes'],75)
        self.assertEqual(self.store.save(raw),saved)
        for field,bad in [('problem','electrical'),('component','feed'),('component','sensors'),('part','demo-l01-m1-mechanical-feed-p1'),('machine','demo-l02-m1'),('line','line-02')]:
            invalid=report();invalid[field]['id']=bad
            with self.assertRaises(ValueError): self.store.save(invalid)
        invalid=report();del invalid['component']
        with self.assertRaises(KeyError): self.store.save(invalid)
        invalid=report();invalid['schemaVersion']='1.0';del invalid['component']
        with self.assertRaises(ValueError): self.store.save(invalid)
        with self.store.connect() as db: self.assertEqual(db.execute('SELECT count(*) FROM reports').fetchone()[0],1)

    def test_config_levels_are_scoped_and_catalog_names_are_consistent(self):
        original=copy.deepcopy(self.store.config)
        for get_parent,key in [(lambda c:c['lines'][0]['machines'][0],'problemTypes'),
                               (lambda c:c['lines'][0]['machines'][0]['problemTypes'][0],'components'),
                               (lambda c:c['lines'][0]['machines'][0]['problemTypes'][0]['components'][0],'parts')]:
            for values in [[],None,[{'id':'','name':'Demo'}]]:
                config=copy.deepcopy(original);get_parent(config)[key]=values
                with self.assertRaises(ValueError): validate_config(config)
            config=copy.deepcopy(original);parent=get_parent(config);parent[key].append(copy.deepcopy(parent[key][0]))
            with self.assertRaises(ValueError): validate_config(config)
        config=copy.deepcopy(original)
        config['lines'][0]['machines'][0]['problemTypes'][0]['name']='Unmapped label'
        with self.assertRaises(ValueError): validate_config(config)
        config=copy.deepcopy(original)
        branch=config['lines'][0]['machines'][0]['problemTypes'][1]
        branch['components'][0]['id']='drive';branch['components'][0]['parts'][0]['id']='DEMO-L01-M1-P1'
        self.assertEqual(validate_config(config),config)

    def test_fictional_nested_example_preserves_original_part_ids_and_unicode_names(self):
        legacy=json.loads((ROOT/'tests/fixtures/config.legacy.json').read_text(encoding='utf-8'))
        for old_line in legacy['lines']:
            line=next(item for item in self.store.config['lines'] if item['id']==old_line['id'])
            for old_machine in old_line['machines']:
                machine=next(item for item in line['machines'] if item['id']==old_machine['id'])
                parts={part['id']:part['name'] for branch in machine['problemTypes'] for component in branch['components'] for part in component['parts']}
                for original in old_machine['parts']:
                    self.assertEqual(parts[original['id']],original['name'])

    def test_legacy_history_and_retries_survive_upgrade_without_payload_rewrites(self):
        from test_server import report as legacy_report
        legacy_dir=Path(self.temp.name)/'legacy'
        old=portal.Store(legacy_dir,ROOT/'tests/fixtures/config.legacy.json')
        raw=legacy_report();saved=old.save(raw)
        with old.connect() as db: original=db.execute('SELECT payload FROM reports').fetchone()[0]
        before=copy.deepcopy(old.config)
        upgraded=upgrade_config(old.config)
        self.assertEqual(old.config,before)
        self.assertEqual(upgraded['lines'][0]['machines'][0]['problemTypes'][0]['components'][0]['parts'],before['lines'][0]['machines'][0]['parts'])
        config_path=Path(self.temp.name)/'upgraded.json';config_path.write_text(json.dumps(upgraded))
        current=portal.Store(legacy_dir,config_path)
        self.assertEqual(current.save(raw),saved)
        for branch in current.config['lines'][0]['machines'][0]['problemTypes']:
            branch['components'][0]['parts']=branch['components'][0]['parts'][1:]
        self.assertEqual(current.save(raw),saved)
        with current.connect() as db: self.assertEqual(db.execute('SELECT payload FROM reports').fetchone()[0],original)
        raw['description']='Changed retry'
        with self.assertRaises(FileExistsError): current.save(raw)

    def test_new_report_retries_keep_original_names_after_catalog_changes(self):
        raw=report();saved=self.store.save(raw)
        self.store.config['lines'][0]['machines'][0]['problemTypes'][0]['components'][0]['name']='Renamed assembly'
        self.assertEqual(self.store.save(raw),saved)
        changed=copy.deepcopy(raw);changed['component']['id']='feed'
        with self.assertRaises(FileExistsError): self.store.save(changed)

    def test_existing_flat_configuration_can_save_new_form_general_component(self):
        old=portal.Store(Path(self.temp.name)/'flat',ROOT/'tests/fixtures/config.legacy.json')
        raw=report();raw['component']['id']='general'
        saved=old.save(raw)
        self.assertEqual(saved['schemaVersion'],'2.0')
        self.assertEqual(saved['component'],{'id':'general','name':'General'})

    def test_future_csv_has_resolvable_complete_paths_and_export_carries_component(self):
        with (ROOT/'data/parts.example.csv').open(newline='',encoding='utf-8') as source:
            rows=list(csv.DictReader(source))
        self.assertGreater(len(rows),1)
        for row in rows:
            candidate=report()
            for field,column in [('line','line_id'),('machine','machine_id'),('problem','problem_type_id'),('component','component_id'),('part','part_id')]:
                candidate[field]['id']=row[column]
            self.assertEqual(self.store.normalize(candidate)['part']['name'],row['part_name'])
        saved=self.store.save(report())
        output=Path(self.temp.name)/'export.csv'
        subprocess.run([sys.executable,str(ROOT/'server/portal.py'),'export','--config',str(ROOT/'data/config.example.json'),'--data',self.temp.name,'--output',str(output)],check=True,capture_output=True)
        with output.open(encoding='utf-8-sig',newline='') as source: exported=list(csv.DictReader(source))
        self.assertEqual(exported[0]['Problem Type'],saved['problem']['name'])
        self.assertEqual(exported[0]['Component'],'Drive assembly')
        self.assertEqual(exported[0]['Part'],saved['part']['name'])

    def test_nested_history_generator_saves_valid_paths_and_is_repeat_safe(self):
        generated=build_history(self.store.config,2026)
        self.assertEqual(len(generated),750)
        self.assertTrue(all(item['schemaVersion']=='2.0' and item.get('component') for item in generated))
        self.assertEqual(seed_history(self.store,2026)['added'],750)
        self.assertEqual(seed_history(self.store,2026)['added'],0)

    def test_http_rejects_mismatched_or_missing_component_and_accepts_complete_path(self):
        server=portal.make_server(self.store,'127.0.0.1',0)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        base=f'http://127.0.0.1:{server.server_port}'
        def post(value):
            return urllib.request.urlopen(urllib.request.Request(base+'/api/reports',data=json.dumps(value).encode(),headers={'Content-Type':'application/json'}))
        try:
            invalid=report();invalid['component']['id']='feed'
            with self.assertRaises(urllib.error.HTTPError) as caught: post(invalid)
            self.assertEqual(caught.exception.code,400)
            with post(report()) as response:
                saved=json.load(response)['report']
            self.assertEqual(saved['component']['id'],'drive')
        finally:
            server.shutdown();server.server_close();thread.join()


if __name__=='__main__': unittest.main()
