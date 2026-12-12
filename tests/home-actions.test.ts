import { personalTasks } from '../src/features/home/actions';
import type { Task } from '../src/features/club-tools/api';

const task: Task = {
  id: '10000000-0000-4000-8000-000000000021',
  title: 'Owned',
  mine: true,
  completed_at: null,
  due_at: '2030-10-01T10:00:00Z',
  cancelled: false,
  assignee: 'Alex',
  description: '',
  overdue: false,
  can_manage: false,
};
test('the authorized lookahead is eligible even after 20 unrelated rows', () => {
  const input = [
    ...Array.from({ length: 20 }, () => ({ ...task, mine: false })),
    task,
  ];
  expect(personalTasks(input).map((row) => row.href.params?.id)).toEqual([
    task.id,
  ]);
  expect(input).toHaveLength(21);
});
test('exclude closed, cancelled and unrelated tasks before sorting and clipping', () => {
  const rows = personalTasks([
    { ...task, completed_at: task.due_at },
    { ...task, cancelled: true },
    { ...task, mine: false },
    ...[4, 2, 3, 1].map((day) => ({
      ...task,
      title: String(day),
      due_at: '2030-10-0' + day + 'T00:00:00Z',
    })),
  ]);
  expect(rows.map((row) => row.title)).toEqual(['1', '2', '3']);
});
