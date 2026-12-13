import { useTheme } from '../theme/provider';
import { useLanguage } from '../locales/provider';
import { useCallback, useEffect, useId, useRef } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  View,
} from 'react-native';
import {
  MotionBackdrop,
  MotionSweep,
  Reveal,
  useReducedMotion,
} from './motion';
import { Button, Card, Heading, Body } from './ui';
export function ConfirmDialog({
  visible,
  title,
  message,
  onCancel,
  onConfirm,
  busy = false,
  children,
  confirmTitle,
  cancelTitle,
  danger = true,
  disabled = false,
}: {
  visible: boolean;
  title: string;
  message?: string;
  children?: React.ReactNode;
  confirmTitle?: string;
  cancelTitle?: string;
  danger?: boolean;
  disabled?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const { t } = useLanguage();
  const reduced = useReducedMotion();
  const { theme } = useTheme();
  const titleId = useId();
  const trigger = useRef<HTMLElement | null>(null);
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const initialFocus = useRef<number | null>(null);
  const focusCancelOnShow = useCallback(() => {
    if (Platform.OS !== 'web') return;
    initialFocus.current = requestAnimationFrame(() => {
      initialFocus.current = null;
      const container = root.current as unknown as HTMLElement | null;
      // The web modal can focus its first button before the fade completes.
      // Leave keyboard and pointer navigation alone once a control has focus.
      const focused = document.activeElement;
      if (
        focused &&
        container?.contains(focused) &&
        focused.matches(
          'button, [role="button"], input, textarea, select, a[href]',
        )
      )
        return;
      const cancel = container?.querySelector<HTMLElement>(
        '[data-testid="dialog-cancel"] button, [data-testid="dialog-cancel"] [role="button"]',
      );
      if (!cancel?.matches(':disabled,[aria-disabled="true"]')) cancel?.focus();
    });
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    if (!visible) {
      const remember = (event: Event) => {
        if (event.target instanceof HTMLElement) trigger.current = event.target;
      };
      document.addEventListener('focusin', remember);
      document.addEventListener('pointerdown', remember);
      return () => {
        document.removeEventListener('focusin', remember);
        document.removeEventListener('pointerdown', remember);
      };
    }
    const container = () => root.current as unknown as HTMLElement | null;
    const controls = () =>
      Array.from(
        container()?.querySelectorAll<HTMLElement>(
          'button, input, textarea, select, a[href], [role][tabindex="0"]',
        ) ?? [],
      ).filter(
        (item) =>
          !item.matches(':disabled,[aria-disabled="true"]') &&
          item.tabIndex >= 0 &&
          item.getClientRects().length > 0,
      );
    const active = document.activeElement;
    const restore =
      active instanceof HTMLElement &&
      active !== document.body &&
      !container()?.contains(active)
        ? active
        : null;
    const handle = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = controls();
      if (!items.length) return;
      const index = items.indexOf(document.activeElement as HTMLElement);
      const next =
        index < 0
          ? event.shiftKey
            ? items.length - 1
            : 0
          : (index + (event.shiftKey ? -1 : 1) + items.length) % items.length;
      event.preventDefault();
      event.stopPropagation();
      items[next]?.focus();
    };
    document.addEventListener('keydown', handle, true);
    return () => {
      if (initialFocus.current !== null) {
        cancelAnimationFrame(initialFocus.current);
        initialFocus.current = null;
      }
      document.removeEventListener('keydown', handle, true);
      const previous =
        restore ??
        trigger.current?.closest<HTMLElement>(
          'button,[role="button"],a[href],input',
        );
      requestAnimationFrame(() => {
        if (previous?.isConnected) previous.focus();
      });
    };
  }, [visible]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? 'none' : 'fade'}
      onShow={focusCancelOnShow}
      onRequestClose={() => {
        if (!busy) onCancel();
      }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 16,
        }}
      >
        <MotionBackdrop color={theme.color.overlay} />
        <View
          ref={root}
          accessibilityViewIsModal
          role="alertdialog"
          aria-labelledby={titleId}
          aria-modal
          style={{ width: '100%', maxWidth: 420, maxHeight: '100%' }}
        >
          <ScrollView keyboardShouldPersistTaps="handled">
            <Reveal variant="overlay">
              <Card
                immediate
                style={{
                  backgroundColor: theme.color.surfaceRaised,
                  borderRadius: theme.componentRadii.dialog,
                }}
              >
                <MotionSweep overlay />
                <View nativeID={titleId}>
                  <Heading>{title}</Heading>
                </View>
                {message && <Body>{message}</Body>}
                {children}
                <View testID="dialog-cancel">
                  <Button
                    title={cancelTitle ?? t('Cancel')}
                    variant="ghost"
                    busy={busy}
                    onPress={onCancel}
                  />
                </View>
                <Button
                  title={confirmTitle ?? t('Confirm')}
                  disabled={disabled}
                  variant={danger ? 'danger' : 'primary'}
                  busy={busy}
                  onPress={onConfirm}
                />
              </Card>
            </Reveal>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
