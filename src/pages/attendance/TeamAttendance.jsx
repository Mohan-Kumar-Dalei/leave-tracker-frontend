import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { useState } from 'react';
import { Tabs } from '../../components/Tabs';
import { Dialog, Empty, IconButton, LoadError, LoadingBar, PageHeading, Panel, RowsSkeleton, inputClass } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { longDate, weekday } from '../../lib/dates';
import { AttendanceBadge, hoursText, timeOf } from './attendanceShared';
import { MonthDays, MonthSummary } from './MyAttendance';

const addDay = (value, by) => new Date(Date.parse(`${value}T00:00:00Z`) + by * 86400000).toISOString().slice(0, 10);

const FILTERS = [
  { id: 'all', label: 'Everyone' },
  { id: 'in', label: 'In' },
  { id: 'done', label: 'Present' },
  { id: 'absent', label: 'Absent' },
  { id: 'away', label: 'On leave' },
];
const matches = {
  all: () => true,
  in: (item) => item.status === 'checked-in',
  done: (item) => ['present', 'checked-out', 'half-day'].includes(item.status),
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

// The people the viewer looks after on a day: who is in, who has left, who
// is absent or away; and the month as Excel.
export default function TeamAttendance() {
  const [date, setDate] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState(null);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['attendance', 'team', date],
    queryFn: () => api.get(`/attendance/team${toQuery({ date: date ?? undefined })}`),
    placeholderData: (previous) => previous,
  });

  if (isPending) return <RowsSkeleton rows={8} />;
  if (isError) return <LoadError error={error} onRetry={refetch} />;
  const items = data.items
    .filter(matches[filter])
    .filter((item) => `${item.name} ${item.employeeId} ${item.department}`.toLowerCase().includes(search.trim().toLowerCase()));
  const tiles = [
    ['People', data.totals.people, ''],
    ['Checked in now', data.totals.in, 'text-approved'],
    ['Present', data.totals.present, 'text-approved'],
    [
      data.date === data.today ? 'Not in yet' : 'Absent',
      data.date === data.today ? data.totals.notYet : data.totals.absent,
      'text-rejected',
    ],
    ['On leave', data.totals.leave, 'text-accent'],
  ];

  return (
    <div className="space-y-4">
      <PageHeading
        title="Team attendance"
        actions={
          <a
            href={`/api/attendance/team.xlsx${toQuery({ month: data.date.slice(0, 7) })}`}
            download
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-sm font-medium shadow-card hover:bg-bg max-sm:h-11"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export month
          </a>
        }
      >
        Who checked in, who left and who is away. Shift {data.shift.start} to {data.shift.end}.
      </PageHeading>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, value, tone]) => (
          <div key={label} className="rounded-xl border border-line bg-surface px-3 py-2.5 shadow-card">
            <p className="text-[12px] text-muted">{label}</p>
            <p className={`text-lg font-semibold tabular-nums ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      <Panel>
        <LoadingBar show={isFetching} />
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-1">
            <IconButton label="Day before" onClick={() => setDate(addDay(data.date, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </IconButton>
            <h2 className="min-w-40 text-center text-sm font-semibold">
              {data.date === data.today ? 'Today, ' : `${weekday(data.date)}, `}
              {longDate(data.date)}
            </h2>
            <IconButton label="Next day" disabled={data.date >= data.today} onClick={() => setDate(addDay(data.date, 1))}>
              <ChevronRight className="h-4 w-4" />
            </IconButton>
          </div>
          <Tabs tabs={FILTERS} value={filter} onChange={setFilter} label="Show" />
          <label className="relative ml-auto min-w-0 flex-[0_1_220px]">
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
        {!items.length ? (
          <Empty title="Nobody here" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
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
      <PersonMonth person={opened} onClose={() => setOpened(null)} />
    </div>
  );
}
