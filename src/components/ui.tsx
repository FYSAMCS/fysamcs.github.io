import { classicComponent } from './component-variants';
import { useContentWidth } from './layouts/layout-context';
import { ScreenFrame, type ScreenProps } from './layouts/screen-frame';
import { makeStyles } from './ui-styles';
import { Link, type Href } from 'expo-router';
import { useLanguage } from '../locales/provider';
import { SCHOOL_EMAIL_SUFFIX, schoolEmailInput } from '../lib/validation';
import { client } from '../lib/supabase';
import {
  Children,
  isValidElement,
  useEffect,
  useRef,
  useId,
  useState,
  type PropsWithChildren,
  type Ref,
} from 'react';
import {
  ActivityIndicator,
  Platform,
  Image,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../theme/provider';
import { Icon, type IconName } from './icon';
import {
  AnimatedMark,
  LoadingSweep,
  MotionPressable,
  Reveal,
  SuccessBurst,
  useReducedMotion,
} from './motion';

export type InputHandle = React.ComponentRef<typeof TextInput>;

export function Brand({
  masthead = false,
  subtitle,
  compact = false,
}: {
  subtitle?: string;
  compact?: boolean;
  masthead?: boolean;
}) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { t } = useLanguage();
  return (
    <View style={styles.brandRow}>
      {!compact && (
        <View style={styles.logo}>
          <Icon name="code" size={30} color="#FFFFFF" />
        </View>
      )}
      <View style={styles.flex}>
        <Text
          style={[
            styles.brand,
            masthead && { fontSize: 22, color: theme.color.mastheadText },
            compact && { fontSize: theme.type.heading },
          ]}
        >
          MicroHub
        </Text>
        {!masthead && (
          <Text style={styles.brandSubtitle}>
            {subtitle ?? t('Your school club, connected.')}
          </Text>
        )}
      </View>
    </View>
  );
}
export function Screen(props: ScreenProps) {
  return (
    <ScreenFrame
      {...props}
      brand={<Brand masthead={props.auth} />}
      languageControl={<LanguageToggle />}
    />
  );
}
export function LanguageToggle() {
  const { language, setLanguage } = useLanguage();
  return (
    <Button
      title={language === 'en' ? '中文' : 'English'}
      accessibilityLabel={
        language === 'en' ? '切换至简体中文' : 'Switch to English'
      }
      variant="secondary"
      onPress={() => setLanguage(language === 'en' ? 'zh' : 'en')}
    />
  );
}
export function Panel({
  children,
  style,
  delay,
  immediate,
}: PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  delay?: number;
  immediate?: boolean;
}>) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <Reveal
      testID="motion-card"
      delay={delay}
      immediate={immediate ?? (Platform.OS !== 'web' && delay === undefined)}
      style={[styles.card, style]}
    >
      {children}
    </Reveal>
  );
}
// Existing screens retain their Card entry point during migration.
export const Card = Panel;

export function Toolbar({
  children,
  label,
}: PropsWithChildren<{ label: string }>) {
  const { theme } = useTheme();
  return (
    <View
      accessibilityRole="toolbar"
      accessibilityLabel={label}
      style={{
        flexDirection: classicComponent('toolbar') ? 'column' : 'row',
        flexWrap: 'wrap',
        gap: theme.space.sm,
        alignItems: 'flex-start',
      }}
    >
      {children}
    </View>
  );
}

export function RowList({ children }: PropsWithChildren) {
  const { theme } = useTheme();
  const rows = Children.toArray(children);
  const sequence = rows
    .map((row) => (isValidElement(row) ? row.key : null))
    .join('|');
  return (
    <Reveal
      trigger={sequence}
      style={{
        backgroundColor: theme.color.surface,
        borderColor: theme.color.border,
        borderWidth: 1,
        borderRadius: theme.componentRadii.panel,
        overflow: 'hidden',
      }}
    >
      {children}
    </Reveal>
  );
}

export function ListItem({ children }: PropsWithChildren) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: theme.space.md,
        paddingBottom: theme.space.sm,
        borderBottomColor: theme.color.border,
        borderBottomWidth: 1,
        gap: theme.space.xs,
      }}
    >
      {children}
    </View>
  );
}

