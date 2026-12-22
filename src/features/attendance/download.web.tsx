import { client } from '../../lib/supabase';
import { useState } from 'react';
import { attendance } from './api';
import { exportTable, columnName, type Column } from './register-model';
import { csv, workbook } from './export';
import { errorMessage } from '../../lib/validation';
import { dateInput } from '../../lib/malaysia-time';
export function Download({
  cols,
  current,
  filter,
  disabled,
  zh,
  name,
}: {
  cols: Column[];
  current: Column;
  filter: {
    p_group: string | null;
    p_type: string;
    p_from: string;
    p_until: string;
  };
  disabled: boolean;
  zh: boolean;
  name: string;
}) {
  const [range, setRange] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const [synced, setSynced] = useState('');
  async function sync() {
    if (
      !window.confirm(
        zh
          ? '将当前正式场次的姓名、学号、班级与出席状态同步至学校指定的 Google 表格？'
          : 'Send names, IDs, classes and attendance for this session to the configured school Google Sheet?',
      )
    )
      return;
    setPending(true);
    setError('');
    setSynced('');
    try {
      const { data, error } = await client().functions.invoke(
        'sync-attendance',
        {
          body: {
            id: current.id,
            group: filter.p_group,
            day: dateInput(current.opened).slice(0, 10),
          },
        },
      );
      if (error || data?.message !== 'Synced')
        throw Error(
          zh
            ? '同步失败，请检查学校表格设置和权限。'
            : 'Sync failed. Check school spreadsheet configuration and permissions.',
        );
      setSynced(current.id + current.version);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  const list = range ? cols : [current];
  const valid = list.filter((c) => !c.live && c.submitted),
    blocked = list.filter((c) => c.live || !c.submitted);
  async function download(format: 'xlsx' | 'csv') {
    setPending(true);
    setError('');
    try {
      const fresh = await attendance('attendance_register', {
        ...filter,
        p_export: valid.map((c) => c.id),
      });
      const table = exportTable(fresh, zh);
      const blob =
        format === 'csv'
          ? new Blob([csv(table)], { type: 'text/csv;charset=utf-8' })
          : new Blob([new Uint8Array(workbook(table, zh))], {
              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download =
        [
          'FYSAMCS',
          filter.p_type === 'test' ? 'TEST' : '',
          name.replace(/[^\p{L}\p{N}-]/gu, ''),
          range
            ? filter.p_from + '_' + filter.p_until
            : [
                dateInput(current.opened).replace(' ', '_').replace(':', '-'),
                current.title.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 32),
                current.id,
              ].join('_'),
        ]
          .filter(Boolean)
          .join('_') +
        '.' +
        format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <details>
      <summary>{zh ? '导出完整名单' : 'Export full roster'}</summary>
      <footer>
        <select
          aria-label={zh ? '下载范围' : 'Export range'}
          value={range ? 'range' : 'one'}
          onChange={(e) => setRange(e.target.value === 'range')}
        >
          <option value="one">{zh ? '当前场次' : 'Current session'}</option>
          <option value="range">{zh ? '所选日期范围' : 'Date range'}</option>
        </select>
        {blocked.length > 0 && (
          <div>
            {zh ? '以下场次未纳入导出' : 'Excluded sessions'}
            {blocked.map((c) => (
              <div key={c.id}>
                {columnName(c)} ·{' '}
                {c.live
                  ? zh
                    ? '签到中'
                    : 'Still open'
                  : zh
                    ? '待干部点名'
                    : 'Staff attendance pending'}
              </div>
            ))}
          </div>
        )}
        {disabled && (
          <span>
            {zh ? '请先保存或取消编辑' : 'Save or cancel edits first'}
          </span>
        )}
        {(['xlsx', 'csv'] as const).map((f) => (
          <button
            disabled={disabled || pending || !valid.length}
            key={f}
            onClick={() => void download(f)}
          >
            {zh ? '下载' : 'Download'} {f.toUpperCase()} ({valid.length})
          </button>
        ))}
        {process.env.EXPO_PUBLIC_ATTENDANCE_SHEETS === '1' &&
          filter.p_type === 'official' &&
          !range && (
            <button
              disabled={disabled || pending || !valid.length}
              onClick={() => void sync()}
            >
              {zh ? '同步到学校 Google 表格' : 'Sync to school Google Sheet'}
            </button>
          )}
        {synced === current.id + current.version && (
          <span role="status">{zh ? '同步成功' : 'Synced'}</span>
        )}
        {error && <p role="alert">{error}</p>}
      </footer>
    </details>
  );
}
