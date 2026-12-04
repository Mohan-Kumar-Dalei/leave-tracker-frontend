import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton, LoadError, LoadingBar, Panel, RowsSkeleton, SelectBox } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { monthKey, monthLabel } from '../../lib/dates';
import { hoursText, timeOf } from './attendanceShared';

// The team calendar's Attendance tab: a row a person, a square a day,
// present in green, absent in red, a half day in amber and leave in blue,
// as Zoho People's attendance view colours them.
const LOOK = {
  present: ['P', 'bg-approved text-white', 'Present'],
  'checked-out': ['P', 'bg-approved/80 text-white', 'Checked out'],
  'checked-in': ['IN', 'bg-approved/25 text-approved ring-1 ring-approved/50', 'Checked in now'],
  'half-day': ['HD', 'bg-pending text-white', 'Half day'],
  absent: ['A', 'bg-rejected text-white', 'Absent'],
  leave: ['L', 'bg-accent text-white', 'Leave'],
  holiday: ['H', 'bg-accent-soft text-accent', 'Holiday'],
  weekend: ['', 'bg-sunken text-muted', 'Weekly off'],
  'not-yet': ['', 'bg-surface ring-1 ring-line', 'Not checked in yet'],
  upcoming: ['', 'bg-transparent', ''],
  none: ['', 'bg-transparent ring-1 ring-line/60', 'Before attendance started'],
};
const LEGEND = ['present', 'absent', 'half-day', 'leave', 'holiday', 'weekend'];

function cellTitle(person, day) {
  const look = LOOK[day.status];
  const parts = [`${person.name}, ${day.weekday} ${Number(day.date.slice(8))}`, day.status === 'holiday' ? day.holiday : look[2]];
  if (day.leave) {
    const type = day.leave.type ?? 'Leave';
    parts.push(day.leave.part === 'full' ? type : `${type}, ${day.leave.part} half`);
  }
  if (day.firstIn)
    parts.push(`${timeOf(day.firstIn)} to ${day.lastOut ? timeOf(day.lastOut) : day.missingCheckout ? 'no check-out' : 'now'}`);
  if (day.minutes) parts.push(`${hoursText(day.minutes)} hrs`);
  if (day.regularized) parts.push('regularized');
  return parts.filter(Boolean).join(' · ');
}

export function AttendanceGrid({ year, month, onMonthChange, department, onDepartmentChange, maxMonth }) {
  const key = monthKey(year, month);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['attendance', 'team-month', key, department],
    queryFn: () => api.get(`/attendance/team-month${toQuery({ month: key, department: department || undefined })}`),
    placeholderData: keepPreviousData,
  });
  const step = (delta) => {
    const next = new Date(Date.UTC(year, month + delta, 1));
    onMonthChange(next.getUTCFullYear(), next.getUTCMonth());
  };
  const atEnd = data && key >= data.today.slice(0, 7) && maxMonth === undefined;

  return (
    <Panel>
      <LoadingBar show={isFetching && !isPending} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-3 py-2 sm:px-4">
        <div className="flex items-center gap-1">
          <IconButton label="Previous month" onClick={() => step(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </IconButton>
          <h2 className="min-w-36 text-center text-[15px]">{monthLabel(year, month)}</h2>
          <IconButton label="Next month" disabled={atEnd} onClick={() => step(1)}>
            <ChevronRight className="h-4 w-4" />
          </IconButton>
        </div>
        {data?.departments?.length > 1 && (
          <SelectBox aria-label="Department" value={department} onChange={(event) => onDepartmentChange(event.target.value)}>
            <option value="">All departments</option>
            {data.departments.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </SelectBox>
        )}
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted">
          {LEGEND.map((status) => (
            <li key={status} className="flex items-center gap-1.5">
              <span className={`grid h-4 w-4 place-items-center rounded text-[8px] font-bold ${LOOK[status][1]}`} aria-hidden="true">
                {LOOK[status][0]}
              </span>
              {LOOK[status][2]}
            </li>
          ))}
        </ul>
      </div>
      {isPending ? (
        <RowsSkeleton rows={6} />
      ) : isError ? (
        <LoadError error={error} onRetry={refetch} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-max min-w-full border-separate border-spacing-0 text-[12px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-40 border-b border-line bg-surface px-4 py-2 text-left font-medium text-muted">
                  Employee
                </th>
                {data.people[0]?.days.map((day) => (
                  <th
                    key={day.date}
                    className={`border-b border-line px-0.5 py-1.5 text-center font-medium ${day.date === data.today ? 'text-accent' : 'text-muted'}`}
                  >
                    <span className="block text-[10px] uppercase">{day.weekday.slice(0, 2)}</span>
                    <span className="block text-[12px] text-ink">{Number(day.date.slice(8))}</span>
                  </th>
                ))}
                <th className="border-b border-line px-2 py-2 text-right font-medium text-muted">P</th>
                <th className="border-b border-line px-2 py-2 text-right font-medium text-muted">A</th>
                <th className="border-b border-line px-2 py-2 text-right font-medium text-muted">L</th>
              </tr>
            </thead>
            <tbody>
              {data.people.map((person) => (
                <tr key={person.id} className="group">
                  <td className="sticky left-0 z-10 border-b border-line bg-surface px-4 py-1.5 group-hover:bg-bg">
                    <span className="block max-w-48 truncate text-[13px] font-medium">{person.name}</span>
                    <span className="block text-[11px] text-muted">{person.employeeId || person.department}</span>
                  </td>
                  {person.days.map((day) => {
                    const look = LOOK[day.status];
                    const halfLeave = day.leave && day.leave.part !== 'full' && day.status !== 'leave';
                    return (
                      <td key={day.date} className="border-b border-line px-0.5 py-1.5 text-center group-hover:bg-bg">
                        <span
                          title={cellTitle(person, day)}
                          className={`relative mx-auto grid h-6 w-6 place-items-center overflow-hidden rounded-md text-[10px] font-bold ${look[1]} ${
                            day.date === data.today ? 'outline-2 outline-offset-1 outline-accent' : ''
                          }`}
                        >
                          {look[0]}
                          {halfLeave && <span className="absolute inset-x-0 bottom-0 h-1.5 bg-accent" aria-hidden="true" />}
                          {day.missingCheckout && (
                            <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                          )}
                        </span>
                      </td>
                    );
                  })}
                  <td className="border-b border-line px-2 text-right font-semibold tabular-nums text-approved group-hover:bg-bg">
                    {person.summary.present}
                  </td>
                  <td className="border-b border-line px-2 text-right font-semibold tabular-nums text-rejected group-hover:bg-bg">
                    {person.summary.absent}
                  </td>
                  <td className="border-b border-line px-2 text-right font-semibold tabular-nums text-accent group-hover:bg-bg">
                    {person.summary.leave}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.people.length && <p className="px-5 py-10 text-center text-sm text-muted">Nobody here.</p>}
        </div>
      )}
      <p className="border-t border-line px-4 py-2 text-[12px] text-muted">
        {data?.full === false
          ? 'Your department, day by day. A blue strip is half a day of leave.'
          : 'Point at a day for its times. A blue strip is half a day of leave; a white dot is a missing check-out.'}
      </p>
    </Panel>
  );
}
