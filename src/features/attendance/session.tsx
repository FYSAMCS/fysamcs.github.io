import { router } from 'expo-router';
import { Platform } from 'react-native';
import { dateInput } from '../../lib/malaysia-time';
import { StaffAttendance } from './staff';
import {
  StudentChoice,
  StudentSelectionBar,
  useStudentSelection,
} from '../../components/student-selection';
import { returnToSource } from '../../navigation/history';
import { useCallback, useEffect, useState } from 'react';
import {
  Badge,
  Body,
  Button,
  Card,
  Field,
  Heading,
  Notice,
} from '../../components/ui';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { useLanguage } from '../../locales/provider';
import { useFormAction } from '../form-action';
import {
  Choices,
  FetchState,
  Messages,
  Paging,
} from '../../components/form-controls';
import {
  attendance,
  markLabel,
  useAttendanceRead,
  type Mark,
  type Roll,
} from './api';

export function AttendanceSession({ id }: { id: string }) {
  const selection = useStudentSelection((row: Roll) => row.student!);
  const [batch, setBatch] = useState(false);
  const { t, language, dueLabel } = useLanguage();
  const act = useFormAction();
  const [input, setInput] = useState(''),
    [search, setSearch] = useState('');
  const [rosterPage, setRosterPage] = useState(0);
  const [showChanges, setShowChanges] = useState(false);
  const [missing, setMissing] = useState(false);
  const [control, setControl] = useState(''),
    [edit, setEdit] = useState<Roll | null>(null);
  const [mark, setMark] = useState<Mark>('Late'),
    [reason, setReason] = useState('');
  const fetch = useCallback(async () => {
    const requestAt = Date.now();
    const item = await attendance('attendance_panel', { p_id: id });
    return {
      ...item,
      deadline: requestAt + Date.parse(item.ends) - Date.parse(item.server_now),
    };
  }, [id]);
  const result = useAttendanceRead(fetch, 5000, id),
    s = result.data;
  const [now, setNow] = useState(Date.now);
  const refresh = result.refresh;
  useEffect(() => {
    if (!s?.live) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    const end = setTimeout(
      () => {
        setNow(Date.now());
        void refresh();
      },
      Math.max(0, s.deadline - Date.now()),
    );
    return () => {
      clearInterval(tick);
      clearTimeout(end);
    };
  }, [s, refresh]);
  const back = (
    <Button
      title={t('Back to attendance')}
      variant="ghost"
      onPress={() => returnToSource('attendance-session')}
    />
  );
  if (!s)
    return (
      <>
        <FetchState error={result.error} retry={result.refresh} />
        {back}
      </>
    );
  const live = s.live && s.deadline > now;
  const roster = s.manager || live ? s.roster : null;
  const counts =
    roster?.reduce(
      (n, r) => n + (r.status === 'Present' || r.status === 'Late' ? 1 : 0),
      0,
    ) ?? 0;
  const matches = (roster ?? []).filter(
    (r) =>
      (!missing || r.status === 'Absent' || r.status === 'Waiting') &&
      (r.en + ' ' + r.zh)
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()),
  );
  const currentPage = Math.min(
    rosterPage,
    Math.max(0, Math.ceil(matches.length / 20) - 1),
  );
  const remaining = Math.max(0, Math.ceil((s.deadline - now) / 1000));
  const canCheck = live && !s.manual && s.personal === 'Waiting';
  async function submit() {
    await act.run(async () => {
      const receipt = await attendance('attendance_check', {
        p_id: id,
        p_code: input,
      });
      if (receipt.error) {
        await result.refresh();
        throw Error(receipt.error);
      }
      setInput('');
      await result.refresh();
      return 'Check-in recorded.';
    });
  }
  return (
    <>
      <Card>
        <Badge label={s.group_name ?? t('Big class')} />
        <Heading>{s.title}</Heading>
        {s.session_type === 'test' && (
          <Badge label={language === 'zh' ? '测试场次' : 'Test session'} />
        )}
        <Body>
          {t(live ? 'Check-in ends' : 'Check-in ended')} · {dueLabel(s.ends)}
        </Body>
        {live && (
          <Body>
            {t('Time remaining')} · {Math.floor(remaining / 60)}:
            {String(remaining % 60).padStart(2, '0')}
          </Body>
        )}
        {s.personal && (
          <Badge
            label={t(
              markLabel(
                !live && !s.manual && s.personal === 'Waiting'
                  ? 'Absent'
                  : s.personal,
              ),
            )}
          />
        )}
        {!s.personal && <Body>{t('Check-in not required')}</Body>}
        {s.checked_at && (
          <Body>
            {t('Check-in receipt')} · {dueLabel(s.checked_at)}
          </Body>
        )}
      </Card>
      {canCheck && (
        <Card>
          <Field
            label={t('Six-digit code')}
            value={input}
            onChangeText={(v) => setInput(v.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            placeholder="000000"
            autoComplete="off"
            onSubmitEditing={() => {
              if (input.length === 6) void submit();
            }}
          />
          <Button
            title={t('Check in now')}
            busy={act.busy}
            disabled={input.length !== 6}
            onPress={() => void submit()}
          />
        </Card>
      )}
      {live && s.manager && (
        <Card>
          {s.code ? (
            <>
              <Heading>{t('Attendance code')}</Heading>
              <Heading>{s.code}</Heading>
            </>
          ) : (
            <Notice
              text={t('Replace the code once to show it after a refresh.')}
            />
          )}
          <Button
            title={t('Generate replacement code')}
            variant="secondary"
            onPress={() => setControl('rotate')}
          />
          <Button
            title={t('End check-in')}
            variant="secondary"
            onPress={() => setControl('close')}
          />
        </Card>
      )}
      {Platform.OS === 'web' && s.manager && s.session_type && (
        <Button
          variant="secondary"
          title={language === 'zh' ? '打开电子表格' : 'Open spreadsheet'}
          onPress={() =>
            router.push({
              pathname: '/attendance',
              params: {
                view: 'sheet',
                day: dateInput(s.opened).slice(0, 10),
                mode: s.session_type!,
                ...(s.group_id ? { scope: s.group_id } : {}),
              },
            })
          }
        />
      )}
      <Messages action={act} />
      {s.manager && roster && (
        <StaffAttendance
          key={id}
          id={id}
          rows={roster.filter((r) => r.manual)}
          submitted={!!s.staff_submitted_at}
          refresh={refresh}
        />
      )}
      {roster && (
        <Card>
          <Heading>{t('Attendance roster')}</Heading>
          <Body>
            {t('Attended')} · {counts} / {roster.length}　
            {t(live ? 'Not checked in' : 'Absent')} ·{' '}
            {
              roster.filter((r) =>
                live
                  ? r.status === 'Waiting' || r.status === 'Absent'
                  : r.status === 'Absent',
              ).length
            }
          </Body>
          <Choices
            items={[
              ['all', t('All students')],
              ['missing', t(live ? 'Not checked in' : 'Absent')],
            ]}
            value={missing ? 'missing' : 'all'}
            onChange={(value) => {
              setMissing(value === 'missing');
              setRosterPage(0);
            }}
          />
          <Field
            label={t('Find a name')}
            value={search}
            onChangeText={(value) => {
              setSearch(value);
              setRosterPage(0);
            }}
          />
          {s.manager && !s.live && (
            <StudentSelectionBar
              selection={selection}
              visible={matches
                .slice(currentPage * 20, currentPage * 20 + 20)
                .filter((row) => row.student && !row.manual)}
              busy={act.busy}
            />
          )}
          {s.manager &&
            !s.live &&
            selection.enabled &&
            selection.selected.length > 0 && (
              <Button
                title={t('Correct selected records')}
                onPress={() => {
                  setBatch(true);
                  setMark('Present');
                  setReason('');
                }}
              />
            )}
          {matches
            .slice(currentPage * 20, currentPage * 20 + 20)
            .map((r, index) => {
              const name = language === 'zh' ? r.zh : r.en;
              return (
                <Card key={r.student ?? index}>
                  <Heading>{name}</Heading>
                  {r.manual && (
                    <Body>
                      {language === 'zh' ? '干部点名' : 'Staff attendance'}
                    </Body>
                  )}
                  <Badge label={t(markLabel(r.status))} />
                  {s.manager &&
                    !s.live &&
                    r.student &&
                    !r.manual &&
                    (selection.enabled ? (
                      <StudentChoice
                        name={name}
                        checked={selection.has(r)}
                        disabled={act.busy}
                        onPress={() => selection.toggle(r)}
                      />
                    ) : (
                      <Button
                        title={t('Correct record')}
                        accessibilityLabel={t('Correct record') + ' · ' + name}
                        variant="secondary"
                        onPress={() => {
                          setEdit(r);
                          setMark(r.status === 'Absent' ? 'Late' : 'Present');
                          setReason('');
                        }}
                      />
                    ))}
                </Card>
              );
            })}
          {!matches.length && <Body>{t('No matching students.')}</Body>}
          <Paging
            page={currentPage}
            count={matches.length - currentPage * 20}
            onChange={setRosterPage}
          />
        </Card>
      )}
      {s.manager && !!s.corrections?.length && (
        <Card>
          <Button
            title={t(
              showChanges ? 'Hide recent corrections' : 'Recent corrections',
            )}
            variant="secondary"
            onPress={() => setShowChanges(!showChanges)}
          />
          {showChanges &&
            s.corrections.map((change) => (
              <Card key={change.id}>
                <Heading>
                  {language === 'zh' ? change.name_zh : change.name_en}
                </Heading>
                <Body>
                  {t(markLabel(change.previous))} →{' '}
                  {t(markLabel(change.replacement))}
                </Body>
                <Body>{change.reason}</Body>
                <Body>
                  {change.actor} · {dueLabel(change.at_time)}
                </Body>
              </Card>
            ))}
        </Card>
      )}
      <Button
        title={t('Refresh')}
        variant="ghost"
        onPress={() => void result.refresh()}
      />
      {back}
      <ConfirmDialog
        visible={!!control && live && s.manager}
        title={t(
          control === 'close' ? 'End check-in?' : 'Replace the current code?',
        )}
        message={t(
          control === 'close'
            ? 'Students who have not checked in will be marked absent.'
            : 'The previous code will stop working immediately.',
        )}
        busy={act.busy}
        confirmTitle={t('Confirm')}
        onCancel={() => setControl('')}
        onConfirm={() =>
          void act.run(async () => {
            try {
              if (control === 'rotate' && s.generation !== undefined) {
                await attendance('attendance_rotate', {
                  p_id: id,
                  p_generation: s.generation,
                });
              } else if (control === 'close') {
                await attendance('attendance_control', {
                  p_id: id,
                  p_action: 'close',
                });
              }
            } finally {
              setControl('');
              await result.refresh();
            }
          })
        }
      >
        {!!act.error && <Notice error text={act.error} />}
      </ConfirmDialog>
      <ConfirmDialog
        visible={(!!edit || batch) && s.manager && !s.live}
        title={
          batch
            ? t('Correct selected records')
            : t('Correct record') +
              ' · ' +
              (language === 'zh' ? edit?.zh : edit?.en)
        }
        busy={act.busy}
        danger={false}
        disabled={!reason.trim() || mark === edit?.status}
        confirmTitle={t('Save correction')}
        onCancel={() => {
          setEdit(null);
          setBatch(false);
        }}
        onConfirm={() =>
          void act.run(async () => {
            try {
              if (batch) {
                await attendance('attendance_correct_students', {
                  p_id: id,
                  p_rows: selection.selected.map(({ student, revision }) => ({
                    student,
                    revision,
                  })),
                  p_status: mark,
                  p_reason: reason.trim(),
                });
                setBatch(false);
                selection.close();
              } else
                await attendance('attendance_correct', {
                  p_id: id,
                  p_student: edit?.student,
                  p_revision: edit?.revision,
                  p_status: mark,
                  p_reason: reason.trim(),
                });
            } finally {
              setEdit(null);
              await result.refresh();
            }
            return 'Attendance updated.';
          })
        }
      >
        {batch && (
          <Body>
            {selection.selected
              .map((row) => (language === 'zh' ? row.zh : row.en))
              .join(' · ')}
          </Body>
        )}
        <Choices
          items={(['Present', 'Late', 'Absent'] as const).map((v) => [
            v,
            t(markLabel(v)),
          ])}
          value={mark}
          onChange={(v) => setMark(v as Mark)}
        />
        <Field
          label={t('Reason for correction')}
          value={reason}
          maxLength={500}
          onChangeText={setReason}
        />
      </ConfirmDialog>
    </>
  );
}
