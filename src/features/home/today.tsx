import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import {
  Body,
  Button,
  Heading,
  Loading,
  NavigationRow,
  RowList,
  ListItem,
} from '../../components/ui';
import { useContentWidth } from '../../components/layouts/layout-context';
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
import { personalTasks, orderActions, type HomeAction } from './actions';

function Reviews() {
  const { t } = useLanguage();
  const applications = useFocusedQuery(
    useCallback(async (signal: AbortSignal) => {
      const { data, count, error } = await client()
        .from('membership_applications')
        .select('id', { count: 'exact' })
        .eq('status', 'pending')
        .limit(1)
        .abortSignal(signal);
      if (error) throw error;
      return { count, waiting: Boolean(data?.length) };
    }, []),
  );
  const state = applications.data;
  return (
    <View>
      {!state && (
        <FetchState error={applications.error} retry={applications.refresh} />
      )}
      <NavigationRow
        icon="shield"
        title={t('Review membership applications')}
        subtitle={
          state &&
          (state.count != null
            ? t('Pending applications · {count}').replace(
                '{count}',
                String(state.count),
              )
            : t(
                state.waiting
                  ? 'Applications are waiting for review.'
                  : 'No pending membership applications.',
              ))
        }
        onPress={() => router.push('/administration')}
      />
    </View>
  );
}

