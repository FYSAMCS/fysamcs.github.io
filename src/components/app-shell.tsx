import { useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Link, useGlobalSearchParams, usePathname } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSession } from '../features/session';
import { useIdentity } from '../features/identity';
import { useLanguage } from '../locales/provider';
import {
  routeForPath,
  routeHref,
  routes,
  type RouteId,
} from '../navigation/routes';
import { useTheme } from '../theme/provider';
import { ClubHeader } from './dashboard';
import { Icon } from './icon';
import { MotionPressable, NavMarker, useReducedMotion } from './motion';
import { ThemePicker } from './theme-picker';
import { Button, IconButton, LanguageToggle } from './ui';
import { ShellContext, legacyShell } from './layouts/layout-context';
import { workNavigation } from './work-navigation';
import { LegacyAppShell } from './legacy-app-shell';

const headerHeight = 60;
const primary = workNavigation.map((entry) => entry.id);
const desktopTools = [
  ...primary,
  'announcements',
  'calendar',
  'community',
] as const;
const navigationPreference = 'microhub.desktopNavigationCollapsed';

const editors = new Set<RouteId>([
  'resource-editor',
  'event-editor',
  'announcement-editor',
  'attendance-new',
]);

function useKeyboard() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const viewport = window.visualViewport;
      const update = () =>
        setHeight(
          viewport &&
            viewport.scale === 1 &&
            window.innerHeight - viewport.height > 125
            ? viewport.height
            : 0,
        );
      viewport?.addEventListener('resize', update);
      return () => viewport?.removeEventListener('resize', update);
    }
    const show = Keyboard.addListener('keyboardDidShow', () => setHeight(1));
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

function skipToMain() {
  const main = document.getElementById('workspace-main');
  main?.focus();
}

