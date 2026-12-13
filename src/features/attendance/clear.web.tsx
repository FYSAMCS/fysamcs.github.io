import { useState } from 'react';
import { client } from '../../lib/supabase';
import { errorMessage } from '../../lib/validation';
import type { Column } from './register-model';
import { columnName } from './register-model';
import { attendance } from './api';
type Preview = { token: string; sessions: number; records: number };
export function ClearTests({
  zh,
  current,
  all,
  refresh,
}: {
  zh: boolean;
  current: Column;
  all: boolean;
  refresh: () => Promise<void>;
}) {
  const [bulk, setBulk] = useState(false),
    [preview, setPreview] = useState<Preview>();
  const [password, setPassword] = useState(''),
    [confirm, setConfirm] = useState('');
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  function reset() {
    setPreview(undefined);
    setPassword('');
    setConfirm('');
  }
  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (!preview) {
        setPreview(
          await attendance('attendance_clear_preview', {
            p_target: bulk ? null : current.id,
          }),
        );
        return;
      }
      const { error, data } = await client().functions.invoke(
        'clear-attendance',
        { body: { token: preview.token, password, confirmation: confirm } },
      );
      reset();
      if (error || data?.message !== 'Cleared')
        throw Error(
          zh
            ? '无法清除。请检查密码、权限和预览有效期。'
            : 'Could not clear. Check password, permissions and preview expiry.',
        );
      await refresh();
    } catch (e) {
      reset();
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) reset();
      }}
    >
      <summary style={{ color: 'var(--red)' }}>
        {zh ? '危险操作 · 清除测试记录' : 'Danger zone · Clear test records'}
      </summary>
      <fieldset disabled={busy}>
        {all && (
          <select
            aria-label={zh ? '清除范围' : 'Clear scope'}
            value={bulk ? 'all' : 'single'}
            onChange={(e) => {
              reset();
              setBulk(e.target.value === 'all');
            }}
          >
            <option value="single">
              {zh ? '当前测试场次' : 'Current test session'}
            </option>
            <option value="all">
              {zh
                ? '全部已结束测试场次（所有组及日期）'
                : 'All closed tests across all groups and dates'}
            </option>
          </select>
        )}
        {!bulk && <span>{columnName(current)}</span>}
        {preview && (
          <>
            <strong>
              {preview.sessions} {zh ? '场次' : 'sessions'} · {preview.records}{' '}
              {zh
                ? '条记录，清除后无法恢复'
                : 'records. This cannot be undone.'}
            </strong>
            <label>
              {zh ? '当前账号密码' : 'Current password'}
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label>
              {zh ? '输入 DELETE' : 'Type DELETE'}
              <input
                autoComplete="off"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
            <button onClick={reset}>{zh ? '取消' : 'Cancel'}</button>
          </>
        )}
        <button
          style={{ color: 'var(--red)' }}
          disabled={
            (!bulk && current.live) ||
            (!!preview && (!password || confirm !== 'DELETE'))
          }
          onClick={() => void submit()}
        >
          {preview
            ? zh
              ? '永久清除'
              : 'Permanently clear'
            : zh
              ? '预览清除范围'
              : 'Preview deletion'}
        </button>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </details>
  );
}
