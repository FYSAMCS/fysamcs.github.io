import { View } from 'react-native';
import { useContentWidth } from './layouts/layout-context';
import { Access } from '../features/access';
import type { Identity } from '../features/identity';
import { useLanguage } from '../locales/provider';
import { returnToSource } from '../navigation/history';
import { routeHref, routes, type RouteId } from '../navigation/routes';
import { Button, Card, NavigationRow, Screen, SectionTitle } from './ui';
import type { ReactNode } from 'react';

type Item =
  RouteId | { id: RouteId; section?: string; view?: string; title: string };
const reviews = {
  id: 'administration',
  section: '',
  title: 'Administration',
} as const;
const groupMaintenance = {
  id: 'groups',
  view: 'manage',
  title: 'Group maintenance',
} as const;

function clubTool(section: string, title: string): Item {
  return { id: 'club-tools', section, title };
}

function IndexLinks({ items }: { items: readonly Item[] }) {
  const { t } = useLanguage();
  return items.map((item) => {
    const id = typeof item === 'string' ? item : item.id;
    const section = typeof item === 'string' ? undefined : item.section;
    const title = typeof item === 'string' ? routes[id].title : item.title;
    return (
      <NavigationRow
        key={typeof item === 'string' ? id : [id, section, item.view].join('/')}
        icon={routes[id].icon}
        title={t(title)}
        href={routeHref(id, {
          section,
          view: typeof item === 'string' ? undefined : item.view,
        })}
      />
    );
  });
}

const learning = ['resources'] as const;
const community = [
  'groups',
  'members',
  'announcements',
  'calendar',
  'events',
  clubTool('polls', 'Polls & surveys'),
  clubTool('tasks', 'Committee tasks'),
] as const;
const account = [
  'profile',
  'settings',
  clubTool('privacy', 'Privacy requests'),
] as const;

const activeMember = (user: Identity) =>
  user.member && user.profile.status === 'active';

export function CompatibilityIndex({ identity }: { identity: Identity }) {
  const { t } = useLanguage();
  const split = useContentWidth() >= 800;
  const member = activeMember(identity);
  const links: Item[] = member
    ? [
        ...learning,
        { id: 'attendance', view: 'now', title: 'Open now' },
        { id: 'attendance', view: 'past', title: 'Session history' },
        ...community,
      ]
    : [];
  const management: Item[] =
    member && identity.role !== 'member'
      ? [
          reviews,
          ...(identity.role === 'super_admin'
            ? ['club-admin' as const, groupMaintenance]
            : []),
        ]
      : [];
  return (
    <View style={{ flexDirection: split ? 'row' : 'column', gap: 24 }}>
      {member && (
        <View style={{ flex: split ? 1 : undefined, gap: 8 }}>
          <SectionTitle icon="members">{t('Club')}</SectionTitle>
          <IndexLinks items={links} />
        </View>
      )}
      <View style={{ flex: split ? 1 : undefined, gap: 8 }}>
        <SectionTitle icon="user">{t('Personal')}</SectionTitle>
        <IndexLinks
          items={
            member
              ? [...account, clubTool('rewards', 'Points & badges')]
              : account
          }
        />
        {management.length > 0 && (
          <>
            <SectionTitle icon="shield">{t('Management')}</SectionTitle>
            <IndexLinks items={management} />
          </>
        )}
      </View>
    </View>
  );
}

export function WorkspaceIndex({
  id,
  children,
}: {
  id: 'learning' | 'community' | 'management' | 'calendar';
  children?: ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <Screen
      layout={id === 'management' ? 'administration' : 'dashboard'}
      title={t(routes[id].title)}
    >
      <Access route={id}>
        {(identity) => (
          <>
            {id === 'calendar' && children}
            <Card>
              <IndexLinks
                items={
                  id === 'learning'
                    ? learning
                    : id === 'community'
                      ? community
                      : id === 'calendar'
                        ? ['events']
                        : identity.role === 'super_admin'
                          ? ['administration', 'club-admin', groupMaintenance]
                          : ['administration']
                }
              />
            </Card>
          </>
        )}
      </Access>
      <Button
        title={t('Back')}
        variant="ghost"
        onPress={() => returnToSource(id)}
      />
    </Screen>
  );
}
