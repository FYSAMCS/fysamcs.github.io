import type { Roll, Mark } from './api';
import { dateInput } from '../../lib/malaysia-time';
import { classLabel } from '../../lib/school-class';
export type Scope = { id: string | null; name: string };
export type Cell = Roll & { student: string; revision: number };
export type Column = {
  id: string;
  title: string;
  opened: string;
  live: boolean;
  submitted: boolean;
  version: string;
  roster: Cell[];
};
export type Person = { profile: Cell; cells: Map<string, Cell> };
export const roles = [
  'president',
  'vice_president',
  'teach',
  'leader',
  'positioned',
  'member',
];
export const marks: Mark[] = ['Present', 'Late', 'Absent', 'Waiting'];
export function roleName(role: string, zh: boolean) {
  return (
    (zh
      ? ['会长', '副会长', '研教', '组长', '职位成员', '成员']
      : [
          'President',
          'Vice President',
          'Teach',
          'Group leader',
          'Positioned member',
          'Member',
        ])[roles.indexOf(role)] ?? ''
  );
}
export function statusName(mark: Mark, zh: boolean) {
  return (
    zh
      ? ['出席', '迟到', '缺席', '待签到']
      : ['Present', 'Late', 'Absent', 'Pending']
  )[marks.indexOf(mark)]!;
}
export function columnName(c: Column) {
  return dateInput(c.opened) + ' · ' + c.title;
}
export function buildRows(columns: Column[]) {
  const people = new Map<string, Person>();
  for (const col of columns)
    for (const cell of col.roster) {
      let person = people.get(cell.student);
      if (!person) {
        person = { profile: cell, cells: new Map() };
        people.set(cell.student, person);
      }
      person.cells.set(col.id, cell);
    }
  return [...people.values()].sort(
    ({ profile: a }, { profile: b }) =>
      roles.indexOf(a.role!) - roles.indexOf(b.role!) ||
      (a.sid ?? '').localeCompare(b.sid ?? '') ||
      a.en.localeCompare(b.en) ||
      a.student.localeCompare(b.student),
  );
}
export function matches(
  person: Person,
  query: string,
  mark: string,
  role: string,
  session?: string,
) {
  const q = query.toLowerCase().trim();
  const cells = session
    ? [person.cells.get(session)]
    : [...person.cells.values()];
  return cells.some(
    (r) =>
      !!r &&
      (!role || r.role === role) &&
      (!mark || r.status === mark) &&
      (!q ||
        [
          r.zh,
          r.en,
          r.sid,
          r.school,
          classLabel(r.school ?? '', 'zh'),
          r.positions,
          roleName(r.role!, true),
          roleName(r.role!, false),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q)),
  );
}
export function exportTable(columns: Column[], zh: boolean) {
  const header = [
    ...(zh ? ['姓名', '学号', '班级'] : ['Name', 'Student ID', 'Class']),
    ...columns.map((c) =>
      columns.length === 1 ? (zh ? '状态' : 'Status') : columnName(c),
    ),
  ];
  return [
    header,
    ...buildRows(columns).map(({ profile: r, cells }) => [
      zh ? r.zh : r.en,
      r.sid ?? '',
      classLabel(r.school ?? '', zh ? 'zh' : 'en'),
      ...columns.map((c) => {
        const cell = cells.get(c.id);
        return cell ? statusName(cell.status, zh) : 'N/A';
      }),
    ]),
  ];
}
