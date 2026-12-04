import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock3,
  Download,
  LogIn,
  LogOut,
  Palmtree,
  Search,
} from 'lucide-react';
import { useState } from 'react';
import { Tabs } from '../../components/Tabs';
import { Dialog, Empty, IconButton, LoadError, LoadingBar, Panel, PanelTitle, Reveal, RowsSkeleton, inputClass } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { longDate, weekday } from '../../lib/dates';
import { AttendanceBadge, StatCard, hoursText, timeOf } from './attendanceShared';
import { MonthDays, MonthSummary } from './MyAttendance';

const addDay = (value, by) => new Date(Date.parse(`${value}T00:00:00Z`) + by * 86400000).toISOString().slice(0, 10);

// Today: who is in, who has left and who is yet to come; another day:
// who was present, on a half day or absent.
const TODAY_FILTERS = [
  { id: 'all', label: 'Everyone' },
  { id: 'in', label: 'In' },
  { id: 'done', label: 'Out' },
  { id: 'absent', label: 'Yet to check in' },
  { id: 'away', label: 'On leave' },
];
const DAY_FILTERS = [
  { id: 'all', label: 'Everyone' },
  { id: 'present', label: 'Present' },
  { id: 'half', label: 'Half day' },
  { id: 'absent', label: 'Absent' },
  { id: 'away', label: 'On leave' },
];
const matches = {
  all: () => true,
  in: (item) => item.status === 'checked-in',
  done: (item) => ['present', 'checked-out', 'half-day'].includes(item.status),
  present: (item) => ['present', 'checked-out'].includes(item.status),
  half: (item) => item.status === 'half-day',
  absent: (item) => ['absent', 'not-yet'].includes(item.status),
  away: (item) => item.status === 'leave' || (item.leave && item.leave.part !== 'full'),
};

// One person's month, opened from the team board.
function PersonMonth({ person, onClose }) {
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['attendance', 'month', null, person?.id],
    queryFn: () => api.get(`/attendance/month${toQuery({ user: person.id })}`),
    enabled: Boolean(person),
  });
  return (
    <Dialog open={Boolean(person)} onClose={onClose} title={person ? `${person.name}, this month` : ''}>
      {isPending ? (
        <RowsSkeleton rows={6} />
      ) : isError ? (
        <LoadError error={error} onRetry={refetch} />
      ) : (
        <div className="-mx-5 -my-5 space-y-4">
          <div className="px-5 pt-5">
            <MonthSummary data={data} compact />
          </div>
          <MonthDays data={data} compact />
        </div>
      )}
    </Dialog>
  );
}

