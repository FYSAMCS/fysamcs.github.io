import {
  useContext,
  useState,
  type PropsWithChildren,
  type ReactNode,
  type Ref,
} from 'react';
import {
  View,
  Text,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
  type ScrollViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/provider';
import { useLanguage } from '../../locales/provider';
import { EditorActionHost } from './editor-actions';
import {
  ContentWidth,
  ShellContext,
  layoutWidths,
  usingLegacyScreen,
  type Layout,
} from './layout-context';
import { Campus } from '../illustrations/campus';
import { ThemePicker } from '../theme-picker';
import './workspace-styles';
import { Reveal, useRouteMotion } from '../motion';
import { Icon } from '../icon';
import { makeStyles } from '../ui-styles';

export type ScreenProps = PropsWithChildren<{
  title: string;
  subtitle?: string;
  auth?: boolean;
  header?: React.ReactNode;
  dashboard?: boolean;
  size?: 'reading' | 'workspace' | 'data';
  layout?: Layout;
  wideEditor?: boolean;
  immediate?: boolean;
  scrollRef?: Ref<React.ComponentRef<typeof ScrollView>>;
  onScroll?: ScrollViewProps['onScroll'];
}>;

function ScreenBody({ children }: PropsWithChildren) {
  return children;
}
export function ScreenFrame({
  brand,
  languageControl,
  children,
  title,
  subtitle,
  auth = false,
  header,
  dashboard = false,
  size = 'reading',
  layout,
  wideEditor = false,
  immediate,
  scrollRef,
  onScroll,
}: ScreenProps & { brand: ReactNode; languageControl: ReactNode }) {
  const { t } = useLanguage();
  const motionRoute = useRouteMotion();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { width } = useWindowDimensions();
  const shell = useContext(ShellContext);
  const [legacy] = useState(() => usingLegacyScreen(shell.workspace));
  const [measured, setMeasured] = useState(0);
  const screenWidth = shell.width || width;
  const desktop = screenWidth >= 960;
  const sideAuth = auth && desktop && Platform.OS !== 'web';
  const gutters =
    screenWidth >= 1280 ? 48 : desktop ? 32 : screenWidth >= 600 ? 24 : 16;
  const kind =
    layout ??
    (auth
      ? 'authentication'
      : dashboard
        ? 'dashboard'
        : size === 'data'
          ? 'administration'
          : size === 'workspace'
            ? 'list'
            : 'detail');
  const maxWidth = auth
    ? 960
    : legacy
      ? theme.measure[size]
      : wideEditor && screenWidth >= 900
        ? 1120
        : layoutWidths[kind];
  const contentWidth = Math.min(
    measured || Math.max(0, screenWidth - gutters * 2),
    maxWidth,
  );

  const FooterLayout =
    kind === 'editor' && !legacy ? EditorActionHost : ScreenBody;
  const masthead = !shell.active && (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        flexWrap: 'wrap',
        width: '100%',
        maxWidth,
        alignSelf: 'center',
      }}
    >
      <View style={{ flexGrow: 1, minWidth: 140 }}>{header ?? brand}</View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
          maxWidth: '100%',
        }}
      >
        {languageControl}
        {auth && <ThemePicker compact short />}
      </View>
    </View>
  );
  return (
    <SafeAreaView
      style={styles.safe}
      edges={
        shell.active
          ? shell.bottomNavigation
            ? ['left', 'right']
            : ['bottom', 'left', 'right']
          : ['top', 'bottom', 'left', 'right']
      }
    >
      <KeyboardAvoidingView
        style={styles.safe}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <FooterLayout>
          <ScrollView
            ref={scrollRef}
            onScroll={onScroll}
            scrollEventThrottle={onScroll ? 16 : undefined}
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            contentContainerStyle={[
              styles.scroll,
              { paddingHorizontal: gutters },
              auth && { paddingTop: 0 },
            ]}
          >
            {auth && !shell.active && (
              <View
                style={{
                  marginHorizontal: -gutters,
                  paddingHorizontal: gutters,
                  paddingVertical: 12,
                  backgroundColor: theme.color.masthead,
                }}
              >
                {masthead}
              </View>
            )}
            <Reveal
              testID="screen-content"
              variant="page"
              trigger={motionRoute?.key}
              direction={motionRoute?.direction}
              fullOpacity={immediate}
              style={{
                width: '100%',
                maxWidth,
                alignSelf: 'center',
                gap: 20,
              }}
            >
              {!auth && masthead}
              <View
                testID={auth ? 'access-layout' : undefined}
                style={{
                  flexDirection: sideAuth ? 'row' : 'column',
                  gap: auth ? 24 : 16,
                  alignItems: auth ? 'center' : 'stretch',
                  paddingTop: auth ? 24 : 0,
                }}
              >
                {auth && !shell.active && (
                  <View
                    testID="operator"
                    style={{
                      width: '100%',
                      maxWidth: 440,
                      gap: 8,
                      ...(sideAuth ? { flex: 1 } : {}),
                    }}
                  >
                    <Text
                      testID="school-name"
                      style={[
                        styles.title,
                        {
                          fontSize: sideAuth ? 40 : 30,
                          lineHeight: sideAuth ? 48 : 38,
                        },
                      ]}
                    >
                      {t('Foon Yew High School Seri Alam')}
                    </Text>
                    <Text
                      style={[
                        styles.heading,
                        { color: theme.color.primaryDark },
                      ]}
                    >
                      {t('Computer Society')}
                    </Text>
                    <Text style={[styles.body, { maxWidth: 380 }]}>
                      {t(
                        'MicroHub brings attendance, club updates and learning resources together.',
                      )}
                    </Text>
                    {(sideAuth || Platform.OS === 'web') && (
                      <View
                        testID="campus-art"
                        pointerEvents="none"
                        aria-hidden
                        style={{ marginTop: 24 }}
                      >
                        <Campus width={256} height={154} />
                      </View>
                    )}
                  </View>
                )}
                <View
                  testID={auth ? 'access-form' : undefined}
                  style={[
                    { gap: 16, minWidth: 0 },
                    auth && { width: '100%', maxWidth: 440 },
                    sideAuth && { flex: 1 },
                  ]}
                >
                  <View style={{ gap: 8 }}>
                    <Text
                      testID="screen-title"
                      aria-level={1}
                      tabIndex={Platform.OS === 'web' ? -1 : undefined}
                      accessibilityRole="header"
                      style={[
                        styles.title,
                        desktop && { fontSize: 30, lineHeight: 38 },
                      ]}
                    >
                      {title}
                    </Text>
                    {Boolean(subtitle) && (
                      <Text style={styles.body}>{subtitle}</Text>
                    )}
                  </View>
                  <View
                    onLayout={(event) =>
                      setMeasured(event.nativeEvent.layout.width)
                    }
                    style={{ gap: auth ? 12 : 20, minWidth: 0 }}
                  >
                    <ContentWidth.Provider value={contentWidth}>
                      {children}
                    </ContentWidth.Provider>
                  </View>
                  {auth && (
                    <View style={styles.privacy}>
                      <Icon name="shield" size={16} />
                      <Text style={styles.caption}>
                        {t('Private club · Verified school accounts')}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            </Reveal>
          </ScrollView>
        </FooterLayout>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
