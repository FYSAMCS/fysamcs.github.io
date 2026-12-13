type Session = {
  id: string;
  title: string;
  opened: string;
  live: boolean;
  submitted: boolean;
  roster: {
    en: string;
    zh: string;
    sid: string | null;
    school: string | null;
    status: string;
  }[];
};
// A dedicated tab per immutable official session. The server supplies all cell values.
export function sheetUpdate(session: Session, existingId?: number) {
  if (
    session.live ||
    !session.submitted ||
    session.roster.some(
      (r) => !['Present', 'Absent', 'Late'].includes(r.status),
    )
  )
    throw Error('Not finalized');
  const title = 'MicroHub-' + session.id;
  const sheetId =
    existingId ?? crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1;
  const rows = [
    [session.title, session.opened],
    ['Name', 'Student ID', 'Class', 'Status'],
    ...session.roster.map((r) => [
      [...new Set([r.en, r.zh])].filter(Boolean).join(' / '),
      r.sid ?? '',
      r.school ?? '',
      r.status,
    ]),
  ].map((row) => ({
    values: row.map((stringValue) => ({ userEnteredValue: { stringValue } })),
  }));
  return {
    requests: [
      ...(existingId === undefined
        ? [
            {
              addSheet: {
                properties: {
                  sheetId,
                  title,
                  gridProperties: {
                    frozenRowCount: 2,
                    columnCount: 4,
                    rowCount: Math.max(100, rows.length),
                  },
                },
              },
            },
          ]
        : []),
      {
        updateCells: {
          start: { sheetId, rowIndex: 0, columnIndex: 0 },
          rows,
          fields: 'userEnteredValue',
        },
      },
    ],
  };
}
