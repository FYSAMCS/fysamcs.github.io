import { useState } from 'react';
import { View } from 'react-native';
import { useLanguage } from '../locales/provider';
import { Reveal } from './motion';
import { Body, Button } from './ui';

export function useStudentSelection<T>(key: (row: T) => string) {
  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState<T[]>([]);
  const has = (row: T) => selected.some((item) => key(item) === key(row));
  const clear = () => setSelected([]);
  const close = () => {
    clear();
    setEnabled(false);
  };
  return {
    enabled,
    selected,
    has,
    clear,
    close,
    start: () => setEnabled(true),
    toggle: (row: T) =>
      setSelected((items) =>
        items.some((item) => key(item) === key(row))
          ? items.filter((item) => key(item) !== key(row))
          : [...items, row].slice(0, 100),
      ),
    add: (rows: T[]) =>
      setSelected((items) =>
        Array.from(
          new Map(
            [...items, ...rows].map((item) => [key(item), item]),
          ).values(),
        ).slice(0, 100),
      ),
  };
}

type Selection<T> = ReturnType<typeof useStudentSelection<T>>;

export function StudentSelectionBar<T>({
  selection,
  visible,
  busy = false,
}: {
  selection: Selection<T>;
  visible: T[];
  busy?: boolean;
}) {
  const { t } = useLanguage();
  return selection.enabled ? (
    <View
      style={{
        gap: 8,
        flexWrap: 'wrap',
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Reveal trigger={String(selection.selected.length)}>
        <Body>
          {t('{count} selected').replace(
            '{count}',
            String(selection.selected.length),
          )}
        </Body>
      </Reveal>
      {selection.selected.length >= 100 && (
        <Body>{t('Select 1 to 100 students.')}</Body>
      )}
      <Button
        title={t('Select visible')}
        variant="secondary"
        disabled={busy || !visible.length || selection.selected.length >= 100}
        onPress={() => selection.add(visible)}
      />
      <Button
        title={t('Clear selection')}
        variant="ghost"
        disabled={busy || !selection.selected.length}
        onPress={selection.clear}
      />
      <Button
        title={t('Exit multi-select')}
        variant="ghost"
        disabled={busy}
        onPress={selection.close}
      />
    </View>
  ) : (
    <Button
      title={t('Multi-select students')}
      variant="secondary"
      onPress={selection.start}
    />
  );
}

export function StudentChoice({
  name,
  checked,
  onPress,
  disabled,
}: {
  name: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <Button
      selected={checked}
      icon={checked ? 'check' : undefined}
      title={t(checked ? 'Deselect' : 'Select') + ' · ' + name}
      variant={checked ? 'primary' : 'secondary'}
      disabled={disabled}
      onPress={onPress}
    />
  );
}