function ResponsiveShell({ children }: PropsWithChildren) {
  const { width, fontScale, height } = useWindowDimensions();
  const [menu, setMenu] = useState(false);
  const { session, recovery, loading: restoring } = useSession();
  const { identity } = useIdentity();
  const pathname = usePathname();
  const { section } = useGlobalSearchParams();
  const reduced = useReducedMotion();
  const { theme } = useTheme();
  const { t } = useLanguage();
  const [collapsed, setCollapsed] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(navigationPreference) === 'true';
    } catch {
      return false;
    }
  });
  const keyboardHeight = useKeyboard();
  const current = routeForPath(pathname);
  const workspace =
    current === 'club-tools' && (section === 'rewards' || section === 'privacy')
      ? 'account'
      : current && routes[current].workspace;
  const active = Boolean(session && !recovery && workspace !== 'auth');
  const member = identity?.member && identity.profile.status === 'active';
  const phone = width < 640;
  const desktop = width >= 1024;
  const compactMenu = phone && (width < 360 || fontScale > 1.2 || height < 400);
  const menuKey = compactMenu && member ? pathname : null;
  const [previousMenuKey, setPreviousMenuKey] = useState(menuKey);
  if (previousMenuKey !== menuKey) {
    setPreviousMenuKey(menuKey);
    setMenu(false);
  }
  const rail = !desktop || collapsed;
  const editing = phone && Boolean(current && editors.has(current));
  const side = Boolean(active && member && !phone);
  const sideWidth = side ? (rail ? 64 : 208) : 0;
  const contentWidth = width - sideWidth;
  const bottomNavigation = Boolean(
    active && member && phone && !editing && !keyboardHeight,
  );
  const context = useMemo(
    () => ({ width: contentWidth, active, workspace, bottomNavigation }),
    [contentWidth, active, workspace, bottomNavigation],
  );
  useEffect(() => {
    if (Platform.OS !== 'web' || !active) return;
    const frame = requestAnimationFrame(() => {
      const main = document.getElementById('workspace-main');
      const headings = [
        ...(main?.querySelectorAll<HTMLElement>(
          '[data-testid="screen-title"]',
        ) ?? []),
      ];
      headings
        .reverse()
        .find((item) => item.getClientRects().length > 0)
        ?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, active]);
  const entries: RouteId[] = desktop
    ? [
        ...desktopTools,
        ...(identity?.role === 'super_admin' ? ['club-admin' as const] : []),
        ...(identity && identity.role !== 'member'
          ? ['administration' as const]
          : []),
      ]
    : primary;

  function toggleNavigation() {
    setCollapsed(!collapsed);
    if (Platform.OS === 'web') {
      try {
        window.localStorage.setItem(navigationPreference, String(!collapsed));
      } catch {
        // The current session still keeps its sidebar preference.
      }
    }
  }
  const activeEntry =
    current && entries.includes(current)
      ? current
      : workspace === 'learning' || workspace === 'attendance'
        ? workspace
        : current === 'members'
          ? 'groups'
          : workspace === 'home'
            ? 'home'
            : 'more';
  const [entryPositions, setEntryPositions] = useState<
    Partial<Record<RouteId, { y: number; height: number }>>
  >({});
  const marker =
    activeEntry && entries.some((entry) => entry === activeEntry)
      ? entryPositions[activeEntry as RouteId]
      : undefined;
  const items = entries.map((id) => {
    const entry = routes[id];
    const selected = activeEntry === id;
    return (
      <Link
        key={id}
        href={routeHref(id === 'learning' ? 'resources' : id)}
        asChild
      >
        <MotionPressable
          accessibilityRole="link"
          onPress={compactMenu ? () => setMenu(false) : undefined}
          accessibilityLabel={t('Go to') + ' ' + t(entry.title)}
          accessibilityState={{ selected }}
          aria-current={selected ? 'page' : undefined}
          onLayout={
            !phone
              ? ({
                  nativeEvent: {
                    layout: { y, height },
                  },
                }) =>
                  setEntryPositions((previous) =>
                    previous[id]?.y === y && previous[id]?.height === height
                      ? previous
                      : { ...previous, [id]: { y, height } },
                  )
              : undefined
          }
          style={{
            flex: phone && !compactMenu ? 1 : undefined,
            minWidth: 0,
            minHeight: 48,
            gap: phone || rail ? 3 : 10,
            flexDirection: !compactMenu && (phone || rail) ? 'column' : 'row',
            alignItems: 'center',
            justifyContent:
              !compactMenu && (phone || rail) ? 'center' : 'flex-start',
            padding: phone || rail ? 3 : 8,
            borderRadius: 10,
            backgroundColor: selected ? theme.color.selected : 'transparent',
          }}
        >
          <Icon
            name={entry.icon}
            size={21}
            color={selected ? theme.color.primary : theme.color.muted}
          />
          {(!desktop || !rail) && (
            <Text
              style={{
                color: selected ? theme.color.primaryDark : theme.color.text,
                fontSize: compactMenu ? 16 : phone ? 11 : rail ? 10 : 14,
                fontWeight: selected ? '700' : '500',
                textAlign: phone || rail ? 'center' : 'left',
                flexShrink: 1,
              }}
            >
              {t(entry.title)}
            </Text>
          )}
        </MotionPressable>
      </Link>
    );
  });
  return (
    <ShellContext.Provider value={context}>
      <View
        style={{
          flex: 1,
          maxHeight:
            Platform.OS === 'web' && keyboardHeight
              ? keyboardHeight
              : undefined,
          flexDirection: 'row',
          backgroundColor: theme.color.background,
        }}
      >
        {Platform.OS === 'web' && <SkipLink label={t('Skip to content')} />}
        {side && (
          <SafeAreaView
            key="sidebar"
            edges={['top', 'bottom', 'left']}
            accessibilityRole="navigation"
            accessibilityLabel={t('Main navigation')}
            testID={desktop ? 'desktop-sidebar' : 'tablet-rail'}
            style={{
              width: sideWidth,
              borderRightWidth: 1,
              borderColor: theme.color.border,
              backgroundColor: theme.color.surface,
              paddingHorizontal: rail ? 3 : 7,
            }}
          >
            {desktop && (
              <IconButton
                icon="more"
                label={t(
                  collapsed ? 'Expand navigation' : 'Collapse navigation',
                )}
                onPress={toggleNavigation}
              />
            )}
            <ScrollView contentContainerStyle={{ gap: 4, paddingVertical: 8 }}>
              {items}
              {marker && (
                <NavMarker
                  y={marker.y + (marker.height - 24) / 2}
                  height={24}
                />
              )}
            </ScrollView>
          </SafeAreaView>
        )}
        <View key="content" style={{ flex: 1, minWidth: 0 }}>
          {restoring && !active && current === 'home' && (
            <View aria-hidden style={{ height: headerHeight + 1 }} />
          )}
          {active && (
            <SafeAreaView
              key="header"
              edges={['top', 'left', 'right']}
              style={{
                backgroundColor: theme.color.surface,
                borderBottomWidth: 1,
                borderColor: theme.color.border,
                paddingHorizontal: 12,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  minHeight: headerHeight,
                  flexWrap: 'wrap',
                }}
              >
                <View style={{ flex: 1, minWidth: 144 }}>
                  <ClubHeader
                    identity={identity}
                    compact
                    context={
                      workspace && workspace !== 'tools' && workspace !== 'auth'
                        ? t(
                            routes[
                              workspace === 'account' ? 'settings' : workspace
                            ].title,
                          )
                        : undefined
                    }
                  />
                </View>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    marginLeft: 6,
                    flexWrap: 'wrap',
                  }}
                >
                  {Platform.OS === 'web' && <ThemePicker compact short />}
                  <LanguageToggle />
                </View>
              </View>
            </SafeAreaView>
          )}
          <View
            key="main"
            nativeID="workspace-main"
            accessibilityRole="main"
            tabIndex={Platform.OS === 'web' ? -1 : undefined}
            style={{ flex: 1, minHeight: 0 }}
          >
            {children}
          </View>
          {bottomNavigation && (
            <SafeAreaView
              key="bottom"
              testID="phone-navigation"
              accessibilityRole="navigation"
              accessibilityLabel={t('Main navigation')}
              edges={['bottom', 'left', 'right']}
              style={{
                backgroundColor: theme.color.surface,
                borderTopWidth: 1,
                borderColor: theme.color.border,
              }}
            >
              {compactMenu ? (
                <View nativeID="compact-navigation" style={{ padding: 4 }}>
                  <Button
                    icon="more"
                    fullWidth
                    variant="secondary"
                    title={t('Menu') + ' · ' + t(routes[activeEntry].title)}
                    expanded={menu}
                    onPress={() => setMenu(true)}
                  />
                  <Modal
                    animationType={reduced ? 'none' : 'fade'}
                    transparent
                    visible={menu}
                    onRequestClose={() => setMenu(false)}
                  >
                    <View
                      style={{
                        flex: 1,
                        justifyContent: 'flex-end',
                        backgroundColor: theme.color.overlay,
                      }}
                    >
                      <SafeAreaView
                        style={{
                          backgroundColor: theme.color.surface,
                          maxHeight: '95%',
                        }}
                      >
                        <ScrollView
                          contentContainerStyle={{ padding: 16, gap: 4 }}
                        >
                          <Button
                            title={t('Close menu')}
                            variant="ghost"
                            onPress={() => setMenu(false)}
                          />
                          {items}
                        </ScrollView>
                      </SafeAreaView>
                    </View>
                  </Modal>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', padding: 3 }}>
                  {items}
                </View>
              )}
            </SafeAreaView>
          )}
        </View>
      </View>
    </ShellContext.Provider>
  );
}

function SkipLink({ label }: { label: string }) {
  const [focused, setFocused] = useState(false);
  const { theme } = useTheme();
  return (
    <a
      href="#workspace-main"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={(event) => {
        event.preventDefault();
        skipToMain();
      }}
      style={{
        position: 'absolute',
        top: focused ? 8 : -1000,
        left: 8,
        zIndex: 2,
        padding: 10,
        color: theme.color.primary,
        backgroundColor: theme.color.surface,
      }}
    >
      {label}
    </a>
  );
}

export const AppShell = legacyShell ? LegacyAppShell : ResponsiveShell;
