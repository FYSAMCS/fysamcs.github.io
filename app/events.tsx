import { Platform } from 'react-native';
import { ListBackButton } from '../src/components/list-back-button';
import { useRouteParams, useUpdateListParams } from '../src/navigation/history';
import { EventAttendanceButton } from '../src/features/attendance/event-button';
import { EventDateFilter } from '../src/components/event-date-filter';
import { router, useLocalSearchParams } from 'expo-router';
import { Access } from '../src/features/access';
import {
  ClassScope,
  useEvent,
  useEvents,
  type ClassEvent,
} from '../src/features/class-scope';

import { useLanguage } from '../src/locales/provider';
import {
  Button,
  Card,
  CreationActions,
  Body,
  SectionTitle,
  NavigationRow,
  Screen,
  Notice,
  Badge,
  RowList,
  ListItem,
} from '../src/components/ui';
import { useClassGroups } from '../src/features/class-scope';
import { Paging, FetchState } from '../src/components/form-controls';

const classic = process.env.EXPO_PUBLIC_COMMUNITY_CONTENT_V2 === '1';

function Calendar({ teach }: { teach: boolean }) {
  const { t, dueLabel } = useLanguage();
  const params = useRouteParams('events');
  const scope = params.scope ?? 'all';
  const update = useUpdateListParams('events');
  const page = Number(params.page ?? 0);
  const raw = useLocalSearchParams().day;
  const inputDay = Array.isArray(raw) ? raw.join(',') : (raw ?? '');
  const day = params.day ?? '';
  const setPage = (value: number) => update({ page: String(value) });
  const events = useEvents(scope, day, page),
    groups = useClassGroups(teach);
  return (
    <>
      <Card>
        {teach && (
          <CreationActions>
            <Button
              title={t('New event')}
              onPress={() =>
                router.push({
                  pathname: '/event-editor',
                  params: {
                    scope,
                    ...(day && params.day === day ? { mode: day } : {}),
                  },
                })
              }
            />
          </CreationActions>
        )}
        <ClassScope
          value={scope}
          change={(scope) => update({ scope, page: '0' })}
          groups={teach ? groups.data : []}
        />

        <EventDateFilter
          key={Platform.OS === 'web' ? 'date' : inputDay}
          value={inputDay}
          change={(value) => update({ day: value || undefined, page: '0' })}
        />
      </Card>
      {groups.error && (
        <FetchState error={groups.error} retry={groups.refresh} />
      )}
      {!events.data ? (
        <FetchState error={events.error} retry={events.refresh} />
      ) : (
        <>
          {!events.data.length && (
            <Card>
              <Body>{t('No events in this view.')}</Body>
            </Card>
          )}
          {events.data.length > 0 && (
            <RowList>
              {events.data.slice(0, 20).map((e) =>
                classic ? (
                  <EventCard key={e.id} e={e} teach={teach} />
                ) : (
                  <ListItem key={e.id}>
                    <NavigationRow
                      icon="calendar"
                      title={e.title}
                      subtitle={
                        dueLabel(e.starts_at) +
                        ' · ' +
                        (e.cancelled
                          ? t('Cancelled')
                          : (e.group_name ?? t('Big class')))
                      }
                      href={{
                        pathname: '/events',
                        params: { id: e.id, scope, day: eventDay(e) },
                      }}
                    />
                  </ListItem>
                ),
              )}
            </RowList>
          )}
          <Paging page={page} count={events.data.length} onChange={setPage} />
        </>
      )}
      <Button title={t('Refresh')} variant="ghost" onPress={events.refresh} />
    </>
  );
}
function eventDay(event: ClassEvent) {
  return new Date(Date.parse(event.starts_at) + 8 * 3600000)
    .toISOString()
    .slice(0, 10);
}
function EventCard({ e, teach }: { e: ClassEvent; teach: boolean }) {
  const { t, dueLabel } = useLanguage();
  return (
    <Card>
      <SectionTitle icon="calendar">{e.title}</SectionTitle>
      <Badge label={e.group_name ?? t('Big class')} />
      {e.cancelled && <Notice text={t('Cancelled')} />}
      <Body>
        {dueLabel(e.starts_at)} – {dueLabel(e.ends_at)}
      </Body>
      {!!e.location && (
        <Body>
          {t('Location')} · {e.location}
        </Body>
      )}
      {!!e.description && <Body>{e.description}</Body>}
      <EventAttendanceButton event={e} />
      {teach && !e.cancelled && (
        <Button
          title={t('Edit event')}
          onPress={() =>
            router.push({
              pathname: '/event-editor',
              params: {
                id: e.id,
                mode: new Date(Date.parse(e.starts_at) + 8 * 3600000)
                  .toISOString()
                  .slice(0, 10),
              },
            })
          }
        />
      )}
    </Card>
  );
}
function Detail({
  id,
  scope,
  day,
  teach,
}: {
  id: string;
  scope: string;
  day?: string;
  teach: boolean;
}) {
  const { t } = useLanguage();
  const result = useEvent(id, scope, day);
  if (result.data === undefined)
    return <FetchState error={result.error} retry={result.refresh} />;
  return result.data ? (
    <EventCard e={result.data} teach={teach} />
  ) : (
    <Body>{t('Event unavailable.')}</Body>
  );
}
export default function Events() {
  const { t } = useLanguage();
  const { id, scope, day } = useRouteParams('events');
  return (
    <Screen
      layout={id ? 'detail' : 'list'}
      title={t(id ? 'Event details' : 'Club events')}
    >
      <ListBackButton route="events" detail={Boolean(id)} />
      <Access route="events">
        {(user) =>
          id ? (
            <Detail
              key={user.profile.id + id}
              id={id}
              scope={scope ?? 'all'}
              day={day}
              teach={user.role === 'super_admin'}
            />
          ) : (
            <Calendar
              key={user.profile.id}
              teach={user.role === 'super_admin'}
            />
          )
        }
      </Access>
    </Screen>
  );
}
