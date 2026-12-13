import { strToU8, zipSync } from 'fflate';
import { marks, statusName } from './register-model';
export function csv(table: string[][]) {
  return (
    '\uFEFF' +
    table
      .map((row) =>
        row
          .map((raw, i) => {
            const value = /^\s*[=+@-]|^[\t\r\n]/.test(raw)
              ? "'" + raw
              : i === 1 && /^0\d+$/.test(raw)
                ? '\t' + raw
                : raw;
            return '"' + value.replaceAll('"', '""') + '"';
          })
          .join(','),
      )
      .join('\r\n')
  );
}
function col(n: number): string {
  return (
    (n >= 26 ? col(Math.floor(n / 26) - 1) : '') +
    String.fromCharCode(65 + (n % 26))
  );
}
function xml(text: string) {
  return text
    .replace(/[^\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}\t\n\r]/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
// Inline strings preserve leading zeros and keep names and titles out of formula cells.
export function workbook(table: string[][], zh: boolean) {
  const labels = marks.slice(0, 3).map((m) => statusName(m, zh));
  const width = table[0]!.length,
    last = col(width - 1);
  const totals = labels.map((label) => [
    label,
    '',
    '',
    ...table[0]!
      .slice(3)
      .map((_, j) =>
        String(table.slice(1).filter((row) => row[j + 3] === label).length),
      ),
  ]);
  const data = [...table, [], ...totals]
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '">' +
        row
          .map((value, j) => {
            const style =
              i === 0
                ? 1
                : j < 3
                  ? 0
                  : labels.indexOf(value) + 1
                    ? labels.indexOf(value) + 2
                    : 0;
            return `<c r="${col(j)}${i + 1}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
          })
          .join('') +
        '</row>',
    )
    .join('');
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const links = (items: string[][]) =>
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    items
      .map(
        ([kind, target], i) =>
          `<Relationship Id="rId${i + 1}" Type="${rel}/${kind}" Target="${target}"/>`,
      )
      .join('') +
    '</Relationships>';
  const colors = ['10132E', '087F7A', '135E39', '934700', 'B12A3E'];
  const files = {
    '_rels/.rels': links([['officeDocument', 'xl/workbook.xml']]),
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${['workbook', 'styles', 'worksheets/sheet1'].map((file, i) => `<Override PartName="/xl/${file}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${['sheet.main', 'styles', 'worksheet'][i]}+xml"/>`).join('')}</Types>`,
    'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Attendance" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': links([
      ['worksheet', 'worksheets/sheet1.xml'],
      ['styles', 'styles.xml'],
    ]),
    'xl/styles.xml': `<styleSheet xmlns="${ns}"><fonts count="5">${colors.map((c, i) => `<font>${i ? '<b/>' : ''}<sz val="11"/><color rgb="FF${c}"/><name val="Calibri"/></font>`).join('')}</fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">${colors.map((_, i) => `<xf numFmtId="0" fontId="${i}" fillId="0" borderId="0" xfId="0" applyFont="1"/>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane xSplit="3" ySplit="1" topLeftCell="D2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="3" width="16" customWidth="1"/><col min="4" max="${width}" width="35" customWidth="1"/></cols><sheetData>${data}</sheetData><autoFilter ref="A1:${last}${table.length}"/></worksheet>`,
  };
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([key, value]) => [key, strToU8(value)]),
    ),
    { level: 3 },
  );
}
