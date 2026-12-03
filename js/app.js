import { calculateDowntime, buildReport, submitReport, configureSubmission } from './submission.js';

const byId = id => document.getElementById(id);
const form = byId('report-form');
const employee = byId('employee');
const search = byId('employee-search');
const machine = byId('machine');
const part = byId('part');
const problem = byId('problem');
const start = byId('start');
const end = byId('end');
const description = byId('description');
const errorSummary = byId('error-summary');
let config;
let selectedLine = '';
let submitting = false;
let pendingReport;

function options(select, items, placeholder, selected = '') {
  select.replaceChildren(new Option(placeholder, ''), ...items.map(item => new Option(item.name, item.id)));
  select.value = items.some(item => item.id === selected) ? selected : '';
}
function filterEmployees() {
  const current = employee.value;
  const query = search.value.trim().toLocaleLowerCase();
  const items = config.employees.filter(item => item.name.toLocaleLowerCase().includes(query));
  options(employee, items, items.length ? 'Select an employee' : 'No matching employees', current);
}
function selectLine(id) {
  selectedLine = id;
  for (const button of byId('line-buttons').children) button.setAttribute('aria-pressed', String(button.dataset.line === id));
  const line = config.lines.find(item => item.id === id);
  options(machine, line?.machines || [], line ? 'Select a machine' : 'Select a line first');
  machine.disabled = !line;
  options(part, [], 'Select a machine first');
  part.disabled = true;
  byId('line-error').hidden = true;
  refreshErrors();
}
function showDuration() {
  byId('duration').replaceChildren();
  const detail = document.createElement('small');
  if (!start.value || !end.value) {
    byId('duration').append('— ');
    detail.textContent = 'minutes / hours';
  } else {
    const result = calculateDowntime(start.value, end.value);
    byId('duration').append(`${result.durationMinutes} min`);
    detail.textContent = `${result.durationHours.toFixed(2)} hours${result.crossesMidnight ? ' · next day' : ''}`;
  }
  byId('duration').append(detail);
}
function clearErrors() {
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
  if (selectedLine && fields.every(field => field.checkValidity() && field.value.trim())) clearErrors();
}
function resetReport() {
  form.reset();
  options(employee, config.employees, 'Select an employee');
  selectLine('');
  clearErrors();
  showDuration();
  byId('report-summary').replaceChildren();
  byId('report-json').textContent = '';
  byId('confirmation').hidden = true;
  form.hidden = false;
  search.focus();
}
function summaryRow(label, value) {
  const term = document.createElement('dt'), definition = document.createElement('dd');
  term.textContent = label;
  definition.textContent = value;
  byId('report-summary').append(term, definition);
}
async function handleSubmit(event) {
  event.preventDefault();
  if (submitting) return;
  clearErrors();
  const invalid = [...form.querySelectorAll('[required]')].filter(field => !field.checkValidity() || !field.value.trim());
  for (const field of invalid) field.setAttribute('aria-invalid', 'true');
  if (!selectedLine || invalid.length) {
    byId('line-error').hidden = Boolean(selectedLine);
    errorSummary.textContent = 'Please complete all required fields. Select an employee, a line, its machine and part, a problem, both times, and a description.';
    errorSummary.hidden = false;
    errorSummary.focus();
    return;
  }
  submitting = true;
  byId('submit-report').disabled = true;
  try {
    const report = pendingReport || buildReport({ employeeId: employee.value, lineId: selectedLine, machineId: machine.value, partId: part.value, problemId: problem.value, start: start.value, end: end.value, description: description.value }, config);
    pendingReport = report;
    const receipt = await submitReport(report);
    const result = receipt.report;
    byId('report-summary').replaceChildren();
    summaryRow('Employee', result.employee.name);
    summaryRow('Equipment', `${result.line.name} / ${result.machine.name}`);
    summaryRow('Downtime', `${result.downtime.durationMinutes} minutes / ${result.downtime.durationHours.toFixed(2)} hours`);
    byId('report-json').textContent = JSON.stringify(result, null, 2);
    pendingReport = undefined;
    form.hidden = true;
    byId('confirmation').hidden = false;
    byId('confirmation').focus();
  } catch (error) {
    errorSummary.textContent = error.message || 'The demo could not complete. Please try again.';
    errorSummary.hidden = false;
    errorSummary.focus();
  } finally {
    submitting = false;
    byId('submit-report').disabled = false;
  }
}

async function init() {
  try {
    const response = await fetch('./data/config.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Configuration unavailable');
    config = await response.json();
    if (config.schemaVersion !== '1.0' || config.lines.length !== 12 || !config.employees.length || !config.problems.length) throw new Error('Invalid configuration');
    configureSubmission(config.submissionMode);
    if (config.submissionMode === 'server-pilot') {
      document.querySelector('.demo-badge').textContent = 'Home pilot';
      document.querySelector('.version').textContent = 'v0.2 pilot';
      document.querySelector('.notice p').textContent = 'Home pilot: reports are saved on the central server. All names and equipment are fictional. Use test information only.';
      document.querySelector('.submit-row p').textContent = 'Your report will be saved on the pilot server.';
      byId('confirmation-title').textContent = 'Thanks. Your report has been saved.';
      byId('confirmation-title').nextElementSibling.textContent = 'Saved on the pilot server. Starting a new report will not delete this one.';
    }
    options(employee, config.employees, 'Select an employee');
    options(problem, config.problems, 'Select a problem category');
    for (const line of config.lines) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'line-button';
      button.dataset.line = line.id;
      button.textContent = line.name;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => selectLine(line.id));
      byId('line-buttons').append(button);
    }
    for (let minute = 0; minute < 1440; minute += 15) {
      const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
      start.add(new Option(time, time));
      end.add(new Option(time, time));
    }
    search.addEventListener('input', filterEmployees);
    machine.addEventListener('change', () => {
      const selectedMachine = config.lines.find(item => item.id === selectedLine)?.machines.find(item => item.id === machine.value);
      options(part, selectedMachine?.parts || [], selectedMachine ? 'Select a part number' : 'Select a machine first');
      part.disabled = !selectedMachine;
    });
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
    byId('load-status').textContent = 'The demo configuration could not load. Serve this folder over local HTTP using the README instructions, then reload.';
    byId('load-status').setAttribute('role', 'alert');
  }
}
init();
