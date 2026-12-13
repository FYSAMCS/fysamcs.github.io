import { EditorActions } from '../src/components/layouts/editor-actions';
import { returnToSource } from '../src/navigation/history';
import { useCallback, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { uuid } from 'expo';
import { Access } from '../src/features/access';
import {
  Screen,
  Body,
  Button,
  Card,
  Field,
  Heading,
  Notice,
} from '../src/components/ui';
import { useFormExit } from '../src/features/form-exit';
import { useLanguage } from '../src/locales/provider';
import {
  attendance,
  useAttendanceRead,
  type EventAttendanceSetup,
} from '../src/features/attendance/api';
import { AttendanceSession } from '../src/features/attendance/session';
import { Choices, FetchState, Messages } from '../src/components/form-controls';
import { useFormAction } from '../src/features/form-action';
function Create({
  eventId,
  setup,
  onConflict,
}: {
  eventId?: string;
  setup?: EventAttendanceSetup;
  onConflict?: () => Promise<void>;
}) {
  const { t, language } = useLanguage(),
    act = useFormAction();
  const scopes = useAttendanceRead(
    useCallback(
      () => (setup ? Promise.resolve([]) : attendance('attendance_scopes')),
      [setup],
    ),
  );
  const [mode, setMode] = useState('official');
  const [id] = useState(() => uuid.v4()),
    [title, setTitle] = useState(''),
    [minutes, setMinutes] = useState('10'),
    [scope, setScope] = useState('');
  const exit = useFormExit(
    mode === 'test' || !!title || !!scope || minutes !== '10',
  );
  const chosen = scopes.data?.find((g) => (g.id ?? 'big') === scope);
  return (
    <>
      {exit.dialog}
      <Card>
        {setup ? (
          <>
            <Heading>{setup.title}</Heading>
            <Body>{setup.class_name ?? t('Big class')}</Body>
          </>
        ) : (
          <Field
            required
            label={t('Session title')}
            value={title}
            maxLength={120}
            onChangeText={setTitle}
          />
        )}
        <Field
          required
          label={t('Check-in duration (minutes)')}
          hint={t('Choose 1 to 120 minutes.')}
          value={minutes}
          keyboardType="number-pad"
          onChangeText={setMinutes}
        />
        {!setup && (
          <>
            <Choices
              label={language === 'zh' ? '场次类型' : 'Session type'}
              items={[
                [
                  'official',
                  language === 'zh' ? '正式场次' : 'Official session',
                ],
                ['test', language === 'zh' ? '测试场次' : 'Test session'],
              ]}
              value={mode}
              onChange={setMode}
              disabled={act.busy}
            />
            {mode === 'test' && (
              <Notice
                text={
                  language === 'zh'
                    ? '测试记录不计入积分和正式出席率。'
                    : 'Excluded from points and official attendance.'
                }
              />
            )}
            <Body>{t('Choose a class')}</Body>
            {scopes.data?.length === 0 && (
              <Notice text={t('No authorized check-in audiences.')} />
            )}
            {scopes.data ? (
              <Choices
                label={t('Recipients')}
                items={scopes.data.map((g) => [
                  g.id ?? 'big',
                  g.id ? g.name : t('Big class'),
                ])}
                value={scope}
                onChange={setScope}
              />
            ) : (
              <FetchState error={scopes.error} retry={scopes.refresh} />
            )}
          </>
        )}
        {(setup || chosen) && (
          <Body>
            {t('Expected students')} · {setup?.students ?? chosen?.students}
          </Body>
        )}
        {(setup || chosen || process.env.EXPO_PUBLIC_ATTENDANCE_V2 === '1') && (
          <EditorActions>
            <Button
              title={t('Start check-in')}
              busy={act.busy}
              disabled={
                (!setup && (!title.trim() || !chosen)) ||
                !/^\d{1,3}$/.test(minutes) ||
                +minutes < 1 ||
                +minutes > 120
              }
              onPress={() =>
                void act.run(async () => {
                  try {
                    if (eventId && setup) {
                      const opened = await attendance('attendance_open_event', {
                        p_event: eventId,
                        p_id: id,
                        p_revision: setup.revision,
                        p_minutes: Number(minutes),
                        p_expected: setup.students,
                      });
                      exit.finish();
                      router.replace({
                        pathname: '/attendance-session',
                        params: { id: opened.session_id },
                      });
                      return;
                    }
                    if (!chosen) return;
                    await attendance(
                      mode === 'test'
                        ? 'attendance_open_test'
                        : 'attendance_open',
                      {
                        p_id: id,
                        p_group: chosen.id,
                        p_title: title.trim(),
                        p_minutes: Number(minutes),
                        p_expected: chosen.students,
                      },
                    );
                    exit.finish();
                    router.replace({
                      pathname: '/attendance-session',
                      params: { id },
                    });
                  } catch (e) {
                    if (onConflict) await onConflict();
                    else await scopes.refresh();
                    throw e;
                  }
                })
              }
            />
          </EditorActions>
        )}
        <Messages action={act} />
      </Card>
      <Button
        disabled={act.busy}
        title={t('Back to attendance')}
        variant="ghost"
        onPress={() => returnToSource('attendance-new')}
      />
    </>
  );
}
function EventAttendance({ id }: { id: string }) {
  const { t } = useLanguage();
  const event = useAttendanceRead(
    useCallback(() => attendance('attendance_event', { p_event: id }), [id]),
  );
  if (!event.data)
    return <FetchState error={event.error} retry={event.refresh} />;
  if (event.data.session_id)
    return <AttendanceSession id={event.data.session_id} />;
  if (event.data.setup)
    return (
      <Create
        eventId={id}
        setup={event.data.setup}
        onConflict={event.refresh}
      />
    );
  return (
    <Card>
      <Body>{t('No check-in available for this event.')}</Body>
      <Button title={t('Refresh')} onPress={() => void event.refresh()} />
      <Button
        title={t('Back to calendar')}
        variant="ghost"
        onPress={() => returnToSource('attendance-new', '/events')}
      />
    </Card>
  );
}
export default function CreatePage() {
  const { t } = useLanguage();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const eventId =
    typeof id === 'string' &&
    /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
      ? id
      : undefined;
  return (
    <Screen
      layout="editor"
      title={t(id ? 'Event check-in' : 'New attendance session')}
    >
      <Access route="attendance-new">
        {(u) =>
          eventId ? (
            <EventAttendance key={u.profile.id + eventId} id={eventId} />
          ) : id ? (
            <Notice error text={t('Event check-in unavailable.')} />
          ) : (
            <Create key={u.profile.id} />
          )
        }
      </Access>
    </Screen>
  );
}
