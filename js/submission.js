// The single integration boundary. No network, browser storage, or live endpoints.
export function calculateDowntime(start, end) {
  const valid = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(value);
  if (!valid(start) || !valid(end)) throw new Error('Select valid times in 15-minute increments.');
  const minutes = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const startMinutes = minutes(start), endMinutes = minutes(end);
  const durationMinutes = (endMinutes - startMinutes + 1440) % 1440;
  return { durationMinutes, durationHours: durationMinutes / 60, crossesMidnight: endMinutes < startMinutes };
}

export function buildReport(values, config) {
  const employee = config.employees.find(item => item.id === values.employeeId);
  const line = config.lines.find(item => item.id === values.lineId);
  const machine = line?.machines.find(item => item.id === values.machineId);
  const part = machine?.parts.find(item => item.id === values.partId);
  const problem = config.problems.find(item => item.id === values.problemId);
  const description = typeof values.description === 'string' ? values.description.trim() : '';
  if (!employee || !line || !machine || !part || !problem || !description || description.length > 2000) {
    throw new Error('Complete every required field using the available demo selections.');
  }
  const duration = calculateDowntime(values.start, values.end);
  return {
    schemaVersion: '1.0',
    reportId: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    mode: 'local-demo',
    employee: { id: employee.id, name: employee.name },
    line: { id: line.id, name: line.name },
    machine: { id: machine.id, name: machine.name },
    part: { id: part.id, name: part.name },
    problem: { id: problem.id, name: problem.name },
    downtime: { start: values.start, end: values.end, ...duration },
    description
  };
}

export async function submitReport(report) {
  if (report.mode !== 'local-demo' || report.schemaVersion !== '1.0') throw new Error('Only local demo reports are supported.');
  // Return a copy to simulate a receipt. Reloading or starting again discards it.
  return { status: 'simulated', transport: 'none', report: structuredClone(report) };
}