function PrimaryAction({ action }: { action: HomeAction }) {
  const { theme } = useTheme();
  const { t, dueLabel } = useLanguage();
  const checkIn = action.icon === 'attendance';
  return (
    <View
      style={{
        padding: 24,
        gap: 12,
        backgroundColor: theme.color.subtle,
        borderRadius: theme.componentRadii.panel,
      }}
    >
      <Text
        style={{
          fontFamily: theme.font,
          fontSize: 16,
          fontWeight: '600',
          color: theme.color.primaryDark,
        }}
      >
        {t(checkIn ? 'Attendance open' : 'Next personal task')}
      </Text>
      <Heading>{action.title}</Heading>
      <Body>
        {[
          action.group,
          t(checkIn ? 'Check-in ends · {date}' : 'Due · {date}').replace(
            '{date}',
            dueLabel(action.at),
          ),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Body>
      <Button
        title={t(action.label)}
        icon={action.icon}
        fullWidth={useContentWidth() < 600}
        onPress={() => router.push(action.href)}
      />
    </View>
  );
}

function PersonalWork({ review }: { review: boolean }) {
  const { t, dueLabel } = useLanguage();
  const tasks = useToolBoard('tasks');
  const checkIn = useAttendanceRead(
    useCallback(() => attendance('attendance_list'), []),
    30000,
  );
  const mine = tasks.data && personalTasks(tasks.data.items);
  // The live RPC uses server time. Null personal status includes exempt staff.
  const sessions =
    checkIn.data &&
    orderActions(
      checkIn.data
        .filter((item) => item.personal === 'Waiting')
        .map((item): HomeAction => ({
          key: 'check-in' + item.id,
          title: item.title,
          icon: 'attendance',
          label: 'Open check-in',
          at: item.ends,
          group: item.group_name ?? t('Big class'),
          href: routeHref('attendance-session', { id: item.id }),
        })),
    );
  // Reserve the primary region until either queue is actionable. Keep the
  // other sections interactive and let a waiting check-in take precedence.
  if (
    !sessions?.length &&
    !mine?.length &&
    !tasks.error &&
    !checkIn.error &&
    (!sessions || !mine)
  )
    return (
      <View testID="personal-work" style={{ minHeight: 470 }}>
        <Loading />
      </View>
    );
  const lead = sessions?.[0] ?? mine?.[0];
  const remaining = [...(sessions ?? []), ...(mine ?? [])].filter(
    (action) => action !== lead,
  );
  const queueState = (
    error: string | undefined,
    retry: () => void,
    label: string,
  ) =>
    error ? (
      <FetchState error={error} retry={retry} />
    ) : (
      <View accessibilityLiveRegion="polite">
        <Body>{label}</Body>
      </View>
    );
  const idle = sessions?.length === 0 && mine?.length === 0;
  return (
    <View testID="personal-work" style={{ gap: 16 }}>
      {lead && <PrimaryAction action={lead} />}
      {!sessions
        ? queueState(checkIn.error, checkIn.refresh, t('Checking attendance…'))
        : !sessions.length && <Body>{t('No check-in open.')}</Body>}
      {idle && (
        <Button
          icon="book"
          title={t('Browse resources')}
          onPress={() => router.push('/resources')}
        />
      )}
      <Heading>{t('Personal tasks')}</Heading>
      {!mine
        ? queueState(tasks.error, tasks.refresh, t('Loading personal tasks…'))
        : !mine.length && (
            <Body>{t('No open personal tasks in this preview.')}</Body>
          )}
      {remaining.length > 0 && (
        <RowList>
          {remaining.slice(0, 3).map((action) => (
            <ListItem key={action.key}>
              <NavigationRow
                icon={action.icon}
                title={action.title}
                subtitle={[action.group, dueLabel(action.at)]
                  .filter(Boolean)
                  .join(' · ')}
                href={action.href}
              />
            </ListItem>
          ))}
        </RowList>
      )}
      <View>
        <NavigationRow
          icon="book"
          title={t(
            tasks.data?.manage ? 'Manage committee tasks' : 'Committee tasks',
          )}
          href={routeHref('club-tools', { section: 'tasks' })}
        />
        <NavigationRow
          icon="attendance"
          title={t('Attendance')}
          href={routeHref('attendance', { view: 'now' })}
        />
        {!idle && (
          <NavigationRow
            icon="book"
            title={t('Resources')}
            href={routeHref('resources')}
          />
        )}
        {review && <Reviews />}
        {tasks.data?.manage && (
          <NavigationRow
            icon="announcement"
            title={t('Polls & surveys')}
            href={routeHref('club-tools', { section: 'polls' })}
          />
        )}
      </View>
    </View>
  );
}

function Updates({ canChooseGroup }: { canChooseGroup: boolean }) {
  const { t, dueLabel } = useLanguage();
  const [scope, setScope] = useState('all');
  const groups = useClassGroups(canChooseGroup);
  const announcements = useAnnouncements(0, true, scope);
  const events = useEvents(scope, '', 0, true);
  const upcoming = events.data?.filter((event) => !event.cancelled).slice(0, 3);
  const notices = announcements.data?.items.slice(0, 3);
  return (
    <View testID="club-updates" style={{ gap: 12 }}>
      <Heading>{t('Club updates')}</Heading>
      <ClassScope
        value={scope}
        change={setScope}
        groups={groups.data}
        compact
      />
      {groups.error && (
        <FetchState error={groups.error} retry={groups.refresh} />
      )}
      {!notices ? (
        <FetchState error={announcements.error} retry={announcements.refresh} />
      ) : notices.length ? (
        notices.map((item) => (
          <NavigationRow
            key={item.id}
            icon="announcement"
            title={item.title}
            subtitle={item.group_name ?? t('Big class')}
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
      <Heading>{t('Upcoming agenda')}</Heading>
      {!upcoming ? (
        <FetchState error={events.error} retry={events.refresh} />
      ) : upcoming.length ? (
        upcoming.map((event) => (
          <NavigationRow
            key={event.id}
            icon="calendar"
            title={event.title}
            subtitle={[dueLabel(event.starts_at), event.location]
              .filter(Boolean)
              .join(' · ')}
            href={routeHref('events', { id: event.id, scope })}
          />
        ))
      ) : (
        <Body>{t('No upcoming events.')}</Body>
      )}
      <NavigationRow
        icon="calendar"
        title={t('Club events')}
        href={routeHref('events', { scope })}
      />
      <NavigationRow
        icon="calendar"
        title={t('Your club calendar')}
        href={routeHref('calendar', { scope })}
      />
    </View>
  );
}

export function Today({ identity }: { identity: Identity }) {
  const split = useContentWidth() >= 900;
  const { theme } = useTheme();
  return (
    <View
      style={{ flexDirection: split ? 'row' : 'column', gap: split ? 24 : 32 }}
    >
      <View style={split && { flex: 2, minWidth: 0 }}>
        <PersonalWork review={identity.role !== 'member'} />
      </View>
      <View
        style={
          split && {
            flex: 1,
            minWidth: 280,
            borderLeftWidth: 1,
            borderColor: theme.color.border,
            paddingLeft: 24,
          }
        }
      >
        <Updates canChooseGroup={identity.role === 'super_admin'} />
      </View>
    </View>
  );
}
