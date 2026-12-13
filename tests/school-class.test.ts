import { parseClass, classLabel } from '../src/lib/school-class';
test('classes roundtrip in both languages', () => {
  for (const [code, zh] of Object.entries({
    J103: '初一3',
    J201: '初二1',
    J314: '初三14',
    S1S3: '高一理3',
    S2AC12: '高二文商12',
    S2AC6: '高二文商6',
  })) {
    expect(parseClass(zh)?.code).toBe(code);
    expect(classLabel(code, 'zh')).toBe(zh);
  }
  for (const raw of ['J100', 'S2', 'S2S5', 'J1S1', 'S116', 'S1AC16', 'J316'])
    expect(parseClass(raw)).toBeUndefined();
});
