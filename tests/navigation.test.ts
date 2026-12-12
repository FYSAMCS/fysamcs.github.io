import { routeTitle } from '../src/navigation/routes';
import {
  routeForPath,
  routes,
  safeParams,
  signInHref,
  signinDestination,
  type RouteId,
} from '../src/navigation/routes';

const id = '11111111-2222-3333-4444-555555555555';

test('each static route has a unique path, a registered fallback and trailing-slash support', () => {
  const paths = new Set();
  for (const [id, entry] of Object.entries(routes)) {
    expect(paths.has(entry.pathname)).toBe(false);
    paths.add(entry.pathname);
    expect(routeForPath(entry.pathname)).toBe(id);
    if (entry.pathname !== '/')
      expect(routeForPath(entry.pathname + '/')).toBe(id);
    expect(routeForPath(entry.fallback)).toBeDefined();
  }
});

test.each([
  ['attendance-session', { id }],
  ['attendance-new', { id }],
  ['event-editor', { id, mode: '2026-12-03' }],
  ['resources', { id }],
  ['club-admin', { section: 'audit' }],
  ['club-admin', { section: 'invites', filter: 'available' }],
  ['groups', { view: 'manage', scope: id }],
  ['club-tools', { section: 'privacy' }],
  ['members', {}],
  ['settings', {}],
  ['administration', { page: '1' }],
  ['calendar', {}],
])(
  'login resumes the registered %s route with its supported parameters',
  (next, params) => {
    const route = next as RouteId;
    expect(signinDestination(signInHref(route, params).params)).toEqual({
      pathname: routes[route].pathname,
      params,
    });
  },
);

test('continuations accept only registered internal paths and never forward private list values', () => {
  for (const next of [
    'https://example.test/settings',
    '//settings',
    'sign-in',
    'recover',
    ['settings'],
    '__proto__',
  ]) {
    expect(signinDestination({ next })).toEqual({ pathname: '/', params: {} });
  }
  expect(signinDestination({ next: '/settings/' }).pathname).toBe('/settings');
  expect(
    safeParams('events', {
      scope: id,
      page: '-1',
      search: 'student name',
      name: 'student name',
      code: '123456',
    }),
  ).toEqual({ scope: id });
  expect(
    signinDestination({ next: 'assignment', id, mode: 'receipt' }),
  ).toEqual({
    pathname: '/learning',
    params: {},
  });
  expect(
    signinDestination({ next: 'event-editor', mode: '2026-02-30', id }).params,
  ).toEqual({ id });
  expect(
    signinDestination({ next: 'club-tools', section: 'unknown' }).params,
  ).toEqual({});
});

test('uses task labels without interpolating personal route data', () => {
  expect(routeTitle('/recover/', {})).toBe('Reset password');
  expect(routeTitle('/club-tools', { section: 'tasks' })).toBe(
    'Committee tasks',
  );
  expect(routeTitle('/resources', { q: 'private search' })).toBe('Resources');
  expect(routeTitle('/unknown', {})).toBe('Page not found');
});
