import { translate, pageLanguage, setNavigationLanguage } from './i18n.js';
import { validateConfig } from './submission.js';

const byId = id => document.getElementById(id);
const form = byId('filters');
let locale = pageLanguage(), config, current, detail, offset = 0, requestNumber = 0;
const t = (key, values) => translate(locale, key, values);
const hours = value => (value / 60).toFixed(2);

function node(tag, text, className) {
  const result = document.createElement(tag);
  if (text !== undefined) result.textContent = text;
  if (className) result.className = className;
  return result;
}
function setLanguage() {
  setNavigationLanguage(locale);
  document.documentElement.lang = locale;
  document.title = `${t('navLeadership')} · ${t('portalTitle')}`;
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  for (const button of document.querySelectorAll('[data-locale]')) button.setAttribute('aria-pressed', String(button.dataset.locale === locale));
  for (const link of document.querySelectorAll('[data-page]')) {
    if (link.dataset.page === document.body.dataset.dashboard) link.setAttribute('aria-current', 'page');
  }
  if (!byId('dashboard-error').hidden) byId('dashboard-error').textContent = t('dashboardFailed');
  if (current) render(current);
  if (detail) showDetails(detail, false);
}
function options(select, items, placeholder) {
  select.replaceChildren(new Option(placeholder, ''), ...items.map(item => new Option(item.name, item.id)));
}
function barChart(id, values) {
  const container = byId(id);
  container.replaceChildren();
  if (!values.length || !values.some(item => item.minutes > 0)) {
    container.append(node('p', t('noDowntime'), 'chart-empty'));
    return;
  }
  const max = Math.max(...values.map(item => item.minutes), 1);
  for (const item of values.slice(0, 8)) {
    const row = node('div', undefined, 'bar-row');
    const label = node('span', item.name, 'bar-label');
    label.lang = 'en';
    const progress = node('progress');
    progress.max = max;
    progress.value = item.minutes;
    progress.setAttribute('aria-label', `${item.name}: ${t('hoursText', { hours: hours(item.minutes) })}`);
    row.append(label, node('span', t('hoursText', { hours: hours(item.minutes) }), 'bar-value'), progress);
    container.append(row);
  }
}
function trendChart(values) {
  const container = byId('trend-chart');
  container.replaceChildren();
  if (!values.some(item => item.minutes > 0)) {
    container.append(node('p', t('noDowntime'), 'chart-empty'));
    return;
  }
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 640 200');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t('trendTitle'));
  const max = Math.max(...values.map(item => item.minutes), 1);
  const step = 600 / values.length;
  values.forEach((item, index) => {
    const rect = document.createElementNS(svgNS, 'rect');
    const height = item.minutes / max * 150;
    rect.setAttribute('x', String(20 + index * step));
    rect.setAttribute('y', String(160 - height));
    rect.setAttribute('width', String(Math.max(step * 0.75, 0.5)));
    rect.setAttribute('height', String(height));
    const title = document.createElementNS(svgNS, 'title');
    title.textContent = `${item.date}: ${t('hoursText', { hours: hours(item.minutes) })}`;
    rect.append(title); svg.append(rect);
  });
  for (const [index, anchor, x] of [[0, 'start', 20], [values.length - 1, 'end', 620]]) {
    const text = document.createElementNS(svgNS, 'text');
    text.setAttribute('x', String(x)); text.setAttribute('y', '190'); text.setAttribute('text-anchor', anchor);
    text.textContent = values[index].date; svg.append(text);
  }
  container.append(svg);
}
function showDetails(report, open = true) {
  detail = report;
  byId('detail-title').textContent = report.ticketNumber;
  const summary = byId('detail-summary');
  summary.replaceChildren();
  const pairs = [[t('employee'), report.employee.name], [t('productionLine'), report.line.name], [t('machine'), report.machine.name], [t('problem'), report.problem.name], [t('component'), report.component?.name || t('notRecorded')], [t('part'), report.part.name], [t('start'), report.eventStart.replace('T', ' ')], [t('end'), report.eventEnd.replace('T', ' ')], [t('durationLabel'), t('hoursText', { hours: hours(report.downtime.durationMinutes) })]];
  if (report.dateBasis === 'submission') pairs.push([t('dateBasis'), t('dateBasedOnSubmission')]);
  for (const [label, value] of pairs) summary.append(node('dt', label), node('dd', value));
  byId('detail-description').textContent = report.description;
  byId('detail-json').textContent = JSON.stringify(report, null, 2);
  if (open) byId('report-dialog').showModal();
}
function render(data) {
  const metrics = byId('metrics');
  metrics.replaceChildren();
  for (const [label, value] of [['reportCount', String(data.summary.reports)], ['machineDowntime', t('hoursText', { hours: hours(data.summary.machineMinutes) })], ['affectedMachines', String(data.summary.machines)], ['averageStop', t('minutesText', { minutes: data.summary.averageMinutes.toFixed(1) })]]) {
    const card = node('div', undefined, 'metric');
    card.append(node('span', t(label)), node('strong', value)); metrics.append(card);
  }
  byId('overlap-note').hidden = !data.summary.overlapReports;
  trendChart(data.daily);
  barChart('line-chart', data.byLine);
  barChart('machine-chart', data.byMachine);
  barChart('problem-chart', data.byProblem);
  byId('report-rows').replaceChildren();
  for (const report of data.reports) {
    const row = node('tr');
    const ticket = node('button', report.ticketNumber, 'ticket-link');
    ticket.type = 'button'; ticket.addEventListener('click', () => showDetails(report));
    const first = node('td'); first.append(ticket); row.append(first);
    for (const value of [report.eventStart.replace('T', ' '), report.employee.name, report.line.name, report.machine.name, report.problem.name, t('hoursText', { hours: hours(report.downtime.durationMinutes) })]) row.append(node('td', value));
    byId('report-rows').append(row);
  }
  byId('empty-state').hidden = data.total > 0;
  byId('previous').disabled = data.offset === 0;
  byId('next').disabled = data.offset + data.reports.length >= data.total;
  byId('page-count').textContent = t('pageInfo', { first: data.total ? data.offset + 1 : 0, last: data.offset + data.reports.length, total: data.total });
  byId('dashboard-status').textContent = t('updatedAt', { time: new Date(data.generatedAt).toLocaleTimeString(locale, {hour:'2-digit', minute:'2-digit', second:'2-digit'}) });
}
async function load() {
  const number = ++requestNumber;
  byId('dashboard-error').hidden = true;
  byId('refresh').disabled = true;
  try {
    const query = new URLSearchParams({ offset: String(offset), limit: '25' });
    for (const [key, id] of [['from','from'], ['to','to'], ['line','line-filter'], ['machine','machine-filter'], ['problem','problem-filter']]) if (byId(id).value) query.set(key, byId(id).value);
    const response = await fetch(`./api/dashboard?${query}`, { cache:'no-store' });
    if (!response.ok) throw new Error('Dashboard failed');
    const data = await response.json();
    if (number !== requestNumber) return;
    current = data;
    if (!byId('from').value) byId('from').value = data.period.from;
    if (!byId('to').value) byId('to').value = data.period.to;
    render(data);
  } catch {
    if (number === requestNumber) {
      byId('dashboard-error').textContent = t('dashboardFailed');
      byId('dashboard-error').hidden = false;
    }
  } finally { if (number === requestNumber) byId('refresh').disabled = false; }
}

