import { Platform, View } from 'react-native';
import { Register } from './register';
import {
  returnToSource,
  useRouteParams,
  useUpdateListParams,
} from '../../navigation/history';
import { useCallback } from 'react';
import { router } from 'expo-router';
import { useLanguage } from '../../locales/provider';
import {
  Badge,
  Body,
  Button,
  Card,
  Heading,
  NavigationRow,
  RowList,
  ListItem,
} from '../../components/ui';
import { Choices, FetchState, Paging } from '../../components/form-controls';
import { attendance, markLabel, useAttendanceRead } from './api';

export function AttendanceHome() {
  const { t } = useLanguage();
  const result = useAttendanceRead(
    useCallback(() => attendance('attendance_list'), []),
    30000,
  );
  if (result.error) return <Body>{t(result.error)}</Body>;
  if (!result.data) return <Body>{t('Loading…')}</Body>;
  return (
    <Body>
      {result.data.length
        ? t('Open now') + ' · ' + result.data[0]!.title
        : t('No check-in open.')}
    </Body>
  );
}
function PlainRows({ children }: React.PropsWithChildren) {
  return children;
}

export function AttendanceOverview({
  teach,
  role,
}: {
  teach: boolean;
  role?: string;
}) {
  const { t, language, dueLabel } = useLanguage();
  const classic = process.env.EXPO_PUBLIC_ATTENDANCE_V2 === '1';
  const params = useRouteParams('attendance');
  const update = useUpdateListParams('attendance');
  const sheet = Platform.OS === 'web' && params.view === 'sheet';
  const history = params.view === 'past';
  const page = Number(params.page ?? 0);
  const setPage = (value: number) => update({ page: String(value) });
  const Rows = classic ? PlainRows : RowList;
  const SessionRow = classic ? Card : ListItem;
  const scopes = useAttendanceRead(
    useCallback(() => attendance('attendance_scopes'), []),
  );
  const result = useAttendanceRead(
    useCallback(
      () => attendance('attendance_list', { p_history: history, p_page: page }),
      [history, page],
    ),
    history ? 0 : 10000,
  );
  const stats = useAttendanceRead(
    useCallback(() => attendance('attendance_summary'), []),
    30000,
  );
  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <View style={{ maxWidth: '100%' }}>
          <Choices
            label={t('Attendance')}
            items={[
              ['now', t('Open now')],
              ...(Platform.OS === 'web' && scopes.data?.length
                ? [
                    [
                      'sheet',
                      language === 'zh' ? '电子表格' : 'Spreadsheet',
                    ] as const,
                  ]
                : []),
              ['past', t('Session history')],
            ]}
            value={sheet ? 'sheet' : history ? 'past' : 'now'}
            onChange={(view) => update({ view, page: '0' })}
          />
        </View>
        {Boolean(scopes.data?.length) && (
          <Button
            title={t('New attendance session')}
            icon="attendance"
            onPress={() => router.push('/attendance-new')}
          />
        )}
      </View>
      {!classic && scopes.error && (
        <FetchState error={scopes.error} retry={scopes.refresh} />
      )}
      {sheet ? (
        scopes.data?.length ? (
          <Register
            scopes={scopes.data}
            initial={params.scope}
            day={params.day}
            test={params.mode === 'test'}
            clearance={role}
          />
        ) : (
          <Body>
            {scopes.data
              ? t('No authorized check-in audiences.')
              : t('Loading…')}
          </Body>
        )
      ) : (
        <>
          {history && !teach && stats.error && (
            <FetchState error={stats.error} retry={stats.refresh} />
          )}
          {history && !teach && stats.data && (
            <Card>
              <Heading>{t('My attendance rate')}</Heading>
              <Body>
                {stats.data.total
                  ? Math.round((100 * stats.data.attended) / stats.data.total) +
                    '% · ' +
                    stats.data.attended +
                    ' / ' +
                    stats.data.total
                  : t('No completed sessions yet.')}
              </Body>
              <Body>
                {t('Late arrivals')} · {stats.data.late}
              </Body>
            </Card>
          )}
          {!result.data ? (
            <FetchState error={result.error} retry={result.refresh} />
          ) : (
            <>
              {!result.data.length && (
                <Card>
                  <Body>
                    {t(
                      history
                        ? 'No completed sessions yet.'
                        : 'No check-in open.',
                    )}
                  </Body>
                </Card>
              )}
              {result.data.length > 0 && (
                <Rows>
                  {result.data.slice(0, 20).map((s) => (
                    <SessionRow key={s.id}>
                      <Badge label={s.group_name ?? t('Big class')} />
                      <Badge
                        label={
                          s.personal
                            ? t(markLabel(s.personal))
                            : t('Check-in not required')
                        }
                      />
                      <NavigationRow
                        icon="attendance"
                        title={s.title}
                        subtitle={
                          t(history ? 'Check-in ended' : 'Check-in ends') +
                          ' · ' +
                          dueLabel(s.ends)
                        }
                        onPress={() =>
                          router.push({
                            pathname: '/attendance-session',
                            params: { id: s.id },
                          })
                        }
                      />
                    </SessionRow>
                  ))}
                </Rows>
              )}
              <Paging
                page={page}
                count={result.data.length}
                onChange={setPage}
              />
            </>
          )}
          <Button
            title={t('Refresh')}
            variant="ghost"
            onPress={() => {
              void result.refresh();
              void stats.refresh();
            }}
          />
        </>
      )}
      <Button
        title={t('Back to home')}
        variant="ghost"
        onPress={() => returnToSource('attendance')}
      />
    </>
  );
}
