import { IdentityProvider } from '../src/features/identity';
import { LanguageProvider } from '../src/locales/provider';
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
  const { id } = useGlobalSearchParams();
  const root = useRootNavigationState();
  const detail = typeof id === 'string' && id.length > 0;
  return (
    <RouteMotionProvider
      routeKey={pathname + (detail ? '/' + id : '')}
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