for (const button of document.querySelectorAll('[data-locale]')) button.addEventListener('click', () => { locale = button.dataset.locale; setLanguage(); });
form.addEventListener('submit', event => { event.preventDefault(); offset = 0; load(); });
byId('refresh').addEventListener('click', load);
byId('previous').addEventListener('click', () => { offset = Math.max(0, offset - 25); load(); });
byId('next').addEventListener('click', () => { offset += 25; load(); });
byId('close-dialog').addEventListener('click', () => byId('report-dialog').close());
byId('report-dialog').addEventListener('close', () => { detail = undefined; });
byId('line-filter').addEventListener('change', () => {
  const line = config?.lines.find(line => line.id === byId('line-filter').value);
  options(byId('machine-filter'), line?.machines || [], translate('en', 'allMachines'));
  byId('machine-filter').disabled = !line;
});
setLanguage();
try {
  const response = await fetch('./data/config.json', {cache:'no-store'});
  if (!response.ok) throw new Error('Configuration unavailable');
  config = validateConfig(await response.json());
  options(byId('line-filter'), config.lines, translate('en', 'allLines'));
  options(byId('machine-filter'), [], translate('en', 'allMachines'));
  options(byId('problem-filter'), config.problems, translate('en', 'allProblems'));
  await load();
  setInterval(() => { if (document.visibilityState === 'visible' && !byId('report-dialog').open) load(); }, 30000);
} catch {
  byId('dashboard-error').textContent = t('dashboardFailed');
  byId('dashboard-error').hidden = false;
}
