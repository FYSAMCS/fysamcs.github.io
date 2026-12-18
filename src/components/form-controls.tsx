import { AnimatedMark, MotionPressable } from './motion';
import { useTheme } from '../theme/provider';
import { useLanguage } from '../locales/provider';
import { View, Text, Platform, type ViewProps } from 'react-native';
import { Button, Body, Card, Loading, Notice } from './ui';
export const pageSize = 20;
export function Choices({
  items,
  label,
  value,
  onChange,
  disabled = false,
  underline = false,
}: {
  items: readonly (readonly [string, string])[];
  label?: string;
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  underline?: boolean;
}) {
  const { theme } = useTheme();
  const keyboard =
    Platform.OS === 'web' && !disabled
      ? {
          onKeyDown(
            event:
              | React.KeyboardEvent<HTMLElement>
              | Parameters<NonNullable<ViewProps['onKeyDown']>>[0],
          ) {
            if (!('key' in event)) return;
            const radios = Array.from(
              event.currentTarget.querySelectorAll<HTMLElement>(
                '[role="radio"]',
              ),
            );
            const index = radios.indexOf(event.target as HTMLElement);
            if (index < 0) return;
            let next: number;
            switch (event.key) {
              case 'ArrowRight':
              case 'ArrowDown':
                next = (index + 1) % items.length;
                break;
              case 'ArrowLeft':
              case 'ArrowUp':
                next = (index + items.length - 1) % items.length;
                break;
              case 'Home':
                next = 0;
                break;
              case 'End':
                next = items.length - 1;
                break;
              default:
                return;
            }
            event.preventDefault();
            radios[next]?.focus();
            onChange(items[next]![0]);
          },
        }
      : {};
  return (
    <View
      {...keyboard}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
    >
      {items.map(([id, label]) => {
        const checked = value === id;
        return (
          <MotionPressable
            key={id}
            accessibilityRole="radio"
            tabIndex={
              disabled || (!checked && items.some(([key]) => key === value))
                ? -1
                : 0
            }
            accessibilityLabel={label}
            aria-checked={checked}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => onChange(id)}
            style={({ pressed, hovered }) => ({
              minHeight: 44,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingHorizontal: underline ? 6 : 12,
              paddingVertical: 6,
              borderRadius: underline ? 0 : theme.radii.sm,
              borderWidth: underline ? 0 : 1,
              borderBottomWidth: underline ? 3 : 1,
              borderColor: checked ? theme.color.primary : theme.color.border,
              backgroundColor:
                hovered || (checked && !underline)
                  ? theme.color.subtle
                  : underline
                    ? 'transparent'
                    : theme.color.surface,
              opacity: disabled || pressed ? 0.7 : 1,
              maxWidth: '100%',
            })}
          >
            {!underline && (
              <AnimatedMark active={checked}>
                <View
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: 8,
                    borderWidth: checked ? 5 : 1.5,
                    borderColor: checked
                      ? theme.color.primary
                      : theme.color.muted,
                  }}
                />
              </AnimatedMark>
            )}
            <Text
              style={{
                fontFamily: theme.font,
                color: checked ? theme.color.primaryDark : theme.color.text,
                fontSize: 14,
                fontWeight: checked ? '700' : '500',
                flexShrink: 1,
              }}
            >
              {label}
            </Text>
          </MotionPressable>
        );
      })}
    </View>
  );
}
export function Paging({
  page,
  count,
  onChange,
}: {
  page: number;
  count: number;
  onChange: (p: number) => void;
}) {
  const { t } = useLanguage();
  if (!page && count <= pageSize) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
      }}
    >
      <Button
        title={t('Previous')}
        variant="secondary"
        disabled={page === 0}
        onPress={() => onChange(page - 1)}
      />
      <Body>
        {t('Page ')}
        {page + 1}
      </Body>
      <Button
        title={t('Next')}
        variant="secondary"
        disabled={count <= pageSize}
        onPress={() => onChange(page + 1)}
      />
    </View>
  );
}
export function FetchState({
  error,
  retry,
}: {
  error?: string;
  retry: () => void;
}) {
  const { t } = useLanguage();
  return error ? (
    <Card>
      <Notice error text={error} />
      <Button title={t('Try again')} onPress={retry} />
    </Card>
  ) : (
    <Loading />
  );
}
export function Messages({
  action,
}: {
  action: { message: string; error: string };
}) {
  return (
    <>
      {Boolean(action.error) && <Notice error text={action.error} />}
      {Boolean(action.message) && (
        <Notice tone="success" text={action.message} />
      )}
    </>
  );
}
