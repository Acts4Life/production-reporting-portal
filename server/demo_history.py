"""Explicit, fictional-only history seeding; never exposed as a web endpoint."""
import argparse
import calendar
import datetime as dt
import json
from pathlib import Path
import random
import uuid


def build_history(config, year):
    rng = random.Random(f'portal-fictional-history-{year}-v1')
    reports = []
    reasons = {
        'mechanical': ('Belt alignment adjusted', 'Worn guide replaced', 'Loose roller secured'),
        'electrical': ('Sensor connection checked', 'Control relay reset', 'Limit switch adjusted'),
        'material': ('Feed path cleared', 'Sample material replenished', 'Infeed jam cleared'),
        'quality': ('Sample dimensions checked', 'Inspection setting adjusted'),
        'setup': ('Changeover completed', 'Tool setting adjusted'),
    }
    for month, count in [(10, 425), (11, 325)]:
        last_day = calendar.monthrange(year, month)[1]
        days = [dt.date(year, month, day) for day in range(1, last_day + 1)]
        next_month = dt.datetime(year, month + 1, 1)
        for index in range(count):
            line = rng.choices(config['lines'], weights=[len(config['lines']) - i + 3 for i in range(len(config['lines']))])[0]
            machine = rng.choice(line['machines'])
            part = rng.choice(machine['parts']) if config['schemaVersion'] == '1.0' else None
            employee = rng.choice(config['employees'])
            problem = rng.choices(config['problems'], weights=[{'mechanical': 7, 'electrical': 4, 'material': 5, 'quality': 2, 'setup': 3}.get(item['id'], 1) for item in config['problems']])[0]
            component = None
            if config['schemaVersion'] == '2.0':
                available = machine['problemTypes']
                problem = rng.choices(available, weights=[{'mechanical': 7, 'electrical': 4, 'material': 5, 'quality': 2, 'setup': 3}.get(item['id'], 1) for item in available])[0]
                component = rng.choice(problem['components'])
                part = rng.choice(component['parts'])
            day = rng.choices(days, weights=[5 if day.weekday() < 5 else 1 for day in days])[0]
            start = dt.datetime.combine(day, dt.time()) + dt.timedelta(minutes=rng.randrange(20, 88) * 15)
            duration = rng.choices([15,30,45,60,90,120,180,240,360,480,1440,2160,2880], weights=[20,25,18,15,10,7,4,3,2,1,0.3,0.2,0.1])[0]
            # Keep both ends inside their intended month, including overnight events.
            if start + dt.timedelta(minutes=duration) >= next_month:
                start = next_month - dt.timedelta(minutes=duration + 15)
            end = start + dt.timedelta(minutes=duration)
            reason = rng.choice(reasons.get(problem['id'], ('Equipment check completed', 'Process setting reviewed')))
            reports.append({
                'schemaVersion':config['schemaVersion'], 'mode':'server-pilot',
                'reportId':str(uuid.uuid5(uuid.NAMESPACE_URL, f'https://production-reporting.invalid/demo-history/{year}/{month:02d}/{index:04d}/v1')),
                'employee':{'id':employee['id']}, 'line':{'id':line['id']},
                'machine':{'id':machine['id']}, 'part':{'id':part['id']}, 'problem':{'id':problem['id']},
                **({'component':{'id':component['id']}} if component else {}),
                'downtime':{'start':start.strftime('%H:%M'), 'end':end.strftime('%H:%M'), 'startDate':start.date().isoformat(), 'endDate':end.date().isoformat()},
                'description':f'Fictional demo history. {reason}. Trial run checked before restarting. Sample event {month:02d}-{index+1:03d}.'
            })
    return reports


def seed_reports(store, rows):
    # Validate every record using the same boundary as normal submissions first.
    reports = [store.normalize(raw) for raw in rows]
    added = 0
    with store.connect() as db:
        db.execute('BEGIN IMMEDIATE')
        for report in reports:
            existing = db.execute('SELECT payload FROM reports WHERE id=?', (report['reportId'],)).fetchone()
            if existing:
                if store.normalize(json.loads(existing[0])) != report:
                    raise ValueError('An existing seed ID has different contents; nothing new was committed.')
                continue
            report['createdAt'] = dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00','Z')
            report['incidentDate'] = report['downtime']['startDate']
            number = db.execute('INSERT INTO ticket_numbers (report_id) VALUES (?)', (report['reportId'],)).lastrowid
            report['ticketNumber'] = f'PR-{number:06d}'
            db.execute('INSERT INTO reports VALUES (?, ?, ?)', (report['reportId'],report['createdAt'],json.dumps(report,ensure_ascii=False)))
            added += 1
    return {'added':added, 'alreadyPresent':len(reports)-added}


def seed_history(store, year):
    return {'year':year, 'october':425, 'november':325,
            **seed_reports(store, build_history(store.config, year))}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    dataset = parser.add_mutually_exclusive_group(required=True)
    dataset.add_argument('--year', type=int, help='Generate October and November history for this year.')
    dataset.add_argument('--handoff', action='store_true', help='Load the fictional December 14–19, 2026 shift handoff.')
    parser.add_argument('--data', required=True)
    parser.add_argument('--config', type=Path, required=True)
    parser.add_argument('--apply', action='store_true')
    args=parser.parse_args()
    if args.handoff:
        sample = Path(__file__).resolve().parents[1] / 'data' / 'handoff.example.json'
        rows = json.loads(sample.read_text(encoding='utf-8'))
        if args.apply:
            from portal import Store
            result = seed_reports(Store(args.data,args.config), rows)
        else:
            result = {'wouldAddUpTo': len(rows), 'applied': False}
        print(json.dumps(result))
        return
    if not 1 <= args.year <= 9999:
        parser.error('Choose a valid calendar year.')
    if not args.apply:
        print(json.dumps({'year':args.year,'october':425,'november':325,'wouldAddUpTo':750,'applied':False}))
        return
    from portal import Store
    print(json.dumps(seed_history(Store(args.data,args.config),args.year)))


if __name__=='__main__': main()
