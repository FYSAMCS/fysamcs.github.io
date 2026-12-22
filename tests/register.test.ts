import { unzipSync, strFromU8 } from 'fflate';
import { csv, workbook } from '../src/features/attendance/export';
import {
  buildRows,
  exportTable,
  matches,
  type Column,
} from '../src/features/attendance/register-model';
test('safe bilingual downloads and leading zeros', () => {
  const table = [
    ['姓名', '学号', '班级', '状态'],
    ['=1+1', '001', '初二3', '出席'],
  ];
  expect(csv(table)).toContain('"' + "'" + '=1+1","\t001"');
  const xml = strFromU8(
    unzipSync(workbook(table, true))['xl/worksheets/sheet1.xml']!,
  );
  expect(xml).toContain('001');
  expect(xml).toContain('初二3');
  expect(xml).toContain('D2');
  expect(xml).not.toContain('<f>');
});
test('500 people across 100 sessions, changed classes and missing dates', () => {
  const cols: Column[] = Array.from({ length: 100 }, (_, n) => ({
    id: String(n),
    title: 'Meeting',
    opened: '2026-12-01T10:00:00Z',
    live: false,
    submitted: true,
    version: '1',
    roster: Array.from({ length: n === 99 ? 499 : 500 }, (_, i) => ({
      student: String(i),
      role: 'member',
      sid: String(i).padStart(4, '0'),
      revision: 0,
      en: 'Name',
      zh: '姓名',
      school: n ? 'S2AC1' : 'J103',
      status: 'Present' as const,
    })),
  }));
  const rows = buildRows(cols);
  expect(rows.length).toBe(500);
  expect(matches(rows[0]!, '文商1', 'Present', '')).toBe(true);
  expect(matches(rows[0]!, '文商1', 'Present', '', '0')).toBe(false);
  expect(matches(rows[0]!, '文商1', 'Present', '', '1')).toBe(true);
  expect(matches(rows[499]!, '', 'Present', '', '99')).toBe(false);
  const table = exportTable(cols, true);
  expect(table[1]![2]).toBe('初一3');
  expect(table[500]![102]).toBe('N/A');
  expect(workbook(table, true).length).toBeGreaterThan(10000);
});
