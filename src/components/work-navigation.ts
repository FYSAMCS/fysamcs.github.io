import { routes, type RouteId } from '../navigation/routes';

// Shared order for the phone tabs, tablet rail and desktop sidebar.
export const workNavigation = (
  [
    'home',
    'learning',
    'attendance',
    'groups',
    'more',
  ] as const satisfies RouteId[]
).map((id) => ({
  id,
  name: id === 'home' ? 'index' : id,
  href: routes[id].pathname,
  title: routes[id].title,
  icon: routes[id].icon,
}));
