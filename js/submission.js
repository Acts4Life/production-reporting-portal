// Local simulation boundary. No transport, browser storage or mode configuration.
export function validateConfig(config) {
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  function collection(items, label, children) {
    if (!Array.isArray(items) || !items.length) throw new Error(`${label} must be a nonempty array.`);
    const ids = new Set();
    for (const item of items) {
      if (!object(item) || !['id', 'name'].every(key => typeof item[key] === 'string' && item[key].trim())) {
        throw new Error(`${label} requires objects with nonempty string IDs and names.`);
      }
      if (ids.has(item.id)) throw new Error(`Duplicate ID in ${label}.`);
      ids.add(item.id);
      children?.(item);
    }
  }
  if (!object(config) || !['1.0', '2.0'].includes(config.schemaVersion)) throw new Error('Configuration schemaVersion must be 1.0 or 2.0.');
  collection(config.employees, 'employees');
  collection(config.problems, 'problems');
  const names = new Map(config.problems.map(item => [item.id, item.name]));
  collection(config.lines, 'lines', line => collection(line.machines, 'machines within line', machine => {
    if (config.schemaVersion === '1.0') collection(machine.parts, 'parts within machine');
    else collection(machine.problemTypes, 'problem types within machine', problem => {
      if (names.get(problem.id) !== problem.name) throw new Error('Machine problem types must match the configured problem type catalog.');
      collection(problem.components, 'components within problem type', component => collection(component.parts, 'parts within component'));
    });
  }));
  return config;
}

export function problemTypesForMachine(machine, config) {
  if (!machine) return [];
  if (config.schemaVersion === '2.0') return machine.problemTypes;
  return config.problems.map(problem => ({...problem, components: [{id: 'general', name: 'General', parts: machine.parts}]}));
}

function reportId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  // LAN HTTP may not expose randomUUID; getRandomValues remains available.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

function civilDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Use valid dates in YYYY-MM-DD format.');
  const [year, month, day] = value.split('-').map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > lengths[month - 1]) throw new Error('Use a real calendar date from 0001-01-01 to 9999-12-31.');
  const previousYear = year - 1;
  return previousYear * 365 + Math.floor(previousYear / 4) - Math.floor(previousYear / 100) + Math.floor(previousYear / 400) + lengths.slice(0, month - 1).reduce((a, b) => a + b, 0) + day - 1;
}

export function calculateDowntime(start, end, startDate = '', endDate = '') {
  const valid = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(value);
  if (!valid(start) || !valid(end)) throw new Error('Select valid times in 15-minute increments.');
  // Only the empty string means absent. Null, whitespace and malformed dates are errors.
  if (startDate !== '') civilDay(startDate);
  if (endDate !== '') civilDay(endDate);
  const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const startMinutes = minutes(start), endMinutes = minutes(end);
  let durationMinutes, crossesMidnight, multiDay = false;
  if (startDate === '' && endDate === '') {
    durationMinutes = (endMinutes - startMinutes + 1440) % 1440;
    crossesMidnight = endMinutes < startMinutes;
  } else {
    const first = civilDay(startDate || endDate), last = civilDay(endDate || startDate);
    durationMinutes = (last - first) * 1440 + endMinutes - startMinutes;
    if (durationMinutes < 0) throw new Error('End date and time must not be before start date and time.');
    multiDay = last !== first;
    crossesMidnight = last > first;
  }
  return { durationMinutes, durationHours: durationMinutes / 60, durationDays: durationMinutes / 1440, crossesMidnight, multiDay };
}

export function buildReport(values, config) {
  validateConfig(config);
  if (!values || typeof values !== 'object') throw new Error('Report values are required.');
  const employee = config.employees.find(item => item.id === values.employeeId);
  const line = config.lines.find(item => item.id === values.lineId);
  const machine = line?.machines.find(item => item.id === values.machineId);
  const problem = config.problems.find(item => item.id === values.problemId);
  const hierarchy = config.schemaVersion === '2.0' || values.componentId !== undefined;
  const branch = problemTypesForMachine(machine, config).find(item => item.id === values.problemId);
  const component = branch?.components.find(item => item.id === values.componentId);
  const part = (hierarchy ? component?.parts : machine?.parts)?.find(item => item.id === values.partId);
  const description = typeof values.description === 'string' ? values.description.trim() : '';
  if (!employee || !line || !machine || !part || !problem || (hierarchy && (!branch || !component)) || !description || description.length > 2000) {
    throw new Error('Complete every required field using the available selections and a description of at most 2,000 characters.');
  }
  const { startDate = '', endDate = '' } = values;
  const duration = calculateDowntime(values.start, values.end, startDate, endDate);
  return {
    schemaVersion: hierarchy ? '2.0' : '1.0', reportId: reportId(), createdAt: new Date().toISOString(), mode: 'local-demo',
    employee: { id: employee.id, name: employee.name },
    line: { id: line.id, name: line.name },
    machine: { id: machine.id, name: machine.name },
    problem: { id: problem.id, name: problem.name },
    ...(hierarchy ? {component: {id: component.id, name: component.name}} : {}),
    part: { id: part.id, name: part.name },
    downtime: { start: values.start, end: values.end, startDate, endDate, ...duration }, description
  };
}

export async function submitReport(report) {
  if (report?.mode !== 'local-demo' || !['1.0', '2.0'].includes(report.schemaVersion)) throw new Error('Only local demo reports are supported.');
  return { status: 'simulated', transport: 'none', report: structuredClone(report) };
}
