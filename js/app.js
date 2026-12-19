import { calculateDowntime, buildReport, submitReport, validateConfig, problemTypesForMachine } from './submission.js';
import { translate, errorKey, pageLanguage, setNavigationLanguage } from './i18n.js';

const byId = id => document.getElementById(id);
const form = byId('report-form');
const employee = byId('employee');
const machine = byId('machine');
const part = byId('part');
const problem = byId('problem');
const component = byId('component');
const start = byId('start');
const end = byId('end');
const description = byId('description');
const errorSummary = byId('error-summary');
let config;
let selectedLine = '';
let submitting = false;
let pendingReport;
let sendReport = submitReport;
let locale = pageLanguage();
let pilotMode = false;
let activeErrorKey;
let lastReport;
const t = (key, values) => translate(locale, key, values);
const pilotKeys = { demoBadge: 'pilotBadge', noticeLead: 'pilotNoticeLead', noticeBody: 'pilotNoticeBody', submitNotice: 'pilotSubmitNotice', confirmationTitle: 'pilotConfirmationTitle', confirmationBody: 'pilotConfirmationBody' };

function renderDateButtons() {
  for (const side of ['start', 'end']) {
    const expanded = !byId(`${side}-date-field`).hidden;
    const action = expanded ? 'remove' : 'add';
    const toggle = byId(`${side}-add-date`);
    toggle.textContent = t(`${action}Date`);
    toggle.setAttribute('aria-label', t(`${action}${side === 'start' ? 'Start' : 'End'}Date`));
    toggle.setAttribute('aria-expanded', String(expanded));
  }
}

function renderLanguage() {
  setNavigationLanguage(locale);
  document.documentElement.lang = locale;
  document.title = t('portalTitle');
  for (const element of document.querySelectorAll('[data-i18n]')) {
    const key = element.dataset.i18n;
    element.textContent = t(pilotMode && pilotKeys[key] ? pilotKeys[key] : key);
  }
  for (const element of document.querySelectorAll('[data-i18n-aria]')) element.setAttribute('aria-label', t(element.dataset.i18nAria));
  for (const button of document.querySelectorAll('[data-locale]')) button.setAttribute('aria-pressed', String(button.dataset.locale === locale));
  renderDateButtons();
  showDuration();
  if (activeErrorKey) errorSummary.textContent = t(activeErrorKey);
  if (lastReport) renderSummary(lastReport);
}

function showError(key) {
  activeErrorKey = key;
  errorSummary.textContent = t(key);
  errorSummary.hidden = false;
  errorSummary.focus();
}

