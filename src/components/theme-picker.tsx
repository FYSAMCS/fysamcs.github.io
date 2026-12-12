import { useLanguage } from '../locales/provider';
import { Platform, View, Text } from 'react-native';
import { useTheme } from '../theme/provider';
import { MotionPressable } from './motion';
export function ThemePicker({
  compact = false,
  short = false,
}: {
  compact?: boolean;
  short?: boolean;
}) {
  const { t, language } = useLanguage();
  const { theme, mode, setMode } = useTheme();
  if (compact && Platform.OS === 'web')
    return (
      <select
        aria-label={t('Appearance')}
        value={mode}
        onChange={(event) => {
          const value = event.currentTarget.value;
          if (value === 'system' || value === 'light' || value === 'dark')
            setMode(value);
        }}
        style={{
          width: short ? 'auto' : '100%',
          maxWidth: '100%',
          cursor: 'pointer',
          minHeight: theme.target.minimum,
          fontFamily: theme.font,
          fontSize: 14,
          color: theme.color.text,
          background: theme.color.surface,
          border: '1px solid ' + theme.color.borderControl,
          borderRadius: theme.componentRadii.control,
          paddingInline: 8,
        }}
      >
        {(['system', 'light', 'dark'] as const).map((value) => (
          <option key={value} value={value}>
            {!short && t('Appearance') + ' · '}
            {t(
              value === 'system'
                ? 'System'
                : value === 'light'
                  ? 'Light'
                  : 'Dark',
            )}
          </option>
        ))}
      </select>
    );
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('Appearance')}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 4,
        padding: 4,
        borderRadius: 14,
        backgroundColor: theme.color.background,
      }}
    >
      {(
        [
          ['system', 'System'],
          ['light', 'Light'],
          ['dark', 'Dark'],
        ] as const
      ).map(([value, label]) => (
        <MotionPressable
          key={value}
          accessibilityRole="radio"
          accessibilityLabel={
            language === 'zh' ? t(label) : `${value} appearance`
          }
          accessibilityState={{ checked: mode === value }}
          aria-checked={mode === value}
          onPress={() => setMode(value)}
          style={{
            paddingHorizontal: 12,
            minHeight: 44,
            justifyContent: 'center',
            borderRadius: 10,
            backgroundColor:
              mode === value ? theme.color.selected : 'transparent',
          }}
        >
          <Text
            style={{
              fontFamily: theme.font,
              color: theme.color.text,
              fontWeight: mode === value ? '700' : '400',
              fontSize: 13,
            }}
          >
            {t(label)}
          </Text>
        </MotionPressable>
      ))}
    </View>
  );
}
