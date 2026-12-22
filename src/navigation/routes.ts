export const clubSections = [
  'overview',
  'members',
  'invites',
  'positions',
  'club',
  'audit',
] as const;
export const clubOverviewFilters = [
  'eligible',
  'suspended',
  'available',
] as const;

const uuid = (value: string) =>
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const oneOf =
  (...values: string[]) =>
  (value: string) =>
    values.includes(value);
const scope = (value: string) =>
  oneOf('all', 'big', 'mine')(value) || uuid(value);
const page = (value: string) => /^(0|[1-9][0-9]{0,6})$/.test(value);
export const isCalendarDay = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
type AccessLevel =
  'public' | 'account' | 'member' | 'admin' | 'clubAdmin' | 'development';
type Workspace =
  | 'home'
  | 'learning'
  | 'attendance'
  | 'community'
  | 'management'
  | 'account'
  | 'tools'
  | 'auth';
type ParameterRules = Record<string, (value: string) => boolean>;

function route<Path extends string>(
  pathname: Path,
  workspace: Workspace,
  title: string,
  icon: import('../components/icon').IconName,
  access: AccessLevel,
  fallback: string = '/',
  params: ParameterRules = {},
  objectKey?: string,
) {
  return {
    pathname,
    workspace,
    title,
    icon,
    access,
    fallback,
    params,
    objectKey,
  };
}

export const routes = {
  home: route('/', 'home', 'Home', 'home', 'public'),
  'sign-in': route('/sign-in', 'auth', 'Sign in', 'user', 'public'),
  register: route(
    '/register',
    'auth',
    'Create a school account',
    'user',
    'public',
  ),
  recover: route('/recover', 'auth', 'Reset password', 'user', 'public'),
  learning: route('/learning', 'learning', 'Resources', 'book', 'member'),
  resources: route(
    '/resources',
    'learning',
    'Resources',
    'book',
    'member',
    '/learning',
    {
      id: uuid,
      page,
      view: oneOf('favorites'),
      q: (value: string) => value.length <= 120,
    },
  ),
  'resource-editor': route(
    '/resource-editor',
    'learning',
    'New resource',
    'book',
    'member',
    '/resources',
    { id: uuid, scope },
  ),
  attendance: route(
    '/attendance',
    'attendance',
    'Attendance',
    'attendance',
    'member',
    '/',
    {
      view: oneOf('now', 'past', 'sheet'),
      session: uuid,
      until: isCalendarDay,
      page,
      scope: uuid,
      day: isCalendarDay,
      mode: oneOf('official', 'test'),
    },
  ),
  'attendance-new': route(
    '/attendance-new',
    'attendance',
    'New attendance session',
    'attendance',
    'member',
    '/attendance',
    { id: uuid },
  ),
  'attendance-session': route(
    '/attendance-session',
    'attendance',
    'Attendance session',
    'attendance',
    'member',
    '/attendance',
    { id: uuid },
    'id',
  ),
  community: route('/community', 'community', 'Community', 'members', 'member'),
  calendar: route(
    '/calendar',
    'community',
    'Calendar',
    'calendar',
    'member',
    '/community',
    { scope, day: isCalendarDay, view: oneOf('month', 'week', 'agenda') },
  ),
  groups: route(
    '/groups',
    'community',
    'My group',
    'members',
    'member',
    '/community',
    { scope: uuid, view: oneOf('manage'), from: oneOf('manage') },
  ),
  members: route(
    '/members',
    'community',
    'Member directory',
    'members',
    'member',
    '/community',
  ),
  announcements: route(
    '/announcements',
    'community',
    'Announcements',
    'announcement',
    'member',
    '/community',
    { scope, page, id: uuid },
  ),
  'announcement-editor': route(
    '/announcement-editor',
    'community',
    'New announcement',
    'announcement',
    'member',
    '/announcements',
    { scope },
  ),
  events: route(
    '/events',
    'community',
    'Club events',
    'calendar',
    'member',
    '/calendar',
    { scope, day: isCalendarDay, page, id: uuid },
  ),
  'event-editor': route(
    '/event-editor',
    'community',
    'New event',
    'calendar',
    'member',
    '/events',
    { id: uuid, mode: isCalendarDay, scope },
  ),
  'club-tools': route(
    '/club-tools',
    'community',
    'Polls & surveys',
    'announcement',
    'account',
    '/community',
    { section: oneOf('polls', 'tasks', 'rewards', 'privacy'), id: uuid },
  ),
  management: route(
    '/management',
    'management',
    'Management',
    'shield',
    'admin',
  ),
  administration: route(
    '/administration',
    'management',
    'Review membership applications',
    'shield',
    'admin',
    '/management',
    { page },
  ),
  'club-admin': route(
    '/club-admin',
    'management',
    'Club administration',
    'shield',
    'clubAdmin',
    '/management',
    { section: oneOf(...clubSections), filter: oneOf(...clubOverviewFilters) },
  ),
  profile: route(
    '/profile',
    'account',
    'My profile',
    'user',
    'account',
    '/more',
  ),
  settings: route(
    '/settings',
    'account',
    'Settings',
    'settings',
    'account',
    '/more',
  ),
  more: route('/more', 'tools', 'All Tools', 'more', 'account'),
  'design-system': route(
    '/design-system',
    'tools',
    'Design system',
    'code',
    'development',
  ),
} as const;