// The people the viewer looks after on a day, as a dashboard like the leave
// tracker's: a card for who is in, who has left, who is yet to check in and
// who is away, then who is who and each department; the month as Excel.
export default function TeamAttendance() {
  const [date, setDate] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [opened, setOpened] = useState(null);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['attendance', 'team', date],
    queryFn: () => api.get(`/attendance/team${toQuery({ date: date ?? undefined })}`),
    placeholderData: (previous) => previous,
  });

  if (isPending) return <RowsSkeleton rows={8} />;
  if (isError) return <LoadError error={error} onRetry={refetch} />;
  const isToday = data.date === data.today;
  const inDepartment = data.items.filter((item) => !department || item.department === department);
  const items = inDepartment
    .filter(matches[filter] ?? matches.all)
    .filter((item) => `${item.name} ${item.employeeId} ${item.department}`.toLowerCase().includes(search.trim().toLowerCase()));
  const count = (list, ...statuses) => list.filter((item) => statuses.includes(item.status)).length;
  // Each department: how many of its people were in.
  const departments = [
    ...data.items
      .reduce((map, item) => {
        const row = map.get(item.department) ?? { name: item.department, people: 0, in: 0, leave: 0, out: 0 };
        row.people += 1;
        if (['present', 'checked-out', 'checked-in', 'half-day'].includes(item.status)) row.in += 1;
        else if (item.status === 'leave') row.leave += 1;
        else if (['absent', 'not-yet'].includes(item.status)) row.out += 1;
        return map.set(item.department, row);
      }, new Map())
      .values(),
  ].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-4">
      <Reveal className="flex flex-wrap items-end justify-between gap-3 pb-2">
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-2xl">Team attendance</h1>
          <p className="mt-1 text-sm text-muted">
            Who checked in, who left and who is away. Shift {data.shift.start} to {data.shift.end}; 8 hours make a full day.
          </p>
        </div>
        <a
          href={`/api/attendance/team.xlsx${toQuery({ month: data.date.slice(0, 7) })}`}
          download
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-sm font-medium shadow-card hover:bg-bg max-sm:h-11"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export month
        </a>
      </Reveal>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-line bg-surface px-1 shadow-card">
          <IconButton label="Day before" onClick={() => setDate(addDay(data.date, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </IconButton>
          <span className="min-w-40 text-center text-sm font-semibold">
            {isToday ? 'Today, ' : `${weekday(data.date)}, `}
            {longDate(data.date)}
          </span>
          <IconButton label="Next day" disabled={data.date >= data.today} onClick={() => setDate(addDay(data.date, 1))}>
            <ChevronRight className="h-4 w-4" />
          </IconButton>
        </div>
        {!isToday && (
          <button
            type="button"
            onClick={() => setDate(null)}
            className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-accent hover:bg-accent-soft"
          >
            Back to today
          </button>
        )}
        <label className="relative min-w-0 flex-[1_1_240px] sm:ml-auto sm:flex-[0_1_240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            aria-label="Search people"
            placeholder="Search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={`${inputClass(false)} pl-9`}
          />
        </label>
      </div>

      <Reveal delay={0.04}>
        <div className="@container">
          <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
            {isToday ? (
              <>
                <StatCard index={0} ink="text-approved" label="In" value={count(inDepartment, 'checked-in')} icon={LogIn} />
                <StatCard
                  index={1}
                  ink="text-rejected"
                  label="Out"
                  value={count(inDepartment, 'checked-out', 'present', 'half-day')}
                  icon={LogOut}
                />
                <StatCard
                  index={2}
                  ink="text-pending"
                  label="Yet to check in"
                  value={count(inDepartment, 'not-yet', 'absent')}
                  icon={Clock3}
                />
              </>
            ) : (
              <>
                <StatCard
                  index={0}
                  ink="text-approved"
                  label="Present"
                  value={count(inDepartment, 'present', 'checked-out')}
                  icon={CircleCheck}
                />
                <StatCard index={1} ink="text-pending" label="Half day" value={count(inDepartment, 'half-day')} icon={CircleDashed} />
                <StatCard index={2} ink="text-rejected" label="Absent" value={count(inDepartment, 'absent', 'not-yet')} icon={CircleX} />
              </>
            )}
            <StatCard
              index={3}
              ink="text-accent"
              label="On leave"
              value={count(inDepartment, 'leave')}
              note={`of ${inDepartment.length}`}
              icon={Palmtree}
            />
          </div>
        </div>
      </Reveal>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel className="xl:col-start-1 xl:row-start-1">
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-2.5 sm:px-4">
            <h3 className="text-sm font-semibold">Who is in{department ? `, ${department}` : ''}</h3>
            <div className="ml-auto">
              <Tabs tabs={isToday ? TODAY_FILTERS : DAY_FILTERS} value={filter} onChange={setFilter} label="Show" />
            </div>
          </div>
          {!items.length ? (
            <Empty title="Nobody here" />
          ) : (
            <div className="overflow-x-auto lg:max-h-[min(62vh,560px)] lg:overflow-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead className="sticky top-0 z-10 bg-surface">
                  <tr className="border-b border-line text-left text-[12px] text-muted">
                    <th className="px-4 py-2 font-medium sm:px-5">Employee</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">First in</th>
                    <th className="px-2 py-2 font-medium">Last out</th>
                    <th className="px-4 py-2 text-right font-medium sm:px-5">Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((item) => (
                    <tr key={item.id} className="cursor-pointer hover:bg-bg/60" onClick={() => setOpened(item)}>
                      <td className="px-4 py-2.5 sm:px-5">
                        <button type="button" className="text-left font-medium hover:underline" onClick={() => setOpened(item)}>
                          {item.name}
                        </button>
                        <p className="text-[12px] text-muted">
                          {[item.employeeId, item.designation, item.department].filter(Boolean).join(' · ')}
                        </p>
                      </td>
                      <td className="px-2 py-2.5">
                        <AttendanceBadge day={item} />
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 tabular-nums">
                        {item.firstIn ? timeOf(item.firstIn) : <span className="text-muted">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 tabular-nums">
                        {item.lastOut && !item.open ? timeOf(item.lastOut) : <span className="text-muted">—</span>}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums sm:px-5">
                        {item.minutes ? hoursText(item.minutes) : <span className="text-muted">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel className="xl:col-start-2 xl:row-start-1">
          <PanelTitle>By department</PanelTitle>
          <LoadingBar show={isFetching} />
          {!departments.length ? (
            <Empty title="Nobody here" />
          ) : (
            <ul className="divide-y divide-line lg:max-h-[min(62vh,560px)] lg:overflow-y-auto">
              {departments.map((row) => {
                const on = department === row.name;
                return (
                  <li key={row.name}>
                    <button
                      type="button"
                      onClick={() => setDepartment(on ? '' : row.name)}
                      aria-pressed={on}
                      className={`w-full px-4 py-3 text-left hover:bg-sunken sm:px-5 ${on ? 'bg-accent-soft' : ''}`}
                    >
                      <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium">{row.name}</span>
                        <span className="tabular-nums text-muted">
                          {row.in} / {row.people}
                        </span>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-sunken" aria-hidden="true">
                        <div className="h-full bg-approved" style={{ width: `${(row.in / row.people) * 100}%` }} />
                        <div className="h-full bg-accent" style={{ width: `${(row.leave / row.people) * 100}%` }} />
                        <div className="h-full bg-rejected/70" style={{ width: `${(row.out / row.people) * 100}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-muted">
                        {row.in} in · {row.leave} on leave · {row.out} {isToday ? 'not in yet' : 'absent'}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
      <PersonMonth person={opened} onClose={() => setOpened(null)} />
    </div>
  );
}
