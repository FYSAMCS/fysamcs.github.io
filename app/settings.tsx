import { Credits } from '../src/features/account/credits';
import { returnToSource } from '../src/navigation/history';
import { useLanguage } from '../src/locales/provider';
import { Choices } from '../src/components/form-controls';
import { useMotionPreference } from '../src/components/motion';
import { ThemePicker } from '../src/components/theme-picker';
import { SignOut } from '../src/features/account/sign-out';
import { accountV2 } from '../src/features/account/layout';
import { routeHref } from '../src/navigation/routes';
import { router } from 'expo-router';
import { Access } from '../src/features/access';
import {
  Body,
  Button,
  Card,
  LanguageToggle,
  NavigationRow,
  Screen,
  SectionTitle,
} from '../src/components/ui';
const classic = accountV2('settings');
export default function Settings() {
  const { t } = useLanguage();
  const { preference, setPreference } = useMotionPreference();
  return (
    <Screen
      layout="settings"
      title={t('Settings')}
      subtitle={t('Your MicroHub experience.')}
    >
      <Access route="settings">
        {(identity) => (
          <>
            <Card>
              <SectionTitle icon="settings">
                {t('Appearance & language')}
              </SectionTitle>
              <Body>{t('Choose your look. System follows your device.')}</Body>
              <ThemePicker />
              <Body>{t('Motion effects')}</Body>
              <Choices
                label={t('Motion effects')}
                items={[
                  ['system', t('Follow system')],
                  ['reduced', t('Reduce motion')],
                ]}
                value={preference}
                onChange={(choice) =>
                  setPreference(choice === 'reduced' ? 'reduced' : 'system')
                }
              />
              {!classic && <LanguageToggle />}
            </Card>
            <Card>
              <SectionTitle icon="shield">
                {t('Account & privacy')}
              </SectionTitle>
              <Body>
                {t(
                  'Your school email verifies your identity. Club access is managed separately by your administrators.              ',
                )}
              </Body>
              {classic ? (
                <>
                  <Button
                    title={t('Edit profile')}
                    variant="secondary"
                    onPress={() => router.push('/profile')}
                  />
                  <Button
                    title={t('Privacy requests')}
                    variant="secondary"
                    onPress={() =>
                      router.push({
                        pathname: '/club-tools',
                        params: { section: 'privacy' },
                      })
                    }
                  />
                </>
              ) : (
                <>
                  <NavigationRow
                    icon="user"
                    title={t('Edit profile')}
                    href={routeHref('profile')}
                  />
                  <NavigationRow
                    icon="shield"
                    title={t('Privacy requests')}
                    href={routeHref('club-tools', { section: 'privacy' })}
                  />
                  <NavigationRow
                    icon="shield"
                    title={t('Reset password')}
                    href={routeHref('recover')}
                  />
                </>
              )}
            </Card>
            {!classic && <SignOut />}
          </>
        )}
      </Access>
      <Button
        title={t('Back to All Tools')}
        variant="secondary"
        onPress={() => returnToSource('settings')}
      />
      <Credits />
    </Screen>
  );
}
