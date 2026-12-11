export const dateInput = (date: string) =>
  new Date(new Date(date).getTime() + 8 * 3600000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
export function parseDate(input: string) {
  const local = input.trim();
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(local))
    throw Error('Enter a Malaysia time as YYYY-MM-DD HH:mm.');
  const d = new Date(local.replace(' ', 'T') + ':00+08:00');
  if (!Number.isFinite(d.getTime()) || dateInput(d.toISOString()) !== local)
    throw Error('Enter a valid Malaysia date and time.');
  return d.toISOString();
}
