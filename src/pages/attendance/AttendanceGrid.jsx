import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { SegmentedTabs } from '../../components/Tabs';
import { Dialog, IconButton, LoadError, LoadingBar, Panel, RowsSkeleton, SelectBox } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { longDate, monthKey, monthLabel } from '../../lib/dates';
import { Chip, MonthCalendar, PersonCalendar, dayChips } from './AttendanceCalendar';
import { hoursText } from './attendanceShared';

// The team calendar's Attendance tab: Zoho's month calendar (everyone's
// counts each day, or one person's days), or a plain list of the month, a
// row a person with how many days they were present, on a half day, absent
// or on leave.
const LAYOUTS = [
  ['calendar', 'Calendar'],
  ['list', 'List'],
];

// A day for everyone at once: how many were present, on a half day, absent,
// yet to check in or away, as Zoho's cards.
function everyoneChips(people, date) {
  const tally = {};
  let holiday = null;
  for (const person of people) {
    const day = person.days.find((item) => item.date === date);
    if (!day) continue;
    if (day.status === 'holiday') holiday = day.holiday;
    tally[day.status] = (tally[day.status] ?? 0) + 1;
  }
  const sum = (...statuses) => statuses.reduce((total, status) => total + (tally[status] ?? 0), 0);
  const chips = [];
  if (holiday) chips.push(['blue', `${holiday}(Holiday)`]);
  if (sum('checked-in')) chips.push(['green', `${sum('checked-in')} In`]);
  if (sum('present', 'checked-out')) chips.push(['green', `${sum('present', 'checked-out')} Present`]);
  if (sum('half-day')) chips.push(['amber', `${sum('half-day')} Half day`]);
  if (sum('absent')) chips.push(['red', `${sum('absent')} Absent`]);
  if (sum('not-yet')) chips.push(['grey', `${sum('not-yet')} Yet to check in`]);
  if (sum('leave')) chips.push(['blue', `${sum('leave')} On leave`]);
  // Half a day of leave, beside whatever else the day was.
  const halves = people.filter((person) => {
    const day = person.days.find((item) => item.date === date);
    return day?.leave && day.leave.part !== 'full' && day.status !== 'leave';
  }).length;
  if (halves) chips.push(['blue', `${halves} Half day leave`]);
  return chips;
}

// Everyone on one day, opened from the Everyone calendar.
function DayPeople({ people, date, full, onClose }) {
  const rows = date
    ? people
        .map((person) => ({ person, day: person.days.find((item) => item.date === date) }))
        .filter(({ day }) => day && !['weekend', 'upcoming', 'none'].includes(day.status))
    : [];
  return (
    <Dialog open={Boolean(date)} onClose={onClose} title={date ? longDate(date) : ''}>
      {!rows.length ? (
        <p className="py-6 text-center text-sm text-muted">Nothing to show for this day.</p>
      ) : (
        <ul className="-mx-5 -my-5 divide-y divide-line">
          {rows.map(({ person, day }) => (
            <li key={person.id} className="flex items-center gap-3 px-5 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{person.name}</p>
                <p className="truncate text-[12px] text-muted">{person.employeeId || person.department}</p>
              </div>
              <div className="flex w-40 shrink-0 flex-col gap-1">
                {dayChips(day, { full }).map(([tone, title, note]) => (
                  <Chip key={title} tone={tone} title={title} note={note} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

// The month as a plain list: a row a person, their days counted.
function MonthList({ people, full, onOpen }) {
  if (!people.length) return <p className="px-5 py-10 text-center text-sm text-muted">Nobody here.</p>;
  const columns = [
    ['Present', 'text-approved', (summary) => summary.present - summary.halfDays / 2],
    ['Half day', 'text-pending', (summary) => summary.halfDays],
    ['Absent', 'text-rejected', (summary) => summary.absent - summary.halfDays / 2],
    ['Leave', 'text-accent', (summary) => summary.leave],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-muted">
            <th className="px-4 py-2 font-medium sm:px-5">Employee</th>
            {columns.map(([label]) => (
              <th key={label} className="px-3 py-2 text-right font-medium">
                {label}
              </th>
            ))}
            {full && <th className="px-4 py-2 text-right font-medium sm:px-5">Hours</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {people.map((person) => (
            <tr key={person.id} className="cursor-pointer hover:bg-bg/60" onClick={() => onOpen(person)}>
              <td className="px-4 py-2.5 sm:px-5">
                <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpen(person)}>
                  {person.name}
                </button>
                <p className="text-[12px] text-muted">{[person.employeeId, person.department].filter(Boolean).join(' · ')}</p>
              </td>
              {columns.map(([label, ink, value]) => {
                const count = value(person.summary);
                return (
                  <td key={label} className={`px-3 py-2.5 text-right tabular-nums ${count ? `font-semibold ${ink}` : 'text-muted'}`}>
                    {count || '—'}
                  </td>
                );
              })}
              {full && (
                <td className="px-4 py-2.5 text-right tabular-nums sm:px-5">
                  {person.summary.minutes ? hoursText(person.summary.minutes) : <span className="text-muted">—</span>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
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
  const [layout, setLayout] = useState('calendar');
  const [personId, setPersonId] = useState('');
  const [openDay, setOpenDay] = useState(null);
  const person = data?.people.find((item) => item.id === personId) ?? null;
  const monthDays = person?.days ?? data?.people[0]?.days ?? [];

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
        {layout === 'calendar' && data?.people.length > 0 && (
          <SelectBox aria-label="Person" value={personId} onChange={(event) => setPersonId(event.target.value)}>
            <option value="">Everyone</option>
            {data.people.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectBox>
        )}
        <SegmentedTabs tabs={LAYOUTS} value={layout} onChange={setLayout} label="Layout" />
      </div>
      {isPending ? (
        <RowsSkeleton rows={6} />
      ) : isError ? (
        <LoadError error={error} onRetry={refetch} />
      ) : layout === 'calendar' ? (
        <div className="p-3 sm:p-4">
          {person ? (
            <PersonCalendar days={person.days} today={data.today} full={data.full !== false} />
          ) : (
            <MonthCalendar
              days={monthDays}
              today={data.today}
              label="Everyone's attendance"
              onPick={(day) => setOpenDay(day.date)}
              canPick={(day) => !['weekend', 'upcoming'].includes(day.status)}
              renderDay={(day) =>
                everyoneChips(data.people, day.date).map(([tone, title]) => <Chip key={title} tone={tone} title={title} />)
              }
            />
          )}
          {!data.people.length && <p className="px-5 py-10 text-center text-sm text-muted">Nobody here.</p>}
          <DayPeople people={data.people} date={openDay} full={data.full !== false} onClose={() => setOpenDay(null)} />
        </div>
      ) : (
        <MonthList
          people={data.people}
          full={data.full !== false}
          onOpen={(item) => {
            setPersonId(item.id);
            setLayout('calendar');
          }}
        />
      )}
      <p className="border-t border-line px-4 py-2 text-[12px] text-muted">
        {layout === 'calendar'
          ? person
            ? `${person.name}'s month. Present needs 8 hours; fewer, after checking out, is a half day.`
            : 'Each day, how many were present, on a half day, absent or away. Click a day to see who.'
          : 'The month so far, person by person. Click someone to see their calendar.'}
      </p>
    </Panel>
  );
}
