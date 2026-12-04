import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ChevronLeft, ChevronRight, CircleCheck, CircleDashed, CircleX, Clock3, Palmtree } from 'lucide-react';
import { useState } from 'react';
import { SegmentedTabs } from '../../components/Tabs';
import { Button, IconButton, LoadError, LoadingBar, Panel, Reveal, RowsSkeleton } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { greeting, monthLabel } from '../../lib/dates';
import { PersonCalendar } from './AttendanceCalendar';
import { AttendanceBadge, RegularizeDialog, StatCard, canRegularize, dayLabel, hoursText, timeOf } from './attendanceShared';

const shiftMonth = (month, by) => {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};

function Tile({ label, value, tone = '' }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5 shadow-card">
      <p className="text-[12px] text-muted">{label}</p>
      <p className={`text-lg font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

// The month, a row a day: status, first in, last out and hours, with
// Regularize on a day that needs putting right.
// `compact` (in a side sheet) puts the times under the date.
export function MonthDays({ data, onRegularize, compact = false }) {
  const shown = data.days.filter((day) => day.status !== 'upcoming');
  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-sm ${compact ? '' : 'min-w-[560px]'}`}>
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-muted">
            <th className="px-4 py-2 font-medium sm:px-5">Date</th>
            <th className="px-2 py-2 font-medium">Status</th>
            {!compact && <th className="px-2 py-2 font-medium">First in</th>}
            {!compact && <th className="px-2 py-2 font-medium">Last out</th>}
            <th className="px-2 py-2 text-right font-medium">Hours</th>
            {onRegularize && <th className="px-4 py-2 sm:px-5" aria-label="Actions" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {[...shown].reverse().map((day) => {
            const quiet = ['weekend', 'holiday', 'none'].includes(day.status);
            return (
              <tr key={day.date} className={day.date === data.today ? 'bg-accent-soft/40' : quiet ? 'bg-bg/50' : ''}>
                <td className={`whitespace-nowrap px-4 py-2.5 sm:px-5 ${quiet ? 'text-muted' : 'font-medium'}`}>
                  {dayLabel(day.date)}
                  {compact && day.firstIn && (
                    <span className="block text-[12px] font-normal tabular-nums text-muted">
                      {timeOf(day.firstIn)} – {day.lastOut && !day.open ? timeOf(day.lastOut) : '…'}
                    </span>
                  )}
                </td>
                <td className="px-2 py-2.5">
                  <AttendanceBadge day={day} />
                </td>
                {!compact && (
                  <td className="whitespace-nowrap px-2 py-2.5 tabular-nums">
                    {day.firstIn ? timeOf(day.firstIn) : <span className="text-muted">—</span>}
                  </td>
                )}
                {!compact && (
                  <td className="whitespace-nowrap px-2 py-2.5 tabular-nums">
                    {day.lastOut && !day.open ? timeOf(day.lastOut) : <span className="text-muted">—</span>}
                  </td>
                )}
                <td className="px-2 py-2.5 text-right tabular-nums">
                  {day.minutes ? hoursText(day.minutes) : <span className="text-muted">—</span>}
                </td>
                {onRegularize && (
                  <td className="px-4 py-1.5 text-right sm:px-5">
                    {canRegularize(day, data.today, data.regularization.days) &&
                      !data.regularization.requests.some((item) => item.date === day.date && item.status === 'pending') && (
                        <button
                          type="button"
                          onClick={() => onRegularize(day)}
                          className="rounded-lg px-2 py-1 text-[13px] font-medium text-accent hover:bg-accent-soft"
                        >
                          Regularize
                        </button>
                      )}
                    {data.regularization.requests.some((item) => item.date === day.date && item.status === 'pending') && (
                      <span className="text-[12px] text-pending">Request waiting</span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function MonthSummary({ data, compact = false }) {
  const { summary, regularization } = data;
  return (
    <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${compact ? '' : 'lg:grid-cols-5'}`}>
      <Tile label="Present" value={summary.present} tone="text-approved" />
      <Tile label="Absent" value={summary.absent} tone={summary.absent ? 'text-rejected' : ''} />
      <Tile label="Leave" value={summary.leave} />
      <Tile label="Hours worked" value={hoursText(summary.minutes)} />
      <Tile label="Regularizations left" value={`${regularization.left}/${regularization.limit}`} />
    </div>
  );
}

export default function MyAttendance() {
  const { user } = useAuth();
  const [month, setMonth] = useState(null);
  const [view, setView] = useState('calendar');
  // A day of the month to put right, or 'pick' to choose any day.
  const [regularizing, setRegularizing] = useState(null);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['attendance', 'month', month],
    queryFn: () => api.get(`/attendance/month${toQuery({ month: month ?? undefined })}`),
    placeholderData: (previous) => previous,
  });

  if (isPending) return <RowsSkeleton rows={8} />;
  if (isError) return <LoadError error={error} onRetry={refetch} />;
  const [year, number] = data.month.split('-').map(Number);
  const thisMonth = data.today.slice(0, 7);
  const { summary, regularization } = data;
  const waiting = (day) => regularization.requests.some((item) => item.date === day.date && item.status === 'pending');
  const canPick = (day) => canRegularize(day, data.today, regularization.days) && !waiting(day);

  return (
    <div className="space-y-4">
      <Reveal className="flex flex-wrap items-end justify-between gap-3 pb-2">
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-2xl">
            {greeting()}, {(user?.name ?? '').split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Your attendance for {monthLabel(year, number - 1)}. Shift {data.shift.start} to {data.shift.end}; 8 hours make a full day.
          </p>
        </div>
        <Button onClick={() => setRegularizing('pick')}>
          <CalendarClock className="h-4 w-4" aria-hidden="true" />
          Regularize a day
        </Button>
      </Reveal>

      <Reveal delay={0.04}>
        <div className="@container">
          <div className="grid grid-cols-2 gap-3 @4xl:grid-cols-6">
            <StatCard index={0} ink="text-approved" label="Present" value={summary.present} icon={CircleCheck} />
            <StatCard index={1} ink="text-pending" label="Half days" value={summary.halfDays} icon={CircleDashed} />
            <StatCard index={2} ink="text-rejected" label="Absent" value={summary.absent} icon={CircleX} />
            <StatCard index={3} ink="text-accent" label="Leave" value={summary.leave} icon={Palmtree} />
            <StatCard
              index={4}
              ink="text-[#0b7ea4] dark:text-[#5cc8ec]"
              label="Hours worked"
              value={hoursText(summary.minutes)}
              icon={Clock3}
            />
            <StatCard
              index={5}
              ink="text-[#a8650b] dark:text-[#f5c26b]"
              label="Regularizations left"
              value={regularization.left}
              note={`of ${regularization.limit}`}
              icon={CalendarClock}
            />
          </div>
        </div>
      </Reveal>

      <Reveal delay={0.08}>
        <Panel>
          <LoadingBar show={isFetching} />
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-2 sm:px-4">
            <div className="flex items-center gap-1">
              <IconButton label="Previous month" onClick={() => setMonth(shiftMonth(data.month, -1))}>
                <ChevronLeft className="h-4 w-4" />
              </IconButton>
              <h2 className="min-w-36 text-center text-[15px]">{monthLabel(year, number - 1)}</h2>
              <IconButton label="Next month" disabled={data.month >= thisMonth} onClick={() => setMonth(shiftMonth(data.month, 1))}>
                <ChevronRight className="h-4 w-4" />
              </IconButton>
            </div>
            <div className="ml-auto">
              <SegmentedTabs
                label="View"
                tabs={[
                  ['calendar', 'Calendar'],
                  ['list', 'List'],
                ]}
                value={view}
                onChange={setView}
              />
            </div>
          </div>
          {view === 'calendar' ? (
            <>
              <PersonCalendar days={data.days} today={data.today} onPick={setRegularizing} canPick={canPick} />
              <p className="px-4 py-2 text-[12px] text-muted">Click a day gone by to regularize it.</p>
            </>
          ) : (
            <MonthDays data={data} onRegularize={setRegularizing} />
          )}
        </Panel>
      </Reveal>
      {regularizing && (
        <RegularizeDialog
          day={regularizing === 'pick' ? null : regularizing}
          left={regularization.left}
          limit={regularization.limit}
          onClose={() => setRegularizing(null)}
        />
      )}
    </div>
  );
}
