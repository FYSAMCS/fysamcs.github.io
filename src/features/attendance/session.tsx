import { router } from 'expo-router';
import { useTheme } from '../../theme/provider';
import { useContentWidth } from '../../components/layouts/layout-context';
import { Icon } from '../../components/icon';
import { AnimatedMark, MotionPressable, Reveal } from '../../components/motion';
import { Label, MarkText, line } from './presentation';
import { classLabel } from '../../lib/school-class';
import { Text, View, Platform } from 'react-native';
import { dateInput } from '../../lib/malaysia-time';
import { StaffAttendance } from './staff';
import {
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
  const { theme } = useTheme();
  const width = useContentWidth();
  const wide = width >= theme.breakpoint.rosterSplit;
  const narrow = width < theme.breakpoint.medium;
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
      (!missing || r.status === 'Absent' || (live && r.status === 'Waiting')) &&
      (r.en + ' ' + r.zh)
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()),
  );
  const currentPage = Math.min(
    rosterPage,
    Math.max(0, Math.ceil(matches.length / 20) - 1),
  );
  const remaining = Math.max(0, Math.ceil((s.deadline - now) / 1000));
  const zh = language === 'zh';
  const manualRows = roster?.filter((r) => r.manual) ?? [];
  const sideStaff = wide && live && manualRows.length > 0;
  const canCorrect = s.manager && !s.live;
  const actionWidth = selection.enabled ? 44 : 154;
  const timer =
    Math.floor(remaining / 60)
      .toString()
      .padStart(2, '0') +
    ':' +
    String(remaining % 60).padStart(2, '0');
  const personal =
    !live && !s.manual && s.personal === 'Waiting' ? 'Absent' : s.personal;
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
      if (!receipt.checked_at) return 'Check-in recorded.';
    });
  }
  const sheetLink = Platform.OS === 'web' && s.manager && s.session_type && (
    <Button
      variant="secondary"
      title={language === 'zh' ? '打开电子表格' : 'Open spreadsheet'}
      onPress={() =>
        router.push({
          pathname: '/attendance',
          params: {
            view: 'sheet',
            session: id,
            day: dateInput(s.opened).slice(0, 10),
            mode: s.session_type!,
            ...(s.group_id ? { scope: s.group_id } : {}),
          },
        })
      }
    />
  );
  const staff = s.manager && manualRows.length > 0 && (
    <StaffAttendance
      key={id}
      id={id}
      rows={manualRows}
      submitted={!!s.staff_submitted_at}
      refresh={refresh}
    />
  );
  return (
    <>
      <View style={[line, { justifyContent: 'space-between' }]}>
        <View style={{ gap: 6, flexShrink: 1 }}>
          <Heading>{s.title}</Heading>
          <View style={line}>
            <Label muted>
              {s.group_name ?? t('Big class')} ·{' '}
              {t(live ? 'Check-in ends' : 'Check-in ended')} ·{' '}
              {dueLabel(s.ends)}
            </Label>
            {s.session_type === 'test' && (
              <Badge label={zh ? '测试场次' : 'Test session'} />
            )}
            {s.manager && personal && <MarkText mark={personal} />}
            {!personal && <Label muted>{t('Check-in not required')}</Label>}
          </View>
        </View>
        {sheetLink}
      </View>
      {live && s.manager && (
        <Card>
          <View style={[line, { justifyContent: 'space-between', gap: 20 }]}>
            <View style={{ gap: 4, maxWidth: '100%' }}>
              <Heading>{t('Attendance code')}</Heading>
              {s.code ? (
                <Text
                  selectable
                  accessibilityRole="header"
                  style={{
                    fontFamily: theme.font,
                    fontVariant: ['tabular-nums'],
                    fontSize: narrow ? 36 : 48,
                    letterSpacing: 4,
                    fontWeight: '800',
                    color: theme.color.primary,
                  }}
                >
                  {s.code}
                </Text>
              ) : (
                <Notice
                  text={t('Replace the code once to show it after a refresh.')}
                />
              )}
            </View>
            <View style={{ gap: 4 }}>
              <Label muted bold>
                {t('Time remaining')}
              </Label>
              <Label size={narrow ? 28 : 40} bold>
                {timer}
              </Label>
            </View>
            <View style={{ gap: 8 }}>
              <Button
                title={t('Generate replacement code')}
                variant="secondary"
                onPress={() => setControl('rotate')}
              />
              <Button
                title={t('End check-in')}
                variant="ghost"
                onPress={() => setControl('close')}
              />
            </View>
          </View>
        </Card>
      )}
      {canCheck && (
        <View style={{ maxWidth: 600, width: '100%' }}>
          <Card>
            <View style={[line, { justifyContent: 'space-between' }]}>
              <Label muted bold>
                {t('Time remaining')}
              </Label>
              <Label bold size={30}>
                {timer}
              </Label>
            </View>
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
        </View>
      )}

      {!canCheck && personal && (!s.manager || s.checked_at) && (
        <Reveal style={{ maxWidth: 640 }}>
          <Card immediate>
            <View style={line}>
              {s.checked_at && (
                <AnimatedMark active>
                  <Icon name="check" size={28} />
                </AnimatedMark>
              )}
              <Heading>
                {s.checked_at
                  ? t('Check-in recorded.')
                  : s.manual && personal === 'Waiting'
                    ? zh
                      ? '等待干部点名'
                      : 'Staff attendance pending'
                    : t(markLabel(personal))}
              </Heading>
            </View>
            {s.checked_at && (
              <View style={[line, { justifyContent: 'space-between' }]}>
                <Label muted>
                  {t('Check-in receipt')} · {dueLabel(s.checked_at)}
                </Label>
                <MarkText mark={personal} />
              </View>
            )}
          </Card>
        </Reveal>
      )}
      <Messages action={act} />
      {roster && (
        <View
          style={{
            flexDirection: sideStaff ? 'row' : 'column',
            alignItems: 'flex-start',
            gap: 16,
          }}
        >
          <View
            style={{
              flex: sideStaff ? 1 : undefined,
              width: sideStaff ? undefined : '100%',
              minWidth: 0,
            }}
          >
            <Card>
              <View style={[line, { justifyContent: 'space-between' }]}>
                <Heading>{t('Attendance roster')}</Heading>
                <Label muted>
                  {t('Attended')} · {counts} / {roster.length}　
                  {t(live ? 'Not checked in' : 'Absent')} ·{' '}
                  {
                    roster.filter(
                      (r) =>
                        r.status === 'Absent' ||
                        (live && r.status === 'Waiting'),
                    ).length
                  }
                </Label>
              </View>
              <View style={[line, { justifyContent: 'space-between' }]}>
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
                <View style={{ flexGrow: 1, minWidth: 160 }}>
                  <Field
                    label={t('Find a name')}
                    value={search}
                    onChangeText={(value) => {
                      setSearch(value);
                      setRosterPage(0);
                    }}
                  />
                </View>
              </View>
              {canCorrect && (
                <View style={[line, { justifyContent: 'space-between' }]}>
                  <StudentSelectionBar
                    selection={selection}
                    visible={matches
                      .slice(currentPage * 20, currentPage * 20 + 20)
                      .filter((row) => row.student && !row.manual)}
                    busy={act.busy}
                  />
                  {selection.enabled && selection.selected.length > 0 && (
                    <Button
                      title={t('Correct selected records')}
                      onPress={() => {
                        setBatch(true);
                        setMark('Present');
                        setReason('');
                      }}
                    />
                  )}
                </View>
              )}
              {!narrow && matches.length > 0 && (
                <View style={[line, { gap: 8 }]}>
                  <View style={{ flex: 1 }}>
                    <Label bold muted>
                      {zh ? '姓名' : 'Name'}
                    </Label>
                  </View>
                  <View style={{ width: 88 }}>
                    <Label bold muted>
                      {zh ? '班级' : 'Class'}
                    </Label>
                  </View>
                  <View style={{ width: 110 }}>
                    <Label bold muted>
                      {zh ? '状态' : 'Status'}
                    </Label>
                  </View>
                  {canCorrect && <View style={{ width: actionWidth }} />}
                </View>
              )}
              {matches
                .slice(currentPage * 20, currentPage * 20 + 20)
                .map((r, index) => {
                  const name = zh ? r.zh : r.en;
                  const school = classLabel(r.school ?? '', language) || '—';
                  return (
                    <View
                      key={r.student ?? index}
                      style={[
                        line,
                        {
                          backgroundColor:
                            selection.enabled && selection.has(r)
                              ? theme.color.subtle
                              : undefined,
                          borderTopWidth: 1,
                          borderColor: theme.color.border,
                          paddingTop: 10,
                          gap: 8,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, minWidth: 80, gap: 3 }}>
                        <Label bold size={15}>
                          {name}
                        </Label>
                        {narrow && <Label muted>{school}</Label>}
                        {r.manual && (
                          <Label muted>
                            {zh ? '干部点名' : 'Staff attendance'}
                          </Label>
                        )}
                      </View>
                      {!narrow && (
                        <View style={{ width: 88 }}>
                          <Label muted>{school}</Label>
                        </View>
                      )}
                      <View style={{ width: narrow ? 92 : 110 }}>
                        <MarkText mark={r.status} />
                      </View>
                      {canCorrect && (!narrow || (r.student && !r.manual)) && (
                        <View
                          style={{
                            width:
                              narrow && !selection.enabled
                                ? '100%'
                                : actionWidth,
                          }}
                        >
                          {r.student &&
                            !r.manual &&
                            (selection.enabled ? (
                              <MotionPressable
                                accessibilityRole="checkbox"
                                accessibilityLabel={name}
                                accessibilityState={{
                                  checked: selection.has(r),
                                  disabled: act.busy,
                                }}
                                disabled={act.busy}
                                onPress={() => selection.toggle(r)}
                                style={{
                                  minWidth: 44,
                                  minHeight: 44,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <View
                                  style={{
                                    height: 22,
                                    width: 22,
                                    borderWidth: 1,
                                    borderRadius: 5,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: selection.has(r)
                                      ? theme.color.primary
                                      : theme.color.surface,
                                    borderColor: theme.color.borderControl,
                                  }}
                                >
                                  {selection.has(r) && (
                                    <Icon
                                      name="check"
                                      size={18}
                                      color={theme.color.onPrimary}
                                    />
                                  )}
                                </View>
                              </MotionPressable>
                            ) : (
                              <Button
                                title={t('Correct record')}
                                accessibilityLabel={
                                  t('Correct record') + ' · ' + name
                                }
                                variant="secondary"
                                onPress={() => {
                                  setEdit(r);
                                  setMark(
                                    r.status === 'Absent' ? 'Late' : 'Present',
                                  );
                                  setReason('');
                                }}
                              />
                            ))}
                        </View>
                      )}
                    </View>
                  );
                })}
              {!matches.length && <Body>{t('No matching students.')}</Body>}
              <Paging
                page={currentPage}
                count={matches.length - currentPage * 20}
                onChange={setRosterPage}
              />
            </Card>
          </View>
          {staff && (
            <View style={{ width: sideStaff ? '34%' : '100%' }}>{staff}</View>
          )}
        </View>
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
      <View style={line}>
        <Button
          title={t('Refresh')}
          variant="ghost"
          onPress={() => void result.refresh()}
        />
        {back}
      </View>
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
