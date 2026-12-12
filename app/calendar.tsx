import { MonthCalendar } from '../src/components/month-calendar';
import { Card } from '../src/components/ui';
import { WorkspaceIndex } from '../src/components/workspace-index';
import { useContentWidth } from '../src/components/layouts/layout-context';
import { useIdentity } from '../src/features/identity';
import { FetchState } from '../src/components/form-controls';
import { ClassScope, useClassGroups } from '../src/features/class-scope';
import { useRouteParams, useUpdateListParams } from '../src/navigation/history';

export default function Calendar() {
  return (
    <WorkspaceIndex id="calendar">
      <CalendarContent />
    </WorkspaceIndex>
  );
}
function CalendarContent() {
  const { identity } = useIdentity();
  const width = useContentWidth();
  const groups = useClassGroups(identity?.role === 'super_admin');
  const { scope, day, view } = useRouteParams('calendar');
  const update = useUpdateListParams('calendar');
  const standalone = process.env.EXPO_PUBLIC_COMMUNITY_CONTENT_V2 !== '1';
  return (
    <>
      {standalone && (
        <Card>
          <ClassScope
            groups={groups.data}
            compact
            value={scope ?? 'all'}
            change={(scope) => update({ scope })}
          />
        </Card>
      )}
      {groups.error && (
        <FetchState error={groups.error} retry={groups.refresh} />
      )}
      <MonthCalendar
        key={scope ?? 'all'}
        scope={scope ?? 'all'}
        standalone={standalone}
        activeDay={standalone ? day : undefined}
        activeView={view ?? (width < 600 ? 'agenda' : 'month')}
        selectDay={standalone ? (day) => update({ day }) : undefined}
        selectView={(view) => update({ view })}
      />
    </>
  );
}
