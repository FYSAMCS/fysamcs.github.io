import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryContext } from '../src/features/identity';
import { QueryCoordinator } from '../src/features/query/coordinator';
import Home from '../app/(tabs)/index';
import More from '../app/(tabs)/more';
import { useIdentity, type Identity } from '../src/features/identity';
import { useSession } from '../src/features/session';
import { PlannedModule } from '../src/components/planned-module';
import { client } from '../src/lib/supabase';
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useFocusEffect: (cb: () => void) =>
    jest.requireActual('react').useEffect(cb, [cb]),
  Redirect: () => null,
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView:
    jest.requireActual<typeof import('react-native')>('react-native').View,
}));
jest.mock('../src/features/identity', () => ({
  ...jest.requireActual('../src/features/identity'),
  useIdentity: jest.fn(),
}));
jest.mock('../src/features/session');
jest.mock('../src/lib/supabase', () => ({ client: jest.fn() }));
const member: Identity = {
  profile: {
    id: 'user',
    student_id: '000001',
    display_name: 'Alex Tan',
    class_name: 'S2',
    status: 'active',
  },
  role: 'member',
  member: true,
  clubName: 'School Club',
  application: 'approved',
};
function identity(value: Identity) {
  jest.mocked(useIdentity).mockReturnValue({
    identity: value,
    loading: false,
    error: null,
    reload: jest.fn(),
  });
}
function requestOf<T>(value: T) {
  const response = Promise.resolve(value);
  return Object.assign(response, { abortSignal: () => response });
}
beforeEach(() => {
  jest.mocked(client).mockReturnValue({
    rpc: jest.fn((name: string) =>
      requestOf({
        data:
          name === 'announcement_feed'
            ? {
                items: [
                  {
                    id: 'post',
                    title: 'Group practice',
                    body: null,
                    group_name: 'Falcons',
                    published_at: '2026-11-21T00:00:00Z',
                  },
                ],
                groups: [],
                can_publish_club: false,
              }
            : name === 'v2_board'
              ? { items: [], manage: false }
              : [],
        error: null,
      }),
    ),
  } as unknown as ReturnType<typeof client>);
  identity(member);
  jest.mocked(useSession).mockReturnValue({
    session: { user: { id: 'user' } } as never,
    generation: 0,
    loading: false,
    error: null,
    recovery: false,
    setRecovery: jest.fn(),
    retry: jest.fn(),
  });
});
test('member home shows actual identity and a confirmed empty queue without management actions', async () => {
  await render(
    <QueryContext.Provider value={new QueryCoordinator()}>
      <Home />
    </QueryContext.Provider>,
  );
  expect(screen.getByText('Welcome back, Alex Tan!')).toBeTruthy();
  expect(screen.getByText('S2')).toBeTruthy();
  expect(await screen.findByText('Group practice')).toBeTruthy();
  expect(screen.queryByText('56')).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'Review membership applications' }),
  ).toBeNull();
  expect(
    await screen.findByText('No open personal tasks in this preview.'),
  ).toBeTruthy();
  expect(
    screen.queryByRole('link', { name: 'Assignment workspace' }),
  ).toBeNull();
  expect(screen.queryByText('Teaching work')).toBeNull();
  expect(
    jest.mocked(client().rpc).mock.calls.map(([name]) => name),
  ).not.toEqual(expect.arrayContaining(['daily_list']));
  expect(
    jest
      .mocked(client().rpc)
      .mock.calls.some(([name]) => /^(hw_|daily_due$)/.test(name)),
  ).toBe(false);
});
test('pending applicant retains status action and cannot see member dashboard', async () => {
  identity({ ...member, member: false, application: 'pending' });
  await render(
    <QueryContext.Provider value={new QueryCoordinator()}>
      <Home />
    </QueryContext.Provider>,
  );
  expect(
    screen.getByRole('button', { name: 'Check application status' }),
  ).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: 'Apply for membership' }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'Assignment workspace' }),
  ).toBeNull();
});
test('suspended account retains suspension message and no club cards', async () => {
  identity({ ...member, profile: { ...member.profile, status: 'suspended' } });
  await render(
    <QueryContext.Provider value={new QueryCoordinator()}>
      <Home />
    </QueryContext.Provider>,
  );
  expect(screen.getByRole('alert')).toHaveTextContent(/suspended/);
  expect(
    screen.queryByRole('button', { name: 'Assignment workspace' }),
  ).toBeNull();
});
test('application action still invokes the existing RPC', async () => {
  identity({ ...member, member: false, application: null });
  const rpc = jest.fn().mockResolvedValue({ error: null });
  jest
    .mocked(client)
    .mockReturnValue({ rpc } as unknown as ReturnType<typeof client>);
  await render(
    <QueryContext.Provider value={new QueryCoordinator()}>
      <Home />
    </QueryContext.Provider>,
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Apply for membership' }),
  );
  expect(rpc).toHaveBeenCalledWith('apply_for_membership');
});
test('More shows admin navigation only to an active administrator', async () => {
  const view = await render(<More />);
  expect(screen.queryByRole('link', { name: 'Administration' })).toBeNull();
  identity({ ...member, role: 'admin' });
  await view.rerender(<More />);
  expect(screen.getByRole('link', { name: 'Administration' })).toBeTruthy();
});
test('planned resource screen is gated and clearly states availability', async () => {
  const view = await render(<PlannedModule name="resources" />);
  expect(screen.getByText('Coming in V2')).toBeTruthy();
  identity({ ...member, member: false });
  await view.rerender(<PlannedModule name="resources" />);
  expect(
    screen.getByText('An approved club membership is required.'),
  ).toBeTruthy();
  expect(screen.queryByText('Coming in V2')).toBeNull();
});
