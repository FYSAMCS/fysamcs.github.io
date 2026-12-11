import { useState } from 'react';
import { useBusy } from './busy';
import { errorMessage } from '../lib/validation';

export function useFormAction() {
  const { start, finish, busy } = useBusy();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const run = async (action: () => Promise<string | void>) => {
    if (!start()) return;
    setError('');
    setMessage('');
    try {
      setMessage((await action()) || '');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      finish();
    }
  };
  return { busy, message, error, run };
}
