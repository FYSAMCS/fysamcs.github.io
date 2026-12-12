import { routeHref } from '../../navigation/routes';
import type { Task } from '../club-tools/api';
import type { IconName } from '../../components/icon';

export type HomeAction = {
  key: string;
  title: string;
  label: string;
  icon: IconName;
  at: string;
  group?: string | null;
  href: ReturnType<typeof routeHref>;
};

export function taskAction(task: Task): HomeAction {
  return {
    key: 'task' + task.id,
    title: task.title,
    label: 'Open committee task',
    at: task.due_at,
    icon: 'book',
    href: routeHref('club-tools', { section: 'tasks', id: task.id }),
  };
}

export function orderActions(rows: HomeAction[]) {
  return [...rows].sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at) || a.key.localeCompare(b.key),
  );
}

// v2_board returns one authorized page plus a lookahead row. Keep that
// lookahead in the preview. Only the complete board handles pagination.
export function personalTasks(items: Task[]) {
  return orderActions(
    items
      .filter((item) => item.mine && !item.completed_at && !item.cancelled)
      .map(taskAction),
  ).slice(0, 3);
}
