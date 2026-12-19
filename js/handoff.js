import { translate, pageLanguage, setNavigationLanguage } from './i18n.js';

const byId = id => document.getElementById(id);
const weekly = location.pathname === '/this-week';
const pageSize = 12;
let locale = pageLanguage();
let current;
let loading = false;

const t = (key, values) => translate(locale, key, values);

function element(tag, text, className) {
  const item = document.createElement(tag);
  item.textContent = text;
  if (className) item.className = className;
  return item;
}

function calendarDate(day, options) {
  // Event dates are plant calendar dates, even on devices in another time zone.
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
    .format(new Date(day + 'T00:00:00Z'));
}

function duration(minutes) {
  if (minutes < 60) return t('minutesText', { minutes });
  const remainder = minutes % 60;
  return Math.floor(minutes / 60) + ' h' + (remainder ? ' ' + t('minutesText', { minutes: remainder }) : '');
}

function incident(report) {
  const row = document.createElement('li');
  const [startDate, startTime] = report.eventStart.split('T');
  const [endDate, endTime] = report.eventEnd.split('T');
  const dateOptions = { month: 'short', day: 'numeric', year: 'numeric' };
  const first = calendarDate(startDate, dateOptions) + ' · ' + startTime;
  const last = (startDate === endDate ? '' : calendarDate(endDate, dateOptions) + ' · ') + endTime;
  row.append(element('p', first + ' – ' + last + ' · ' + duration(report.downtime.durationMinutes), 'event-time'));
  const heading = element('h4', report.machine.name + ' · ' + report.problem.name);
  heading.lang = 'en';
  const equipment = element('p', [report.line.name, report.component?.name, report.part.name].filter(Boolean).join(' / '), 'equipment-path');
  equipment.lang = 'en';
  const note = element('p', report.description, 'event-note');
  note.lang = 'en';
  row.append(heading, equipment, note,
    element('p', t('reportedBy', { name: report.employee.name }) + ' · ' + report.ticketNumber, 'report-credit'));
  return row;
}

function render() {
  const data = current;
  const dayOptions = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' };
  const first = calendarDate(data.period.from, dayOptions);
  byId('period-range').textContent = data.period.from === data.period.to
    ? first : first + ' – ' + calendarDate(data.period.to, dayOptions);
  byId('count').textContent = data.total;
  byId('minutes').textContent = duration(data.summary.machineMinutes);
  byId('machines').textContent = data.summary.machines;
  byId('activity').hidden = !data.total;
  byId('empty').hidden = Boolean(data.total);
  byId('people').replaceChildren(...data.reporters.map(person => {
    const row = document.createElement('li');
    const name = element('span', person.name);
    name.lang = 'en';
    row.append(name, element('strong', person.tickets));
    return row;
  }));
  byId('incidents').replaceChildren(...data.reports.map(incident));
  byId('paging').hidden = data.total <= pageSize;
  byId('page-count').textContent = t('pageInfo', { first: data.offset + 1, last: data.offset + data.reports.length, total: data.total });
  byId('status').textContent = t('updatedAt', { time: new Date(data.generatedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) });
  byId('handoff-data').hidden = false;
}

function language() {
  const title = t(weekly ? 'navWeek' : 'navToday');
  document.documentElement.lang = locale;
  document.title = title + ' · ' + t('portalTitle');
  for (const label of document.querySelectorAll('[data-i18n]')) label.textContent = t(label.dataset.i18n);
  for (const label of document.querySelectorAll('[data-i18n-aria]')) label.setAttribute('aria-label', t(label.dataset.i18nAria));
  for (const button of document.querySelectorAll('[data-locale]')) button.setAttribute('aria-pressed', String(button.dataset.locale === locale));
  setNavigationLanguage(locale);
  byId('period-title').textContent = title;
  document.querySelector('[data-page="' + (weekly ? 'this-week' : 'today') + '"]').setAttribute('aria-current', 'page');
  byId('failure').textContent = t('handoffFailed');
  if (current) render();
  else if (!byId('failure').hidden) byId('status').textContent = '';
}

async function load(offset = 0, moveFocus = false) {
  if (loading) return;
  loading = true;
  for (const id of ['refresh', 'previous', 'next']) byId(id).disabled = true;
  const read = async start => {
    const query = new URLSearchParams({ period: weekly ? 'week' : 'today', offset: start, limit: pageSize });
    const response = await fetch('/api/dashboard?' + query, { cache: 'no-store' });
    if (!response.ok) throw new Error('Dashboard unavailable');
    return response.json();
  };
  try {
    let data = await read(offset);
    if (offset && (current?.period.from !== data.period.from || offset >= data.total)) data = await read(0);
    current = data;
    byId('failure').hidden = true;
    render();
    if (moveFocus && current.total) byId('incidents-heading').focus();
  } catch {
    byId('failure').hidden = false;
    if (!current) byId('status').textContent = '';
  } finally {
    loading = false;
    byId('refresh').disabled = false;
    byId('previous').disabled = !current?.offset;
    byId('next').disabled = !current || current.offset + current.reports.length >= current.total;
  }
}

for (const button of document.querySelectorAll('[data-locale]')) {
  button.addEventListener('click', () => { locale = button.dataset.locale; language(); });
}
byId('refresh').addEventListener('click', () => load());
byId('previous').addEventListener('click', () => load(Math.max(0, current.offset - pageSize), true));
byId('next').addEventListener('click', () => load(current.offset + pageSize, true));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) load(current?.offset || 0);
});
language();
load();
setInterval(() => { if (!document.hidden) load(current?.offset || 0); }, 60000);
