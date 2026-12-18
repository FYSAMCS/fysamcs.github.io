import { IdentityProvider } from '../src/features/identity';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { routeTitle } from '../src/navigation/routes';
import { LanguageProvider, useLanguage } from '../src/locales/provider';
import { MotionProvider, RouteMotionProvider } from '../src/components/motion';
import { ThemeProvider, useTheme } from '../src/theme/provider';
import { AppShell } from '../src/components/app-shell';
import {
  Stack,
  useGlobalSearchParams,
  usePathname,
  useRootNavigationState,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from '../src/features/session';
function Navigation() {
  const { theme, dark } = useTheme();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const { id } = params;
  const { t } = useLanguage();
  const title = t(routeTitle(pathname, params)) + ' · MicroHub';
  useEffect(() => {
    if (Platform.OS === 'web') document.title = title;
  }, [title]);
  const root = useRootNavigationState();
  const detail = typeof id === 'string' && id.length > 0;
  return (
    <RouteMotionProvider
      pathname={pathname}
      routeKey={JSON.stringify([
        pathname,
        id,
        params.view,
        params.section,
        params.scope,
        params.page,
        params.day,
      ])}
      detail={detail}
      depth={root?.index ?? 0}
    >
      <AppShell>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            contentStyle: { backgroundColor: theme.color.background },
            headerShown: false,
            animation: 'none',
          }}
        />
      </AppShell>
    </RouteMotionProvider>
  );
}
export default function Layout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LanguageProvider>
          <MotionProvider>
            <SessionProvider>
              <IdentityProvider>
                <Navigation />
              </IdentityProvider>
            </SessionProvider>
          </MotionProvider>
        </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
