import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Card,
  Body,
  Heading,
  NavigationRow,
  RowList,
  ListItem,
} from '../../components/ui';
import { MonthCalendar } from '../../components/month-calendar';
import { routeHref } from '../../navigation/routes';
import { useTheme } from '../../theme/provider';
import { useLanguage } from '../../locales/provider';
import { client } from '../../lib/supabase';
import type { Identity } from '../identity';
import { ClassScope, useClassGroups, useEvents } from '../class-scope';
import { useAnnouncements } from '../announcements';
import { attendance, useAttendanceRead } from '../attendance/api';
import { useToolBoard } from '../club-tools/api';
import { FetchState } from '../../components/form-controls';
import { useFocusedQuery } from '../focused-query';
import { taskAction, orderActions, type HomeAction } from './actions';

const maxPreview = 4;

function Queue({
  title,
  rows,
  empty,
  delay,
  error,
  retry,
  updating,
  children,
}: {
  title: string;
  rows?: HomeAction[];
  empty: string;
  delay?: number;
  error?: string;
  updating?: boolean;
  retry: () => void;
  children?: React.ReactNode;
}) {
  const { t, dueLabel } = useLanguage();
  return (
    <Card delay={delay}>
      <Heading>{t(title)}</Heading>
      {error || !rows ? <FetchState error={error} retry={retry} /> : null}
      {updating && rows && <Body>{t('Updating…')}</Body>}
      {rows?.length ? (
        <RowList>
          {rows.slice(0, maxPreview).map((row) => (
            <ListItem key={row.key}>
              <NavigationRow
                title={row.title}
                action={t(row.label)}
                icon={row.icon}
                subtitle={[row.group, dueLabel(row.at)]
                  .filter(Boolean)
                  .join(' · ')}
                href={row.href}
              />
            </ListItem>
          ))}
        </RowList>
      ) : rows && !error ? (
        <Body>{t(empty)}</Body>
      ) : null}
      {children}
    </Card>
  );
}

function Reviews() {
  const { t } = useLanguage();
  const applications = useFocusedQuery(
    useCallback(async (signal: AbortSignal) => {
      const { data, error } = await client()
        .from('membership_applications')
        .select('id')
        .eq('status', 'pending')
        .limit(1)
        .abortSignal(signal);
      if (error) throw error;
      return Boolean(data?.length);
    }, []),
  );
  return (
    <Card>
      <Heading>{t('Membership review')}</Heading>
      {applications.data === undefined ? (
        <FetchState error={applications.error} retry={applications.refresh} />
      ) : (
        <Body>
          {t(
            applications.data
              ? 'Applications are waiting for review.'
              : 'No pending membership applications.',
          )}
        </Body>
      )}
      <NavigationRow
        icon="shield"
        title={t('Review membership applications')}
        onPress={() => router.push('/administration')}
      />
    </Card>
  );
}

function ClubActions() {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const tasks = useToolBoard('tasks');
  const checkIn = useAttendanceRead(
    useCallback(() => attendance('attendance_list'), []),
    30000,
  );
  const myTasks = tasks.data?.items
    .slice(0, 20)
    .filter((item) => item.mine && !item.completed_at && !item.cancelled);
  const checkIns = checkIn.data
    ?.filter((item) => item.personal === 'Waiting')
    .map((item): HomeAction => ({
      key: 'check-in' + item.id,
      title: item.title,
      icon: 'attendance',
      label: 'Check in',
      at: item.ends,
      group: item.group_name,
      href: routeHref('attendance-session', { id: item.id }),
    }));
  return (
    <>
      <Queue
        title="Attendance check-in"
        rows={checkIns && orderActions(checkIns)}
        error={checkIn.error}
        retry={checkIn.refresh}
        delay={0}
        empty="No check-in open."
      >
        <NavigationRow
          icon="attendance"
          title={t('Attendance')}
          href={routeHref('attendance')}
        />
      </Queue>
      <Queue
        title="Committee tasks"
        rows={myTasks && orderActions(myTasks.map(taskAction))}
        error={tasks.error}
        retry={tasks.refresh}
        delay={theme.motion.stagger}
        empty="No open personal tasks in this preview."
      >
        <NavigationRow
          icon="book"
          title={t('Committee tasks')}
          href={routeHref('club-tools', { section: 'tasks' })}
        />
      </Queue>
      {tasks.data?.manage && (
        <Card>
          <Heading>{t('Committee management')}</Heading>
          <NavigationRow
            icon="book"
            title={t('Manage committee tasks')}
            href={routeHref('club-tools', { section: 'tasks' })}
          />
          <NavigationRow
            icon="announcement"
            title={t('Polls & surveys')}
            href={routeHref('club-tools', { section: 'polls' })}
          />
        </Card>
      )}
    </>
  );
}

export function Today({ identity }: { identity: Identity }) {
  const { t, dueLabel } = useLanguage();
  const { theme } = useTheme();
  const [scope, setScope] = useState('all');
  const groups = useClassGroups(identity.role === 'super_admin');
  const announcements = useAnnouncements(0, true, scope);
  const events = useEvents(scope);
  const upcoming = events.data?.filter((event) => !event.cancelled).slice(0, 3);
  return (
    <>
      <ClassScope value={scope} change={setScope} groups={groups.data} />
      {identity.role !== 'member' && <Reviews />}
      <ClubActions />
      <Card delay={theme.motion.stagger * 2}>
        <Heading>{t('Announcements')}</Heading>
        {!announcements.data ? (
          <FetchState
            error={announcements.error}
            retry={announcements.refresh}
          />
        ) : announcements.data.items.length ? (
          announcements.data.items.map((item) => (
            <NavigationRow
              key={item.id}
              icon="announcement"
              title={item.title}
              href={routeHref('announcements', { id: item.id, scope })}
            />
          ))
        ) : (
          <Body>{t('No announcements yet.')}</Body>
        )}
        <NavigationRow
          icon="announcement"
          title={t('Club announcements')}
          href={routeHref('announcements', { scope })}
        />
      </Card>
      <Card delay={theme.motion.stagger * 3}>
        <Heading>{t('Upcoming agenda')}</Heading>
        {!events.data ? (
          <FetchState error={events.error} retry={events.refresh} />
        ) : upcoming?.length ? (
          upcoming.map((event) => (
            <Body key={event.id}>
              {event.title} · {dueLabel(event.starts_at)}
            </Body>
          ))
        ) : (
          <Body>{t('No upcoming events.')}</Body>
        )}
        <NavigationRow
          icon="book"
          title={t('Resources')}
          href={routeHref('resources')}
        />
        <NavigationRow
          icon="calendar"
          title={t('Your club calendar')}
          href={routeHref('events', { scope })}
        />
      </Card>
      <MonthCalendar scope={scope} />
    </>
  );
}
