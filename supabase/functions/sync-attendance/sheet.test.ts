import { sheetUpdate } from './sheet.ts';
Deno.test('dedicated tab, literal values and safe resync', () => {
  const session = {
    id: 'example',
    title: '=1+2',
    opened: '2026',
    live: false,
    submitted: true,
    roster: [
      { en: 'Alice', zh: '艾', sid: '001', status: 'Present', school: 'J103' },
    ],
  };
  const first = sheetUpdate(session),
    retry = sheetUpdate(session, 0);
  if (
    first.requests.length !== 2 ||
    retry.requests.length !== 1 ||
    !JSON.stringify(first).includes('"stringValue":"=1+2"') ||
    !JSON.stringify(retry).includes('"sheetId":0')
  )
    throw Error('Unsafe update');
  for (const invalid of [
    { ...session, live: true },
    { ...session, submitted: false },
  ]) {
    let refused = false;
    try {
      sheetUpdate(invalid);
    } catch {
      refused = true;
    }
    if (!refused) throw Error('Unfinished session accepted');
  }
});