export function CreationActions({ children }: PropsWithChildren) {
  const { theme } = useTheme();
  return <View style={makeStyles(theme).creationActions}>{children}</View>;
}
export function Body({ children }: PropsWithChildren) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return <Text style={styles.body}>{children}</Text>;
}
export function Heading({
  children,
  focus = false,
}: PropsWithChildren<{ focus?: boolean }>) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const id = useId();
  const wide = useContentWidth() >= 900;
  useEffect(() => {
    if (focus && Platform.OS === 'web') document.getElementById(id)?.focus();
  }, [focus, id]);
  return (
    <Text
      nativeID={id}
      tabIndex={focus && Platform.OS === 'web' ? -1 : undefined}
      accessibilityRole="header"
      aria-level={2}
      style={[styles.heading, wide && { fontSize: 22, lineHeight: 30 }]}
    >
      {children}
    </Text>
  );
}
export function SectionTitle({
  children,
  icon,
}: PropsWithChildren<{ icon: IconName }>) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.sectionTitle}>
      <Icon name={icon} />
      <View style={styles.flex}>
        <Heading>{children}</Heading>
      </View>
    </View>
  );
}
export function Badge({ label }: { label: string }) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{label}</Text>
    </View>
  );
}
export function Avatar({
  name,
  size = 44,
  fallbackIcon,
  owner,
  version,
  preview,
}: {
  name: string;
  size?: number;
  fallbackIcon?: IconName;
  owner?: string;
  version?: string | null;
  preview?: string;
}) {
  const path =
    owner && version ? 'avatars/' + owner + '/' + version + '.jpg' : null;
  const [photo, setPhoto] = useState<{ path: string; uri: string } | null>(
    null,
  );
  useEffect(() => {
    if (!path || preview) return;
    let alive = true;
    const renew = async () => {
      try {
        const { data, error } = await client().functions.invoke(
          'profile-avatar?mode=read&path=' + encodeURIComponent(path),
          { body: {} },
        );
        const signedPath = data?.path;
        const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
        if (alive)
          setPhoto(
            !error &&
              base &&
              typeof signedPath === 'string' &&
              signedPath.startsWith(
                '/storage/v1/object/sign/club-private/avatars/',
              )
              ? { path, uri: new URL(signedPath, base).href }
              : null,
          );
      } catch {
        if (alive) setPhoto(null);
      }
    };
    void renew();
    const timer = setInterval(() => void renew(), 105000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [path, preview]);
  const uri = preview || (photo?.path === path ? photo?.uri : null);
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('')
    .toUpperCase();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityLabel={name}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          onError={() => setPhoto(null)}
        />
      ) : fallbackIcon ? (
        <Icon
          name={fallbackIcon}
          size={size * 0.55}
          color={theme.color.primary}
        />
      ) : (
        <Text style={styles.initials}>{initials || 'M'}</Text>
      )}
    </View>
  );
}
export function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      <Icon name={icon} color={theme.color.muted} />
    </MotionPressable>
  );
}
export function Notice({
  text,
  error = false,
  tone = 'info',
}: {
  tone?: 'info' | 'success' | 'warning' | 'pending' | 'danger';
  text: string;
  error?: boolean;
}) {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const danger = error || tone === 'danger';
  const palette = tone === 'danger' ? 'info' : tone;
  const success = !danger && tone === 'success';
  const notice = (
    <Text
      accessibilityRole={danger ? 'alert' : 'text'}
      accessibilityLiveRegion={danger ? 'assertive' : 'polite'}
      style={[
        styles.notice,
        {
          color: theme.color[`${palette}Text`],
          backgroundColor: theme.color[`${palette}Surface`],
        },
        danger && styles.error,
        success && { paddingLeft: 38 },
      ]}
    >
      {t(text)}
    </Text>
  );
  return success ? (
    <View key={text}>
      {notice}
      <View
        pointerEvents="none"
        accessible={false}
        aria-hidden
        style={{ position: 'absolute', left: 12, top: '50%', marginTop: -9 }}
      >
        <AnimatedMark active success={1}>
          <Icon name="check" size={18} color={theme.color.successText} />
        </AnimatedMark>
      </View>
      <SuccessBurst />
    </View>
  ) : (
    notice
  );
}
export function Loading() {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  return (
    <View
      style={[styles.loading, { gap: 12 }]}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
    >
      {reduced ? (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {t('Loading')}
        </Text>
      ) : (
        <ActivityIndicator
          accessibilityLabel={t('Loading')}
          color={theme.color.primary}
          size="large"
        />
      )}
      {[100, 80, 60].map((width) => (
        <View
          key={width}
          accessible={false}
          style={{
            height: 12,
            width: `${width}%`,
            borderRadius: 6,
            backgroundColor: theme.color.border,
          }}
        />
      ))}
      <LoadingSweep width={width} />
    </View>
  );
}
export function Button({
  title,
  accessibilityLabel = title,
  onPress,
  busy = false,
  variant = 'primary',
  disabled = false,
  fullWidth = false,
  icon,
  expanded,
  selected,
  successPulse = 0,
}: {
  title: string;
  accessibilityLabel?: string;
  onPress: () => void;
  busy?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  fullWidth?: boolean;
  icon?: IconName;
  expanded?: boolean;
  selected?: boolean;
  successPulse?: number;
}) {
  const { t } = useLanguage();
  const reduced = useReducedMotion();
  const secondary = variant === 'secondary';
  const quiet = variant === 'ghost';
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <MotionPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{
        disabled: busy || disabled,
        busy,
        expanded,
        selected,
      }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed, hovered }) => [
        styles.button,
        { alignSelf: fullWidth && !quiet ? 'stretch' : 'flex-start' },
        variant === 'danger' && { backgroundColor: theme.color.errorSurface },
        (hovered || pressed) &&
          !disabled &&
          !busy &&
          variant === 'primary' && {
            backgroundColor: theme.color.primaryPressed,
          },
        secondary && styles.secondary,
        quiet && styles.quiet,
        !classicComponent('button') &&
          (secondary || quiet) &&
          (hovered || pressed) &&
          !disabled &&
          !busy && { backgroundColor: theme.color.subtle },
        (busy || disabled) && { backgroundColor: theme.color.disabledSurface },
      ]}
    >
      {busy && reduced ? (
        <Icon name="clock" size={20} color={theme.color.disabledText} />
      ) : busy ? (
        <ActivityIndicator color={theme.color.disabledText} size="small" />
      ) : icon ? (
        <AnimatedMark
          active={Boolean(selected || successPulse)}
          success={successPulse}
        >
          <Icon
            name={icon}
            size={20}
            color={
              disabled
                ? theme.color.disabledText
                : variant === 'danger'
                  ? theme.color.error
                  : secondary || quiet
                    ? theme.color.primary
                    : theme.color.onPrimary
            }
          />
        </AnimatedMark>
      ) : null}
      <Text
        style={[
          styles.buttonText,
          variant === 'danger' && { color: theme.color.error },
          secondary && { color: theme.color.text },
          quiet && { color: theme.color.primaryDark },
          (disabled || busy) && { color: theme.color.disabledText },
        ]}
      >
        {busy && classicComponent('button') ? t('Please wait…') : title}
      </Text>
      <SuccessBurst trigger={successPulse} color={theme.color.primary} />
    </MotionPressable>
  );
}
export function NavigationRow({
  title,
  subtitle,
  action,
  icon,
  selected,
  onPress,
  href,
  nativeID,
}: {
  title: string;
  subtitle?: string;
  action?: string;
  icon: IconName;
  selected?: boolean;
  onPress?: () => void;
  href?: Href;
  nativeID?: string;
}) {
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const content = (
    <MotionPressable
      nativeID={nativeID}
      accessibilityRole={href ? 'link' : 'button'}
      accessibilityLabel={
        Platform.OS === 'web'
          ? undefined
          : [title, subtitle, action].filter(Boolean).join(' ')
      }
      aria-pressed={selected}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={[
        selected && {
          backgroundColor: theme.color.subtle,
          borderRadius: theme.radii.sm,
        },
      ]}
    >
      <View style={styles.navRow} testID="navigation-row">
        <View style={styles.iconTile}>
          <Icon name={icon} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.navTitle}>{title}</Text>
          {Boolean(subtitle) && <Text style={styles.caption}>{subtitle}</Text>}
          {action && (
            <Text style={[styles.navTitle, { color: theme.color.primary }]}>
              {action}
            </Text>
          )}
        </View>
        <Icon
          name={selected ? 'check' : 'chevron'}
          size={18}
          color={theme.color.muted}
        />
      </View>
    </MotionPressable>
  );
  return href ? (
    <Link href={href} asChild push>
      {content}
    </Link>
  ) : (
    content
  );
}
export function Field({
  required = false,
  label,
  style,
  inputRef,
  onFocus,
  onBlur,
  hint,
  error,
  suffix,
  ...props
}: TextInputProps & {
  label: string;
  inputRef?: Ref<InputHandle>;
  required?: boolean;
  hint?: string;
  error?: string;
  suffix?: string;
}) {
  const { t } = useLanguage();
  const id = useId();
  const [focused, setFocused] = useState(false);
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {required && <Text style={styles.caption}> · {t('Required')}</Text>}
      </Text>
      <View
        testID={suffix ? 'email-pair' : undefined}
        style={suffix && styles.inputWithSuffix}
      >
        <TextInput
          {...props}
          ref={inputRef}
          accessibilityLabel={label}
          aria-required={required || undefined}
          aria-invalid={error && !classicComponent('field') ? true : undefined}
          aria-describedby={
            [
              error && id + '-error',
              hint && id + '-hint',
              suffix && id + '-suffix',
            ]
              .filter(Boolean)
              .join(' ') || undefined
          }
          placeholderTextColor={theme.color.muted}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.input,
            props.editable === false && styles.readOnly,
            focused && styles.focused,
            Boolean(error) && { borderColor: theme.color.error },
            suffix && styles.suffixInput,
            style,
          ]}
        />
        {suffix && (
          <Text nativeID={id + '-suffix'} style={styles.inputSuffix}>
            {suffix}
          </Text>
        )}
      </View>
      {hint && (
        <Text nativeID={id + '-hint'} style={styles.caption}>
          {hint}
        </Text>
      )}
      {error && (
        <View nativeID={id + '-error'}>
          <Notice text={error} error />
        </View>
      )}
    </View>
  );
}
export function SchoolEmailField({
  value = '',
  onChangeText,
  ...props
}: Omit<React.ComponentProps<typeof Field>, 'label' | 'suffix'>) {
  const { t } = useLanguage();
  return (
    <Field
      {...props}
      label={t('School email')}
      hint={
        props.hint ??
        t('Enter the part before @ or paste your full school email.')
      }
      value={schoolEmailInput(value)}
      onChangeText={(text) => onChangeText?.(schoolEmailInput(text))}
      suffix={SCHOOL_EMAIL_SUFFIX}
      autoCapitalize="none"
      keyboardType="email-address"
      autoComplete="email"
      autoCorrect={false}
    />
  );
}
export function PasswordField({
  label,
  value,
  onChangeText,
  editable = true,
  creating = false,
  error,
  action,
  inputRef,
  onSubmitEditing,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  editable?: boolean;
  creating?: boolean;
  error?: string;
  action?: React.ReactNode;
  inputRef?: React.RefObject<InputHandle | null>;
  onSubmitEditing?: () => void;
}) {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const ownRef = useRef<InputHandle>(null);
  const ref = inputRef ?? ownRef;
  const hintId = useId();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <View style={styles.field}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
        }}
      >
        <Text style={styles.label}>{label}</Text>
        {action}
      </View>
      <View style={styles.passwordWrap}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [error && hintId + '-error', creating && hintId]
              .filter(Boolean)
              .join(' ') || undefined
          }
          value={value}
          onChangeText={onChangeText}
          editable={editable}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={creating ? 'new-password' : 'current-password'}
          returnKeyType="go"
          onSubmitEditing={editable ? onSubmitEditing : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            styles.input,
            styles.passwordInput,
            !!error && { borderColor: theme.color.error },
            !editable && styles.readOnly,
            focused && styles.focused,
          ]}
        />
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel={visible ? t('Hide password') : t('Show password')}
          accessibilityState={{ disabled: !editable }}
          disabled={!editable}
          onPress={() => {
            setVisible(!visible);
            ref.current?.focus();
          }}
          style={[styles.passwordToggle, visible && styles.eyeActive]}
        >
          <Icon
            name={visible ? 'eyeOff' : 'eye'}
            size={21}
            color={visible ? theme.color.primary : theme.color.muted}
          />
        </MotionPressable>
      </View>
      {error && (
        <View nativeID={hintId + '-error'}>
          <Notice error text={error} />
        </View>
      )}
      {creating && (
        <Text nativeID={hintId} style={styles.caption}>
          {t('At least 8 characters')}
        </Text>
      )}
    </View>
  );
}
export function AuthSteps({ step }: { step: 1 | 2 }) {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  return (
    <View
      style={styles.steps}
      accessibilityLabel={t('Step {step} of 2').replace('{step}', String(step))}
    >
      {['Account', 'Verify email'].map((label, index) => (
        <View key={label} style={styles.step}>
          <View
            style={[styles.stepNumber, step >= index + 1 && styles.stepActive]}
          >
            {step > index + 1 ? (
              <Icon name="check" size={14} color={theme.color.onPrimary} />
            ) : (
              <Text
                style={[
                  styles.stepDigit,
                  step >= index + 1 && { color: theme.color.onPrimary },
                ]}
              >
                {index + 1}
              </Text>
            )}
          </View>
          <Text
            style={[
              styles.stepText,
              step === index + 1 && {
                color: theme.color.text,
                fontWeight: '700',
              },
            ]}
          >
            {t(label)}
          </Text>
          {index === 0 && <View style={styles.stepLine} />}
        </View>
      ))}
    </View>
  );
}
