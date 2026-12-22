import { ClearTests } from './clear.web';
import { Download } from './download.web';
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useUpdateListParams } from '../../navigation/history';
import { router } from 'expo-router';
import { useLanguage } from '../../locales/provider';
import { useTheme } from '../../theme/provider';
import { useReducedMotion } from '../../components/motion';
import { dateInput } from '../../lib/malaysia-time';
import { classLabel } from '../../lib/school-class';
import { errorMessage } from '../../lib/validation';
import { attendance, useAttendanceRead, type Mark } from './api';
import {
  buildRows,
  columnName,
  marks,
  matches,
  roles,
  roleName,
  statusName,
  type Cell,
  type Column,
  type Scope,
} from './register-model';
import './register.css';

type Props = {
  scopes: Scope[];
  initial?: string;
  day?: string;
  until?: string;
  session?: string;
  test?: boolean;
  clearance?: string;
};
// When the focused draft input is removed, keep Escape available in the editor.
function focusConflict(message: HTMLParagraphElement | null) {
  if (message && document.activeElement === document.body) message.focus();
}

export function Register({
  scopes,
  initial,
  day,
  until: endDay,
  test,
  clearance,
  session,
}: Props) {
  const today = dateInput(new Date().toISOString()).slice(0, 10);
  const { language } = useLanguage(),
    zh = language === 'zh';
  const [group, setGroup] = useState(initial ?? scopes[0]?.id ?? '');
  const [mode, setMode] = useState(test ? 'test' : 'official');
  const [from, setFrom] = useState(day ?? today.slice(0, 8) + '01'),
    [until, setUntil] = useState(endDay ?? day ?? today);
  const { theme, dark } = useTheme(),
    c = theme.color,
    reduced = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState(false);
  const scope = scopes.find((s) => (s.id ?? '') === group);
  const filter = useMemo(
    () => ({
      p_group: group || null,
      p_from: from,
      p_until: until,
      p_type: mode,
    }),
    [group, from, until, mode],
  );
  return (
    <section
      aria-label={zh ? '电子表格' : 'Spreadsheet'}
      className={
        'register' + (reduced ? ' reduced' : '') + (filters ? ' expanded' : '')
      }
      style={
        {
          fontFamily: theme.font,
          colorScheme: dark ? 'dark' : 'light',
          '--ink': c.text,
          '--muted': c.muted,
          '--paper': c.surface,
          '--line': c.border,
          '--accent': c.primary,
          '--on': c.onPrimary,
          '--hover': c.subtle,
          '--selected': c.selected,
          '--red': c.error,

          '--amber': c.warningText,
          '--bg': c.background,
        } as CSSProperties
      }
    >
      <button
        className="mobile filters-toggle"
        aria-expanded={filters}
        onClick={() => setFilters(!filters)}
      >
        {zh ? '筛选' : 'Filters'} ·{' '}
        {scope?.id ? scope.name : zh ? '大班' : 'Big class'} ·{' '}
        {mode === 'test'
          ? zh
            ? '测试'
            : 'Test'
          : from.slice(5) + ' – ' + until.slice(5)}
      </button>
      <fieldset disabled={busy} className="scope-filters">
        <label>
          {zh ? '范围' : 'Scope'}
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            {scopes.map((s) => (
              <option key={s.id ?? 'big'} value={s.id ?? ''}>
                {s.id ? s.name : zh ? '大班' : 'Big class'}
              </option>
            ))}
          </select>
        </label>
        <label>
          {zh ? '场次' : 'Sessions'}
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="official">{zh ? '正式' : 'Official'}</option>
            <option value="test">{zh ? '测试' : 'Test'}</option>
          </select>
        </label>
        <label>
          {zh ? '开始日期' : 'From'}
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          {zh ? '结束日期' : 'Through'}
          <input
            type="date"
            value={until}
            onChange={(e) => setUntil(e.target.value)}
          />
        </label>
      </fieldset>
      {scope && from && until && from <= until ? (
        <Grid
          key={JSON.stringify(filter)}
          session={session}
          filter={filter}
          scope={scope}
          clearance={clearance}
          busy={busy}
          setBusy={setBusy}
        />
      ) : (
        <p role="alert">
          {zh
            ? '请选择有效的范围及日期。'
            : 'Choose a valid scope and date range.'}
        </p>
      )}
    </section>
  );
}
type Filter = {
  p_group: string | null;
  p_from: string;
  p_until: string;
  p_type: string;
};
function Grid({
  session,
  filter,
  scope,
  clearance,
  busy,
  setBusy,
}: {
  session?: string;
  filter: Filter;
  scope: Scope;
  clearance?: string;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const { language } = useLanguage(),
    zh = language === 'zh';
  const [query, setQuery] = useState(''),
    [mark, setMark] = useState(''),
    [role, setRole] = useState('');
  const update = useUpdateListParams('attendance');
  const active = session ?? '';
  function setActive(id: string) {
    if (active !== id)
      update({
        session: id,
        day: filter.p_from,
        until: filter.p_until,
        scope: filter.p_group ?? undefined,
        mode: filter.p_type,
      });
  }
  const [selected, select] = useState<Cell[]>([]);
  const [draft, setDraft] = useState<Mark>(),
    [reason, setReason] = useState('');
  const [notice, setNotice] = useState(''),
    [error, setError] = useState('');
  const [page, setPage] = useState(0);
  const cache = useRef<Column[]>([]);
  const load = useCallback(async () => {
    const prev = cache.current;
    const p_versions = Object.fromEntries(prev.map((c) => [c.id, c.version]));
    const data = await attendance('attendance_register', {
      ...filter,
      p_versions,
    });
    const next = data.map((c) =>
      c.roster ? c : prev.find((old) => old.id === c.id)!,
    );
    if (next.length === prev.length && next.every((c, i) => c === prev[i]))
      return prev;
    cache.current = next;
    return next;
  }, [filter]);
  const result = useAttendanceRead(load, 5000, active || undefined);
  const cols = result.data;
  const current = cols?.find((c) => c.id === active) ?? cols?.[0];
  const [single, setSingle] = useState(false);
  const rows = useMemo(() => {
    if (!current || !cols) return [];
    const people = buildRows(single ? [current] : cols);
    if (!query.trim() && !mark && !role) return people;
    return people.filter((r) => matches(r, query, mark, role, current.id));
  }, [cols, current, single, query, mark, role]);
  const [multi, setMulti] = useState(false);
  const start =
    Math.min(page, Math.max(0, Math.ceil(rows.length / 50) - 1)) * 50;
  function reset() {
    select([]);
    setDraft(undefined);
    setReason('');
    setError('');
    setNotice('');
  }
  function show(c: Column) {
    if (busy) return;
    reset();
    setActive(c.id);
  }
  function pick(c: Column, cell: Cell, shift: boolean, multi: boolean) {
    if (busy) return;
    if (current?.id !== c.id && (query.trim() || mark || role)) {
      show(c);
      setPage(0);
      return;
    }
    const anchor = selected[0];
    const at = rows.findIndex((r) => r.profile.student === cell.student);
    const first = rows.findIndex((r) => r.profile.student === anchor?.student);
    show(c);
    if (active === c.id && shift && first >= 0) {
      const list = rows.slice(Math.min(at, first), Math.max(at, first) + 1);
      if (at < first) list.reverse();
      select(list.flatMap((r) => r.cells.get(c.id) ?? []));
    } else if (active === c.id && multi)
      select(
        selected.some((x) => x.student === cell.student)
          ? selected.filter((x) => x.student !== cell.student)
          : [...selected, cell],
      );
    else select([cell]);
  }
  async function save(next: Mark) {
    if (!current || busy || !selected.length) return;
    setDraft(next);
    setBusy(true);
    setError('');
    try {
      await attendance('attendance_edit', {
        p_id: current.id,
        p_rows: selected.map(({ student, revision }) => ({
          student,
          revision,
          status: next,
        })),
        p_reason: reason.trim(),
      });
      await result.refresh();
      reset();
      setNotice(zh ? '修改已保存' : 'Changes saved');
    } catch (e) {
      setError(errorMessage(e));
      await result.refresh();
    } finally {
      setBusy(false);
    }
  }
  if (!cols)
    return (
      <p role="status">
        {result.error ?? (zh ? '加载中…' : 'Loading…')}{' '}
        {result.error && (
          <button onClick={() => void result.refresh()}>
            {zh ? '重试' : 'Retry'}
          </button>
        )}
      </p>
    );
  if (!current)
    return (
      <p>
        {zh
          ? '所选日期内没有新场次。旧记录可在历史中查看。'
          : 'No new sessions in this range. Older records are in History.'}
      </p>
    );
  const visible = single ? [current] : cols;
  const selectedIds = new Set(selected.map((r) => r.student));
  const blocked = selected.some((r) => r.manual && !current.submitted);
  const stale =
    selected.some(
      (r) =>
        !current.roster.some(
          (v) => v.student === r.student && v.revision === r.revision,
        ),
    ) ||
    (!!selected.length && active !== current.id);
  const details = () =>
    router.push({
      pathname: '/attendance-session',
      params: { id: current.id },
    });
  return (
    <>
      <div className="summary register-context">
        <strong>{columnName(current)}</strong>
        <span>
          {current.live ? (zh ? '签到中' : 'Open') : zh ? '已结束' : 'Ended'}
        </span>
        {!current.submitted && (
          <button onClick={details} disabled={busy}>
            {zh ? '完成干部点名' : 'Finish staff attendance'}
          </button>
        )}
        {current.submitted && (
          <button onClick={details} disabled={busy}>
            {zh ? '详情与修改记录' : 'Details & history'}
          </button>
        )}
        <Download
          cols={cols}
          current={current}
          filter={filter}
          disabled={busy || !!selected.length}
          zh={zh}
          name={scope.id ? scope.name : 'BigClass'}
        />
      </div>
      <fieldset
        className="row-filters"
        disabled={busy}
        onChange={() => {
          reset();
          setPage(0);
        }}
      >
        <input
          type="search"
          aria-label={zh ? '搜索成员' : 'Search members'}
          placeholder={
            zh ? '姓名、学号、班级或职位' : 'Name, ID, class or position'
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label={zh ? '状态' : 'Status'}
          value={mark}
          onChange={(e) => setMark(e.target.value)}
        >
          <option value="">{zh ? '全部状态' : 'All statuses'}</option>
          {marks.map((m) => (
            <option key={m} value={m}>
              {statusName(m, zh)}
            </option>
          ))}
        </select>
        <select
          aria-label={zh ? '职位' : 'Role'}
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="">{zh ? '全部职位' : 'All roles'}</option>
          {roles.map((r) => (
            <option key={r} value={r}>
              {roleName(r, zh)}
            </option>
          ))}
        </select>
        <select
          className="active-session"
          aria-label={zh ? '当前场次' : 'Active session'}
          value={current.id}
          onChange={(e) => setActive(e.target.value)}
        >
          {cols.map((c) => (
            <option key={c.id} value={c.id}>
              {columnName(c)}
            </option>
          ))}
        </select>
        <button
          className="wide"
          aria-pressed={single}
          onClick={() => {
            reset();
            setSingle(!single);
          }}
        >
          {single
            ? zh
              ? '全部场次'
              : 'All sessions'
            : zh
              ? '单场次'
              : 'Single session'}
        </button>
      </fieldset>
      <div className="summary">
        <strong>
          {rows.length} {zh ? '名成员' : 'members'}
        </strong>
        {marks.map((m) => (
          <span key={m} data-mark={m}>
            {statusName(m, zh)}{' '}
            {rows.filter((r) => r.cells.get(current.id)?.status === m).length}
          </span>
        ))}
        <button
          aria-pressed={multi}
          disabled={busy}
          onClick={() => {
            reset();
            setMulti(!multi);
          }}
        >
          {zh ? '多选' : 'Multi-select'}
        </button>
      </div>
      <div
        className="grid"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !busy) reset();
          const button = e.target as HTMLElement;
          const [x, y] = [Number(button.dataset.x), Number(button.dataset.y)];
          const dir: Record<string, number[]> = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
          };
          const delta = dir[e.key];
          if (!delta || !Number.isFinite(x)) return;
          e.preventDefault();
          const target = e.currentTarget.querySelector<HTMLButtonElement>(
            `[data-x="${x + delta[0]!}"][data-y="${y + delta[1]!}"]`,
          );
          target?.focus();
          if (e.shiftKey && delta[1])
            target?.dispatchEvent(
              new MouseEvent('click', { bubbles: true, shiftKey: true }),
            );
        }}
      >
        <table aria-label={zh ? '出席记录' : 'Attendance register'}>
          <thead>
            <tr>
              {[
                zh ? '姓名' : 'Name',
                zh ? '学号' : 'Student ID',
                zh ? '班级' : 'Class',
              ].map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
              {visible.map((c) => (
                <th key={c.id} scope="col" data-active={c.id === current.id}>
                  <button
                    title={columnName(c)}
                    onClick={() => {
                      show(c);
                      if (!busy)
                        router.push({
                          pathname: '/attendance-session',
                          params: { id: c.id },
                        });
                    }}
                  >
                    {dateInput(c.opened).slice(5)}
                    <small>
                      {c.live ? '● ' : ''}
                      {c.title}
                    </small>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + 50).map(({ profile: r, cells }, y) => (
              <tr key={r.student} aria-selected={selectedIds.has(r.student)}>
                <th
                  scope="row"
                  title={[r.en, r.zh, r.positions].filter(Boolean).join(' · ')}
                >
                  {zh ? r.zh : r.en}
                  {r.role !== 'member' && (
                    <small>{roleName(r.role!, zh)}</small>
                  )}
                  <small className="mobile">
                    {r.sid} · {classLabel(r.school ?? '', language)}
                  </small>
                </th>
                <td>{r.sid}</td>
                <td>{classLabel(r.school ?? '', language)}</td>
                {visible.map((c, x) => {
                  const cell = cells.get(c.id);
                  if (!cell)
                    return (
                      <td
                        key={c.id}
                        data-active={c.id === current.id}
                        aria-label={zh ? '无须出席' : 'Not applicable'}
                      >
                        —
                      </td>
                    );
                  const label = statusName(cell.status, zh);
                  return (
                    <td key={c.id} data-active={c.id === current.id}>
                      <button
                        className="mark"
                        aria-pressed={
                          c.id === current.id && selectedIds.has(cell.student)
                        }
                        data-x={x}
                        data-y={y}
                        data-mark={cell.status}
                        title={
                          columnName(c) + ' · ' + cell.school + ' · ' + label
                        }
                        aria-label={
                          (zh ? cell.zh : cell.en) +
                          ' ' +
                          columnName(c) +
                          ' ' +
                          label
                        }
                        onClick={(e) =>
                          pick(
                            c,
                            cell,
                            e.shiftKey,
                            multi || e.ctrlKey || e.metaKey,
                          )
                        }
                      >
                        <span
                          key={cell.revision}
                          className="mark-label"
                          data-updated={cell.revision > 0}
                        >
                          <span aria-hidden>
                            {
                              {
                                Waiting: '·',
                                Present: '✓',
                                Absent: '×',
                                Late: '◷',
                              }[cell.status]
                            }
                          </span>{' '}
                          {label}
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p>{zh ? '没有符合条件的成员。' : 'No matching members.'}</p>
        )}
      </div>
      <div className="summary">
        {rows.length > 50 && (
          <>
            <button
              disabled={!start || busy}
              onClick={() => setPage(start / 50 - 1)}
            >
              {zh ? '上一页' : 'Previous'}
            </button>
            {rows.length ? start + 1 : 0}–{Math.min(rows.length, start + 50)} /{' '}
            {rows.length}
            <button
              disabled={start + 50 >= rows.length || busy}
              onClick={() => setPage(start / 50 + 1)}
            >
              {zh ? '下一页' : 'Next'}
            </button>
          </>
        )}
        <button
          disabled={busy || !rows.length}
          onClick={() => {
            show(current);
            select(rows.flatMap((r) => r.cells.get(current.id) ?? []));
          }}
        >
          {zh ? '全选当前场次筛选结果' : 'Select filtered members in session'}
        </button>
      </div>
      {selected.length > 0 && (
        <aside
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !busy) reset();
          }}
        >
          <strong>
            {columnName(current)} ·{' '}
            {selected.length === 1
              ? zh
                ? selected[0]!.zh
                : selected[0]!.en
              : selected.length + (zh ? ' 人已选' : ' selected')}
          </strong>
          {stale ? (
            <p ref={focusConflict} tabIndex={-1} role="alert">
              {zh
                ? '记录已更新，请取消并重新选择。'
                : 'Record changed. Cancel and reselect.'}
            </p>
          ) : blocked ? (
            <button onClick={details}>
              {zh ? '请先提交干部点名' : 'Submit staff attendance first'}
            </button>
          ) : (
            <>
              {marks
                .filter(
                  (m) =>
                    m !== 'Waiting' &&
                    (m !== 'Late' || !selected.some((r) => r.manual)),
                )
                .map((m) => (
                  <button
                    key={m}
                    disabled={busy}
                    aria-pressed={draft === m}
                    onClick={() =>
                      current.live && selected.length === 1
                        ? void save(m)
                        : setDraft(m)
                    }
                  >
                    {statusName(m, zh)}
                  </button>
                ))}
              {!current.live && (
                <input
                  aria-label={zh ? '更正原因' : 'Reason for correction'}
                  placeholder={zh ? '更正原因（必填）' : 'Reason required'}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              )}
              {(!current.live || selected.length > 1 || error) && (
                <button
                  className="primary"
                  disabled={busy || !draft || (!current.live && !reason.trim())}
                  onClick={() => draft && void save(draft)}
                >
                  {zh ? '确认修改' : 'Save changes'} ({selected.length})
                </button>
              )}
            </>
          )}
          <button disabled={busy} onClick={reset}>
            {zh ? '取消' : 'Cancel'}
          </button>
        </aside>
      )}
      <div role="status">{busy ? (zh ? '保存中…' : 'Saving…') : notice}</div>
      {error && <p role="alert">{error}</p>}
      {filter.p_type === 'test' &&
        !selected.length &&
        (clearance === 'admin' || clearance === 'super_admin') && (
          <ClearTests
            key={current.id}
            current={current}
            zh={zh}
            all={clearance === 'super_admin'}
            refresh={result.refresh}
          />
        )}
    </>
  );
}
