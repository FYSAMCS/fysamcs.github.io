import { Text, type ViewStyle } from 'react-native';
import type { PropsWithChildren } from 'react';
import { useTheme } from '../../theme/provider';
import { useLanguage } from '../../locales/provider';
import { markLabel, type Mark } from './api';

export const line: ViewStyle = {
  flexDirection: 'row',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 12,
};

export function Label({
  children,
  muted,
  bold,
  accent,
  size = 14,
}: PropsWithChildren<{
  muted?: boolean;
  bold?: boolean;
  accent?: boolean;
  size?: number;
}>) {
  const {
    theme: { color, font },
  } = useTheme();
  return (
    <Text
      style={{
        color: accent ? color.primary : muted ? color.muted : color.text,
        fontFamily: font,
        fontWeight: bold ? '700' : '500',
        fontSize: size,
        lineHeight: Math.ceil(size * 1.35),
        flexShrink: 1,
        fontVariant: ['tabular-nums'],
      }}
    >
      {children}
    </Text>
  );
}

export function MarkText({ mark }: { mark: Mark }) {
  const { t } = useLanguage();
  const {
    theme: { color, font },
  } = useTheme();
  const tones = {
    Present: color.primary,
    Late: color.warningText,
    Absent: color.error,
    Waiting: color.muted,
  };
  return (
    <Text
      style={{
        fontFamily: font,
        fontSize: 14,
        fontWeight: '600',
        color: tones[mark],
      }}
    >
      {t(markLabel(mark))}
    </Text>
  );
}