function options(select, items, placeholder, selected = '') {
  select.replaceChildren(new Option(placeholder, ''), ...items.map(item => new Option(item.name, item.id)));
  select.value = items.some(item => item.id === selected) ? selected : '';
}
function selectLine(id) {
  selectedLine = id;
  for (const button of byId('line-buttons').children) button.setAttribute('aria-pressed', String(button.dataset.line === id));
  const line = config.lines.find(item => item.id === id);
  options(machine, line?.machines || [], line ? 'Select a machine' : 'Select a line first');
  machine.disabled = !line;
  options(problem, [], 'Select a machine first');
  problem.disabled = true;
  options(component, [], 'Select a problem type first');
  component.disabled = true;
  options(part, [], 'Select a component first');
  part.disabled = true;
  byId('line-error').hidden = true;
  refreshErrors();
}
function selectedMachine() {
  return config.lines.find(item => item.id === selectedLine)?.machines.find(item => item.id === machine.value);
}
function selectedProblemType() {
  return problemTypesForMachine(selectedMachine(), config).find(item => item.id === problem.value);
}
function changeMachine() {
  const selected = selectedMachine();
  options(problem, problemTypesForMachine(selected, config), selected ? 'Select a problem type' : 'Select a machine first');
  problem.disabled = !selected;
  changeProblemType();
}
function changeProblemType() {
  const selected = selectedProblemType();
  options(component, selected?.components || [], selected ? 'Select a component' : 'Select a problem type first');
  component.disabled = !selected;
  changeComponent();
}
function changeComponent() {
  const selected = selectedProblemType()?.components.find(item => item.id === component.value);
  options(part, selected?.parts || [], selected ? 'Select a part' : 'Select a component first');
  part.disabled = !selected;
}
function showDuration() {
  byId('duration').replaceChildren();
  const detail = document.createElement('small');
  if (!start.value || !end.value) {
    byId('duration').append('— ');
    detail.textContent = '';
  } else {
    try {
      const result = currentDuration();
      byId('duration').append(result.multiDay ? t('daysText', { days: result.durationDays.toFixed(4) }) : t('minutesText', { minutes: result.durationMinutes }));
      detail.textContent = result.multiDay ? '' : `${t('hoursText', { hours: result.durationHours.toFixed(2) })}${result.crossesMidnight ? ` · ${t('nextDay')}` : ''}`;
    } catch (error) {
      byId('duration').append(t('checkDates'));
      detail.textContent = t(errorKey(error));
    }
  }
  byId('duration').append(detail);
}
function currentDuration() {
  for (const side of ['start', 'end']) {
    const input = byId(`${side}-date`);
    if (input.validity.badInput || !input.checkValidity()) throw new Error(translate('en', 'dateInputError'));
  }
  return calculateDowntime(start.value, end.value, byId('start-date').value, byId('end-date').value);
}
function clearErrors() {
  activeErrorKey = undefined;
  errorSummary.hidden = true;
  errorSummary.textContent = '';
  byId('line-error').hidden = true;
  for (const field of form.querySelectorAll('[aria-invalid]')) field.removeAttribute('aria-invalid');
}
function refreshErrors() {
  if (errorSummary.hidden) return;
  const fields = [...form.querySelectorAll('[required]')];
  for (const field of fields) {
    if (field.checkValidity() && field.value.trim()) field.removeAttribute('aria-invalid');
  }
  if (selectedLine && fields.every(field => field.checkValidity() && field.value.trim())) {
    try { currentDuration(); clearErrors(); } catch { /* Keep the date error until corrected. */ }
  }
}
function resetReport() {
  form.reset();
  pendingReport = undefined;
  lastReport = undefined;
  for (const side of ['start', 'end']) {
    byId(`${side}-date`).value = '';
    byId(`${side}-date-field`).hidden = true;
  }
  renderDateButtons();
  options(employee, config.employees, 'Select an employee');
  selectLine('');
  clearErrors();
  showDuration();
  byId('report-summary').replaceChildren();
  byId('report-json').textContent = '';
  byId('confirmation').hidden = true;
  form.hidden = false;
  employee.focus();
}
function summaryRow(label, value, english = false) {
  const term = document.createElement('dt'), definition = document.createElement('dd');
  term.textContent = label;
  definition.textContent = value;
  definition.lang = english ? 'en' : locale;
  byId('report-summary').append(term, definition);
}
function renderSummary(report) {
  byId('report-summary').replaceChildren();
  if (report.ticketNumber) summaryRow(t('ticket'), report.ticketNumber, true);
  summaryRow(t('employee'), report.employee.name, true);
  summaryRow(t('equipment'), `${report.line.name} / ${report.machine.name}`, true);
  summaryRow(t('problem'), report.problem.name, true);
  if (report.component) summaryRow(t('component'), report.component.name, true);
  summaryRow(t('part'), report.part.name, true);
  const downtime = report.downtime;
  summaryRow(t('downtime'), downtime.multiDay ? t('daysText', { days: downtime.durationDays.toFixed(4) }) : t('durationSummary', { minutes: downtime.durationMinutes, hours: downtime.durationHours.toFixed(2), overnight: downtime.crossesMidnight ? ` · ${t('nextDay')}` : '' }));
}
async function handleSubmit(event) {
  event.preventDefault();
  if (submitting) return;
  clearErrors();
  const invalid = [...form.querySelectorAll('[required]')].filter(field => !field.checkValidity() || !field.value.trim());
  for (const field of invalid) field.setAttribute('aria-invalid', 'true');
  if (!selectedLine || invalid.length) {
    byId('line-error').hidden = Boolean(selectedLine);
    showError('requiredFields');
    return;
  }
  submitting = true;
  byId('submit-report').disabled = true;
  try {
    currentDuration();
    const report = pendingReport || buildReport({ employeeId: employee.value, lineId: selectedLine, machineId: machine.value, problemId: problem.value, componentId: component.value, partId: part.value, start: start.value, end: end.value, startDate: byId('start-date').value, endDate: byId('end-date').value, description: description.value }, config);
    pendingReport = report;
    const receipt = await sendReport(report);
    const result = receipt.report;
    lastReport = result;
    renderSummary(result);
    byId('report-json').textContent = JSON.stringify(result, null, 2);
    pendingReport = undefined;
    form.hidden = true;
    byId('confirmation').hidden = false;
    byId('confirmation').focus();
  } catch (error) {
    showError(errorKey(error));
  } finally {
    submitting = false;
    byId('submit-report').disabled = false;
  }
}

export async function init(transport = submitReport, pilot = false) {
  sendReport = transport;
  pilotMode = pilot;
  if (byId('portal-nav')) byId('portal-nav').hidden = !pilot;
  renderLanguage();
  try {
    const response = await fetch('./data/config.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Configuration unavailable');
    config = validateConfig(await response.json());
    options(employee, config.employees, 'Select an employee');
    selectLine('');
    for (const line of config.lines) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'line-button';
      button.dataset.line = line.id;
      button.textContent = line.name;
      button.lang = 'en';
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => selectLine(line.id));
      byId('line-buttons').append(button);
    }
    for (let minute = 0; minute < 1440; minute += 15) {
      const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
      start.add(new Option(time, time));
      end.add(new Option(time, time));
    }
    for (const side of ['start', 'end']) {
      const toggle = byId(`${side}-add-date`), input = byId(`${side}-date`), field = byId(`${side}-date-field`);
      toggle.addEventListener('click', () => {
        const reveal = field.hidden;
        field.hidden = !reveal;
        renderDateButtons();
        if (reveal) input.focus();
        else input.value = '';
        pendingReport = undefined;
        showDuration();
        refreshErrors();
      });
      input.addEventListener('input', showDuration);
      input.addEventListener('change', showDuration);
    }
    machine.addEventListener('change', changeMachine);
    problem.addEventListener('change', changeProblemType);
    component.addEventListener('change', changeComponent);
    start.addEventListener('change', showDuration);
    end.addEventListener('change', showDuration);
    form.addEventListener('submit', handleSubmit);
    form.addEventListener('input', refreshErrors);
    form.addEventListener('change', refreshErrors);
    form.addEventListener('input', () => { pendingReport = undefined; });
    form.addEventListener('change', () => { pendingReport = undefined; });
    byId('line-buttons').addEventListener('click', () => { pendingReport = undefined; });
    byId('start-new').addEventListener('click', resetReport);
    byId('load-status').hidden = true;
    form.hidden = false;
  } catch {
    byId('load-status').dataset.i18n = 'configError';
    byId('load-status').textContent = t('configError');
    byId('load-status').setAttribute('role', 'alert');
  }
}

for (const button of document.querySelectorAll('[data-locale]')) {
  button.addEventListener('click', () => {
    locale = button.dataset.locale;
    renderLanguage();
  });
}
