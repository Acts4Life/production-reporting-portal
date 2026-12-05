// Explicit pilot integration. Never imported by the static entry point.
export async function submitPilotReport(report) {
  const response = await fetch('./api/reports', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...report, mode: 'server-pilot' })
  });
  const receipt = await response.json();
  if (!response.ok || receipt.status !== 'saved') throw new Error(receipt.error || 'Your report could not be saved. Please retry.');
  return receipt;
}
