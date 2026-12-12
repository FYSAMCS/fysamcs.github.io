import { useFieldProblem } from '../src/features/account/field-problem';
import { useLanguage } from '../src/locales/provider';
import { useBusy } from '../src/features/busy';
import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import {
  Button,
  Field,
  Notice,
  Screen,
  PasswordField,
  SchoolEmailField,
  AuthSteps,
  Body,
} from '../src/components/ui';
import { client } from '../src/lib/supabase';
import { accountV2 } from '../src/features/account/layout';
import { useSession } from '../src/features/session';
import {
  errorMessage,
  isSchoolEmail,
  SCHOOL_EMAIL_HINT,
  passwordError,
  completeSchoolEmail,
  validOtp,
} from '../src/lib/validation';
export default function Register() {
  const { t } = useLanguage();
  const { recovery } = useSession();

  const fields = useFieldProblem();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [resume, setResume] = useState(false);
  const [sent, setSent] = useState(false);
  const { busy, start, finish } = useBusy();
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  if (recovery) return <Redirect href="/recover" />;
  const submit = async () => {
    setMessage('');
    fields.clear();
    setFailed(false);
    if (!start()) return;
    try {
      if (!isSchoolEmail(completeSchoolEmail(email)))
        return fields.report('email', SCHOOL_EMAIL_HINT);
      if (resume && !sent) {
        setEmail(completeSchoolEmail(email));
        setSent(true);
        return;
      }
      if (sent) {
        if (!validOtp(token))
          return fields.report(
            'code',
            'Enter the six-digit verification code.',
          );
        const { error } = await client().auth.verifyOtp({
          email: completeSchoolEmail(email),
          token,
          type: 'signup',
        });
        if (error?.code === 'otp_expired') {
          return fields.report(
            'code',
            'This code is invalid or expired. Try again or request a new one.',
          );
        }
        if (error) throw error;
        router.replace('/');
      } else {
        const invalidPassword = passwordError(password);
        if (invalidPassword) return fields.report('password', invalidPassword);
        const { error } = await client().auth.signUp({
          email: completeSchoolEmail(email),
          password,
        });
        if (error) throw error;
        setEmail(completeSchoolEmail(email));
        setSent(true);
        setPassword('');
      }
    } catch (error) {
      setFailed(true);
      setMessage(errorMessage(error));
    } finally {
      finish();
    }
  };
  const resend = async () => {
    if (!start()) return;
    setMessage('');
    fields.clear();
    setFailed(false);
    try {
      const { error } = await client().auth.resend({
        type: 'signup',
        email: completeSchoolEmail(email),
      });
      if (error) throw error;
      setToken('');
      setMessage('A new code has been requested. Check your inbox.');
    } catch (error) {
      setFailed(true);
      setMessage(errorMessage(error));
    } finally {
      finish();
    }
  };
  return (
    <Screen
      auth
      title={
        sent
          ? t('Verify your email')
          : resume
            ? t('Resume verification')
            : t('Join your club')
      }
      subtitle={t(
        resume && !sent
          ? 'Enter the email that received your code.'
          : sent && !accountV2('register')
            ? 'Check your school email to finish creating your account.'
            : 'Your school email establishes your identity. Membership is approved separately.',
      )}
    >
      <AuthSteps step={sent ? 2 : 1} />
      <SchoolEmailField
        value={email}
        {...fields.bind('email', setEmail)}
        editable={!sent && !busy}
        returnKeyType={resume ? 'go' : 'next'}
        submitBehavior="submit"
        onSubmitEditing={() => {
          if (resume) void submit();
          else fields.password.current?.focus();
        }}
      />
      {!sent && (
        <Button
          title={resume ? t('Create a school account') : t('I have a code')}
          variant="ghost"
          disabled={busy}
          onPress={() => {
            fields.clear();
            setMessage('');
            setToken('');
            setPassword('');
            setResume(!resume);
          }}
        />
      )}
      {sent ? (
        <>
          <Notice
            text={t(
              'Check your school inbox for a six-digit code. Codes expire after 10 minutes.',
            )}
          />
          <Field
            label={t('Verification code')}
            editable={!busy}
            value={token}
            {...fields.bind('code', (value) =>
              setToken(value.replace(/\D/g, '').slice(0, 6)),
            )}
            returnKeyType="done"
            onSubmitEditing={() => {
              if (!busy) void submit();
            }}
            keyboardType="number-pad"
            autoComplete="one-time-code"
          />
        </>
      ) : (
        !resume && (
          <PasswordField
            onSubmitEditing={() => void submit()}
            label={t('Password')}
            value={password}
            {...fields.bind('password', setPassword)}
            editable={!busy}
            creating
          />
        )
      )}
      {Boolean(message) && <Notice error={failed} text={t(message)} />}
      {failed &&
        message.toLowerCase().includes('sending confirmation email') && (
          <Body>
            {t(
              'We couldn’t deliver your code. Contact your club administrator for help with verification emails.            ',
            )}
          </Body>
        )}
      <Button
        fullWidth
        title={
          sent
            ? t('Verify email')
            : resume
              ? t('Continue to verification')
              : t('Create account')
        }
        busy={busy}
        onPress={() => void submit()}
      />
      {sent && (
        <Button
          fullWidth
          title={t('Resend code')}
          variant="ghost"
          busy={busy}
          onPress={() => void resend()}
        />
      )}
      {sent && (
        <Button
          title={t('Use a different email')}
          variant="ghost"
          disabled={busy}
          onPress={() => {
            fields.clear();
            setMessage('');
            setFailed(false);
            setToken('');
            setSent(false);
          }}
        />
      )}
      <Button
        fullWidth
        title={t('Back to sign in')}
        variant="ghost"
        busy={busy}
        onPress={() => router.replace('/sign-in')}
      />
    </Screen>
  );
}
