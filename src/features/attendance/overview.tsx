import { dateInput } from '../../lib/malaysia-time';
import { Platform, View } from 'react-native';
import { Register } from './register';
import {
  returnToSource,
  useRouteParams,
  useUpdateListParams,
} from '../../navigation/history';
import { useCallback, useState } from 'react';
import { router } from 'expo-router';
import { useLanguage } from '../../locales/provider';
import {
  Badge,
  Body,
  Button,
  Card,
  RowList,
  ListItem,
} from '../../components/ui';
import { Choices, FetchState, Paging } from '../../components/form-controls';
import { useContentWidth } from '../../components/layouts/layout-context';
import { useTheme } from '../../theme/provider';
import { Icon } from '../../components/icon';
import { MotionPressable, Reveal } from '../../components/motion';
import { Label, MarkText, line } from './presentation';
import {
  attendance,
  markLabel,
  type SessionRow,
  useAttendanceRead,
} from './api';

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
function StaffSummary({ id }: { id: string }) {
  const { language } = useLanguage();
  const zh = language === 'zh';
  const result = useAttendanceRead(
    useCallback(() => attendance('attendance_panel', { p_id: id }), [id]),
  );
  const detail = result.data;
  if (!detail)
    return <FetchState error={result.error} retry={result.refresh} />;
  const required = detail.roster?.some((row) => row.manual);
  return (
    <Reveal>
      <Body>
        {!detail.manager || !required
          ? zh
            ? '本场无需干部点名或无管理权限。'
            : 'Staff attendance is not applicable or unavailable.'
          : detail.staff_submitted_at
            ? zh
              ? '干部点名已提交'
              : 'Staff attendance submitted'
            : zh
              ? '待提交干部点名'
              : 'Staff attendance pending'}
      </Body>
    </Reveal>
  );
}

function SessionEntry({
  session,
  history,
  canManage,
}: {
  session: SessionRow;
  history: boolean;
  canManage: boolean;
}) {
  const { t, language, dueLabel } = useLanguage();
  const { theme } = useTheme();
  const wide = useContentWidth() >= theme.breakpoint.rosterSplit;
  const [expanded, setExpanded] = useState(false);
  const test = session.title.startsWith('[TEST] ');
  const title = test ? session.title.slice(7) : session.title;
  const status = session.personal;
  const scope = session.group_name ?? t('Big class');
  return (
    <>
      <View style={[line, { gap: 8 }]}>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={[
            title,
            scope,
            dueLabel(session.ends),
            status ? t(markLabel(status)) : t('Check-in not required'),
          ].join(' · ')}
          onPress={() =>
            router.push({
              pathname: '/attendance-session',
              params: { id: session.id },
            })
          }
          style={({ hovered, pressed }) => ({
            flex: 1,
            minWidth: 0,
            padding: 8,
            flexDirection: wide ? 'row' : 'column',
            alignItems: wide ? 'center' : 'flex-start',
            gap: 12,
            backgroundColor:
              hovered || pressed ? theme.color.subtle : 'transparent',
            borderRadius: theme.radii.sm,
          })}
        >
          <View style={{ flex: wide ? 1 : undefined, minWidth: 0, gap: 4 }}>
            <Label bold size={16}>
              {title}
            </Label>
            {test && (
              <Badge label={language === 'zh' ? '测试场次' : 'Test session'} />
            )}
          </View>
          <View style={{ width: wide ? 138 : undefined }}>
            <Label muted>{scope}</Label>
          </View>
          <View style={{ width: wide ? 180 : undefined }}>
            <Label muted>
              {!wide && t(history ? 'Check-in ended' : 'Check-in ends') + ' · '}
              {wide ? dateInput(session.ends) + ' MYT' : dueLabel(session.ends)}
            </Label>
          </View>
          <View style={{ width: wide ? 128 : undefined }}>
            {status ? (
              <MarkText mark={status} />
            ) : (
              <Label muted>{t('Check-in not required')}</Label>
            )}
          </View>
          {wide && <Icon name="chevron" size={18} />}
        </MotionPressable>
        {history && canManage && (
          <View style={{ width: wide ? 148 : undefined }}>
            <Button
              variant="ghost"
              title={language === 'zh' ? '干部点名' : 'Staff attendance'}
              accessibilityLabel={
                (language === 'zh' ? '干部点名' : 'Staff attendance') +
                ' · ' +
                title
              }
              expanded={expanded}
              onPress={() => setExpanded((v) => !v)}
            />
          </View>
        )}
      </View>
      {expanded && history && canManage && <StaffSummary id={session.id} />}
    </>
  );
}

function PlainRows({ children }: React.PropsWithChildren) {
  return children;
}

export function AttendanceOverview({ role }: { role?: string }) {
  const { t, language } = useLanguage();
  const { theme } = useTheme();
  const wide = useContentWidth() >= theme.breakpoint.rosterSplit;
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
            underline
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
            session={params.session}
            initial={params.scope}
            day={params.day}
            until={params.until}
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
          {history && role !== 'admin' && stats.error && (
            <FetchState error={stats.error} retry={stats.refresh} />
          )}
          {history && role !== 'admin' && stats.data && (
            <Card>
              <View style={[line, { gap: 20 }]}>
                <Label bold>{t('My attendance rate')}</Label>
                {stats.data.total ? (
                  <>
                    <Label bold accent size={30}>
                      {Math.round(
                        (100 * stats.data.attended) / stats.data.total,
                      )}
                      %
                    </Label>
                    <Body>
                      {stats.data.attended} / {stats.data.total}
                    </Body>
                  </>
                ) : (
                  <Body>{t('No completed sessions yet.')}</Body>
                )}
                <Label muted>
                  {t('Late arrivals')} · {stats.data.late}
                </Label>
              </View>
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
                  {wide && (
                    <View
                      style={[
                        line,
                        { paddingHorizontal: 24, paddingVertical: 14, gap: 12 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Label muted bold>
                          {language === 'zh' ? '场次' : 'Session'}
                        </Label>
                      </View>
                      <View style={{ width: 138 }}>
                        <Label muted bold>
                          {language === 'zh' ? '范围' : 'Scope'}
                        </Label>
                      </View>
                      <View style={{ width: 180 }}>
                        <Label muted bold>
                          {t(history ? 'Check-in ended' : 'Check-in ends')}
                        </Label>
                      </View>
                      <View style={{ width: 128 }}>
                        <Label muted bold>
                          {language === 'zh' ? '我的状态' : 'My status'}
                        </Label>
                      </View>
                      <View style={{ width: 18 }} />
                      {history && !!scopes.data?.length && (
                        <View style={{ width: 144 }} />
                      )}
                    </View>
                  )}
                  {result.data.slice(0, 20).map((s) => (
                    <SessionRow key={s.id}>
                      <SessionEntry
                        session={s}
                        history={history}
                        canManage={!!scopes.data?.length}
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
        </>
      )}
      <View style={line}>
        {!sheet && (
          <Button
            title={t('Refresh')}
            variant="ghost"
            onPress={() => {
              void result.refresh();
              void stats.refresh();
            }}
          />
        )}
        <Button
          title={t('Back to home')}
          variant="ghost"
          onPress={() => returnToSource('attendance')}
        />
      </View>
    </>
  );
}