export type RouteId = keyof typeof routes;
type RawParams = Record<string, unknown>;
type RouteHref = {
  pathname: (typeof routes)[RouteId]['pathname'];
  params: Partial<Record<string, string>>;
};

export function safeParams(id: RouteId, raw: RawParams) {
  const safe: Partial<Record<string, string>> = {};
  for (const [key, accepts] of Object.entries(routes[id].params)) {
    const value = raw[key];
    if (typeof value === 'string' && accepts(value)) safe[key] = value;
  }
  return safe;
}

export function routeHref(id: RouteId, raw: RawParams = {}): RouteHref {
  return { pathname: routes[id].pathname, params: safeParams(id, raw) };
}

function continuation(id: RouteId, raw: RawParams) {
  const entry = routes[id];
  const params = safeParams(id, raw);
  const missingObject = entry.objectKey && !params[entry.objectKey];
  const invalidLocator = ['id', 'copy'].some(
    (key) =>
      Object.hasOwn(entry.params, key) &&
      raw[key] !== undefined &&
      !params[key],
  );
  return missingObject || invalidLocator
    ? { id: routeForPath(entry.fallback) ?? 'home', params: {} }
    : { id, params };
}

export function signInHref(
  id: RouteId = 'home',
  raw: RawParams = {},
): RouteHref {
  const target = continuation(id, raw);
  return {
    pathname: '/sign-in',
    params: target.id === 'home' ? {} : { next: target.id, ...target.params },
  };
}

export const retiredRoutes = {
  homework: 'learning',
  submissions: 'learning',
  assignment: 'learning',
  'assignment-editor': 'learning',
  notifications: 'home',
} as const;

export function signinDestination(raw: RawParams): RouteHref {
  if (typeof raw.next !== 'string') return routeHref('home');
  // Old bookmarks used bare identifiers. Also accept app-relative paths.
  const next = raw.next.replace(/^\//, '').replace(/\/$/, '');
  if (Object.hasOwn(retiredRoutes, next))
    return routeHref(retiredRoutes[next as keyof typeof retiredRoutes]);
  if (!Object.hasOwn(routes, next)) return routeHref('home');
  const id = next as RouteId;
  const entry = routes[id];
  if (entry.access === 'public' || entry.access === 'development')
    return routeHref('home');
  const target = continuation(id, raw);
  return { pathname: routes[target.id].pathname, params: target.params };
}

export function routeForPath(pathname: string): RouteId | undefined {
  const path = pathname.replace(/\/$/, '') || '/';
  return (Object.keys(routes) as RouteId[]).find(
    (id) => routes[id].pathname === path,
  );
}

// Only trusted registry labels belong in browser history, never query text.
export function routeTitle(pathname: string, params: RawParams) {
  const id = routeForPath(pathname);
  if (!id) return 'Page not found';
  const { section, id: item } = safeParams(id, params);
  if (id === 'club-tools') {
    if (section === 'tasks') return 'Committee tasks';
    if (section === 'privacy') return 'Privacy requests';
    if (section === 'rewards') return 'Points & badges';
  }
  if (item) {
    if (id === 'resource-editor') return 'Edit resource';
    if (id === 'event-editor') return 'Edit event';
    if (id === 'resources') return 'Resource details';
    if (id === 'announcements') return 'Announcement details';
    if (id === 'events') return 'Event details';
  }
  return routes[id].title;
}
