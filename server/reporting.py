"""Read-only dashboard calculations for the fictional LAN demo."""
from collections import defaultdict
import datetime as dt
import json


def parse_day(value):
    if not isinstance(value, str) or len(value) != 10:
        raise ValueError('Use dates in YYYY-MM-DD format.')
    day = dt.date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError('Use dates in YYYY-MM-DD format.')
    return day


def interval(report):
    downtime = report['downtime']
    supplied = downtime.get('startDate') or downtime.get('endDate')
    fallback = report.get('incidentDate')
    if not fallback:
        fallback = dt.datetime.fromisoformat(report['createdAt'].replace('Z', '+00:00')).astimezone().date().isoformat()
    day = parse_day(supplied or fallback)
    hour, minute = map(int, downtime['start'].split(':'))
    first = dt.datetime.combine(day, dt.time(hour, minute))
    return first, first + dt.timedelta(minutes=downtime['durationMinutes'])


def merged(intervals):
    result = []
    for first, last in sorted(intervals):
        if last <= first:
            continue
        if result and first <= result[-1][1]:
            result[-1] = (result[-1][0], max(last, result[-1][1]))
        else:
            result.append((first, last))
    return result


def minutes(intervals):
    return sum((last - first).total_seconds() / 60 for first, last in intervals)


def dashboard(rows, config, query, today=None):
    today = today or dt.date.today()
    def one(key, default=''):
        values = query.get(key, [default])
        if len(values) != 1:
            raise ValueError('Use each filter once.')
        return values[0]
    period = one('period')
    if period:
        if period not in ('today', 'week') or 'from' in query or 'to' in query:
            raise ValueError('Choose a preset or an explicit date range.')
        first_day = today if period == 'today' else today - dt.timedelta(days=today.weekday())
        last_day = today
    else:
        # Leadership opens with two previous months of historical data.
        default_start = today.replace(day=1)
        for _ in range(2):
            default_start = (default_start - dt.timedelta(days=1)).replace(day=1)
        first_day = parse_day(one('from', default_start.isoformat()))
        last_day = parse_day(one('to', today.isoformat()))
    if first_day > last_day or (last_day - first_day).days > 366:
        raise ValueError('Choose a period of at most 367 days, with the end after the start.')
    window_start = dt.datetime.combine(first_day, dt.time())
    window_end = dt.datetime.combine(last_day + dt.timedelta(days=1), dt.time()) if last_day < dt.date.max else dt.datetime.max
    line_id, machine_id, problem_id = one('line'), one('machine'), one('problem')
    line = next((line for line in config['lines'] if line['id'] == line_id), None)
    if line_id and not line:
        raise ValueError('Choose a configured line.')
    if machine_id and (not line or not any(machine['id'] == machine_id for machine in line['machines'])):
        raise ValueError('Choose a machine from the selected line.')
    if problem_id and not any(problem['id'] == problem_id for problem in config['problems']):
        raise ValueError('Choose a configured category.')
    try:
        offset, limit = int(one('offset', '0')), int(one('limit', '25'))
    except (ValueError, TypeError):
        raise ValueError('Invalid report page.') from None
    if offset < 0 or not 1 <= limit <= 100:
        raise ValueError('Invalid report page.')

    records, groups, names, categories = [], defaultdict(list), {}, defaultdict(float)
    line_names, problem_names = {}, {}
    for number, payload in rows:
        report = json.loads(payload)
        if line_id and report['line']['id'] != line_id or machine_id and report['machine']['id'] != machine_id or problem_id and report['problem']['id'] != problem_id:
            continue
        start, end = interval(report)
        if not (window_start <= start < window_end if end == start else start < window_end and end > window_start):
            continue
        clipped = (max(start, window_start), min(end, window_end))
        duration = max(0, minutes([clipped]))
        report['ticketNumber'] = report.get('ticketNumber') or f'PR-{number:06d}'
        report['eventStart'] = start.isoformat(timespec='minutes')
        report['eventEnd'] = end.isoformat(timespec='minutes')
        report['periodMinutes'] = duration
        report['dateBasis'] = 'calendar' if report['downtime'].get('startDate') or report['downtime'].get('endDate') else 'submission'
        records.append(report)
        key = (report['line']['id'], report['machine']['id'])
        groups[key].append(clipped)
        names[key] = (report['line']['name'], report['machine']['name'])
        line_names[report['line']['id']] = report['line']['name']
        problem_names[report['problem']['id']] = report['problem']['name']
        categories[report['problem']['id']] += duration

    daily = {(first_day + dt.timedelta(days=i)).isoformat(): 0 for i in range((last_day - first_day).days + 1)}
    by_line, by_machine = defaultdict(float), defaultdict(float)
    machine_minutes, overlaps = 0, 0
    for key, spans in groups.items():
        combined = merged(spans)
        total = minutes(combined)
        machine_minutes += total
        line_name, machine_name = names[key]
        by_line[key[0]] += total
        by_machine[key] += total
        overlaps += sum(1 for i, (a, b) in enumerate(spans) if b > a and any(j != i and d > c and a < d and b > c for j, (c, d) in enumerate(spans)))
        for start, end in combined:
            cursor = start
            while cursor < end:
                boundary = dt.datetime.combine(cursor.date() + dt.timedelta(days=1), dt.time()) if cursor.date() < dt.date.max else dt.datetime.max
                stop = min(end, boundary)
                daily[cursor.date().isoformat()] += minutes([(cursor, stop)])
                cursor = stop

    reported_minutes = sum(report['periodMinutes'] for report in records)
    records.sort(key=lambda report: (report['eventStart'], report['createdAt'], report['ticketNumber']), reverse=True)
    def ranked(values, label):
        return [{'name': label(key), 'minutes': value} for key, value in sorted(values.items(), key=lambda item: (-item[1], str(item[0])))]
    result = {
        'summary': {'reports': len(records), 'machineMinutes': machine_minutes, 'reportedMinutes': reported_minutes,
                    'machines': len(groups), 'averageMinutes': reported_minutes / len(records) if records else 0,
                    'overlapReports': overlaps},
        'daily': [{'date': day, 'minutes': value} for day, value in daily.items()],
        'byLine': ranked(by_line, lambda key: line_names[key]),
        'byMachine': ranked(by_machine, lambda key: f'{names[key][0]} / {names[key][1]}'),
        'byProblem': ranked(categories, lambda key: problem_names[key]),
        'reports': records[offset:offset + limit], 'total': len(records), 'offset': offset, 'limit': limit,
        'period': {'from': first_day.isoformat(), 'to': last_day.isoformat()},
        'generatedAt': dt.datetime.now(dt.timezone.utc).isoformat().replace('+00:00', 'Z')
    }
    if period:
        reporters = {}
        for report in records:
            employee = report['employee']
            person = reporters.setdefault(employee['id'], {**employee, 'tickets': 0})
            person['tickets'] += 1
        result['reporters'] = sorted(reporters.values(), key=lambda person: (person['name'].casefold(), person['id']))
    return result
