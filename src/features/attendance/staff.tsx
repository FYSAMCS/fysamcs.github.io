import { View } from 'react-native';
import { useState } from 'react';
import { Body, Button, Card, Heading } from '../../components/ui';
import { Choices, Messages } from '../../components/form-controls';
import { useLanguage } from '../../locales/provider';
import { useFormAction } from '../form-action';
import { attendance, type Roll } from './api';

export function StaffAttendance({
  id,
  rows,
  submitted,
  refresh,
}: {
  id: string;
  rows: Roll[];
  submitted: boolean;
  refresh: () => Promise<void>;
}) {
  const { language } = useLanguage(),
    zh = language === 'zh';
  const [draft, setDraft] = useState<Record<string, string>>({});
  const action = useFormAction();
  const marked = rows.filter((r) => draft[r.student!]).length;
  if (!rows.length) return null;
  return (
    <Card>
      <Heading>
        {zh ? '干部点名' : 'Staff attendance'} ·{' '}
        {submitted
          ? zh
            ? '已提交'
            : 'Submitted'
          : marked + ' / ' + rows.length}
      </Heading>
      {!submitted &&
        rows.map((r) => (
          <StaffRow
            key={r.student}
            row={r}
            value={draft[r.student!] ?? ''}
            disabled={action.busy}
            change={(value) =>
              setDraft((old) => ({ ...old, [r.student!]: value }))
            }
          />
        ))}
      {!submitted && (
        <Button
          title={zh ? '提交干部点名' : 'Submit staff attendance'}
          fullWidth
          busy={action.busy}
          disabled={marked !== rows.length}
          onPress={() =>
            void action.run(async () => {
              await attendance('attendance_edit', {
                p_id: id,
                p_submit: true,
                p_rows: rows.map(({ student, revision }) => ({
                  student,
                  revision,
                  status: draft[student!],
                })),
              });
              await refresh();
            })
          }
        />
      )}
      <Messages action={action} />
    </Card>
  );
}
function StaffRow({
  row,
  value,
  disabled,
  change,
}: {
  row: Roll;
  value: string;
  disabled: boolean;
  change: (s: string) => void;
}) {
  const { language } = useLanguage(),
    zh = language === 'zh',
    name = zh ? row.zh : row.en;
  return (
    <View style={{ gap: 8 }}>
      <Body>
        {name} ·{' '}
        {row.role === 'president'
          ? zh
            ? '会长'
            : 'President'
          : row.role === 'vice_president'
            ? zh
              ? '副会长'
              : 'Vice President'
            : zh
              ? '研教'
              : 'Teach'}
      </Body>
      <Choices
        label={name}
        disabled={disabled}
        value={value}
        items={[
          ['Present', zh ? '出席' : 'Present'],
          ['Absent', zh ? '缺席' : 'Absent'],
        ]}
        onChange={change}
      />
    </View>
  );
}
