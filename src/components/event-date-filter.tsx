import { useState } from 'react';
import { Platform } from 'react-native';
import { useLanguage } from '../locales/provider';
import { isCalendarDay } from '../navigation/routes';
import { useTheme } from '../theme/provider';
import { Button, Field, Notice } from './ui';

export function EventDateFilter({
  value,
  change,
}: {
  value: string;
  change: (day: string) => void;
}) {
  const { t } = useLanguage();
  const { theme, dark } = useTheme();
  const [draft, setDraft] = useState(value);
  const displayed = Platform.OS === 'web' ? value : draft;
  const label = t('Event date (MYT)');
  function edit(next: string) {
    setDraft(next);
    if (!next || isCalendarDay(next)) change(next);
  }
  return (
    <>
      {Platform.OS === 'web' ? (
        <label
          style={{
            display: 'grid',
            gap: 6,
            color: theme.color.text,
            fontFamily: theme.font,
            fontWeight: 600,
          }}
        >
          {label}
          <input
            type="date"
            value={isCalendarDay(value) ? value : ''}
            onChange={(event) => edit(event.currentTarget.value)}
            style={{
              colorScheme: dark ? 'dark' : 'light',
              minHeight: theme.target.minimum,
              maxWidth: 280,
              background: theme.color.surface,
              color: theme.color.text,
              border: '1px solid ' + theme.color.borderControl,
              borderRadius: theme.componentRadii.control,
              paddingInline: 12,
              font: 'inherit',
            }}
          />
        </label>
      ) : (
        <Field
          label={label}
          value={draft}
          hint={t('YYYY-MM-DD · Leave blank for upcoming events.')}
          onChangeText={edit}
        />
      )}
      {displayed && !isCalendarDay(displayed) ? (
        <Notice error text={t('Enter a valid date.')} />
      ) : null}
      {displayed ? (
        <Button
          title={t('Clear date')}
          variant="ghost"
          onPress={() => edit('')}
        />
      ) : null}
    </>
  );
}
