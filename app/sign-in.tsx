import { useFieldProblem } from '../src/features/account/field-problem';
import { signinDestination } from '../src/navigation/routes';
import { useLanguage } from '../src/locales/provider';
import { useBusy } from '../src/features/busy';
import { Redirect, Link, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTheme } from '../src/theme/provider';
import { Platform, View } from 'react-native';

import {
  Button,
  Body,
  Notice,
  Screen,
  PasswordField,
  SchoolEmailField,
} from '../src/components/ui';
import { useSession } from '../src/features/session';
import { client, configured } from '../src/lib/supabase';
import {
  errorMessage,
  isSchoolEmail,
  SCHOOL_EMAIL_HINT,
  completeSchoolEmail,
} from '../src/lib/validation';

export default function SignIn() {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const linkStyle = {
    fontFamily: theme.font,
    fontSize: 16,
    fontWeight: '600',
    color: theme.color.primaryDark,
    textDecorationLine: 'underline',
    lineHeight: 24,
    paddingVertical: 10,
  } as const;
  const params = useLocalSearchParams();
  const { session, recovery } = useSession();

  const fields = useFieldProblem();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, start, finish } = useBusy();
  const [error, setError] = useState('');
  useEffect(() => {
    if (Platform.OS === 'web') performance.mark('microhub:sign-in-ready');
  }, []);
  if (!configured) return <Redirect href="/" />;
  if (recovery) return <Redirect href="/recover" />;
  if (session) return <Redirect href={signinDestination(params)} />;
  const login = async () => {
    setError('');
    fields.clear();
    if (!isSchoolEmail(completeSchoolEmail(email))) {
      fields.report('email', SCHOOL_EMAIL_HINT);
      return;
    }
    if (!password) {
      fields.report('password', 'Enter your password.');
      return;
    }
    if (!start()) return;
    try {
      const { error } = await client().auth.signInWithPassword({
        email: completeSchoolEmail(email),
        password,
      });
      if (error) throw error;
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      finish();
    }
  };
  return (
    <Screen auth title={t('Sign in to MicroHub')}>
      <SchoolEmailField
        value={email}
        {...fields.bind('email', setEmail)}
        editable={!busy}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => fields.password.current?.focus()}
      />
      <PasswordField
        action={
          !busy && (
            <Link href="/recover" style={linkStyle}>
              {t('Reset password')}
            </Link>
          )
        }

        onSubmitEditing={() => void login()}
        label={t('Password')}
        value={password}
        {...fields.bind('password', setPassword)}
        editable={!busy}
      />
      {Boolean(error) && <Notice error text={t(error)} />}
      <Button
        fullWidth
        title={t('Sign in')}
        busy={busy}
        onPress={() => void login()}
      />
      <View
        style={{
          borderTopWidth: 1,
          borderColor: theme.color.border,
          paddingTop: 4,
        }}
      >
        {!busy && (
          <Link href="/register" style={linkStyle}>
            {t('Create a school account')}
          </Link>
        )}
        <Body>
          {t(
            'Verify your school email, then request membership. Approval is separate.',
          )}
        </Body>
      </View>
    </Screen>
  );
}
