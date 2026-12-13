const years = ['一', '二', '三'];
export function parseClass(value: string) {
  const match = value
    .trim()
    .toUpperCase()
    .replace(/\s/g, '')
    .replace(
      /^(初|高)([一二三])/,
      (_, stage: string, n: string) =>
        (stage === '初' ? 'J' : 'S') + (years.indexOf(n) + 1),
    )
    .replace('理', 'S')
    .replace('文商', 'AC')
    .match(/^([JS][123])(S|AC)?(0?[1-9]|1[0-5])$/);
  if (!match) return;
  const [, year, stream = '', num] = match;
  if (
    !year ||
    year.startsWith('S') !== !!stream ||
    (stream === 'S' && Number(num) > 4)
  )
    return;
  const number = String(Number(num));
  return {
    year,
    stream,
    number,
    code: year + stream + (stream ? number : number.padStart(2, '0')),
    zh:
      (stream ? '高' : '初') +
      years[Number(year[1]) - 1] +
      (stream === 'S' ? '理' : stream ? '文商' : '') +
      number,
  };
}
export function classLabel(value: string, language: string) {
  const c = parseClass(value);
  return c ? (language === 'zh' ? c.zh : c.code) : value;
}
