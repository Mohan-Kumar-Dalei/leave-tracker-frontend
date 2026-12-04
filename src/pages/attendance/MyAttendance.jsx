import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, LogIn, LogOut } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton, LoadError, LoadingBar, PageHeading, Panel, PanelTitle, RowsSkeleton } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { monthLabel } from '../../lib/dates';
import {
  AttendanceBadge,
  RegularizeDialog,
  canRegularize,
  dayLabel,
  hoursText,
  stopwatch,
  timeOf,
  useAttendanceStatus,
  useCheck,
  useSince,
} from './attendanceShared';

const shiftMonth = (month, by) => {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year, number - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
};

// Today: check in or out with a big button, the time since the first
// check-in, and each check-in and check-out so far.
function TodayCard() {
  const { data: status } = useAttendanceStatus();
  const check = useCheck();
  const sessions = status?.record?.sessions ?? [];
  const seconds = useSince(status?.checkedIn ? sessions[0]?.in : null, status);
  if (!status) return <Panel className="h-56 animate-pulse" />;
  const inside = status.checkedIn;
  return (
    <Panel>
      <PanelTitle>Today</PanelTitle>
      <div className="flex flex-col items-center gap-3 px-5 py-6 text-center">
        <p className="font-mono text-4xl font-semibold tabular-nums">{inside ? stopwatch(seconds) : hoursText(status.minutes)}</p>
        <p className="text-[13px] text-muted">
          {inside
            ? `Checked in at ${timeOf(sessions[0]?.in)}`
            : sessions.length
              ? `Hours today (shift ${status.shift.start} to ${status.shift.end})`
              : `Shift ${status.shift.start} to ${status.shift.end}`}
        </p>
        <Button
          variant={inside ? 'danger' : 'primary'}
          className={`h-11! min-w-44 rounded-full! ${inside ? '' : 'bg-approved! hover:opacity-90'}`}
          loading={check.isPending}
          onClick={() => check.mutate(inside ? 'check-out' : 'check-in')}
        >
          {inside ? <LogOut className="h-4 w-4" aria-hidden="true" /> : <LogIn className="h-4 w-4" aria-hidden="true" />}
          {inside ? 'Check out' : sessions.length ? 'Check in again' : 'Check in'}
        </Button>
      </div>
      {sessions.length > 0 && (
        <ul className="divide-y divide-line border-t border-line text-sm">
          {sessions.map((session, index) => (
            <li key={session.in} className="flex items-center justify-between px-5 py-2">
              <span className="text-muted">#{index + 1}</span>
              <span className="tabular-nums">
                {timeOf(session.in)} <span className="text-muted">→</span>{' '}
                {session.out ? timeOf(session.out) : <span className="text-approved">now</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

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
  const [month, setMonth] = useState(null);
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

  return (
    <div className="space-y-4">
      <PageHeading title="My attendance">
        Check in when you start and out when you leave. Forgot one? Regularize the day, up to {data.regularization.limit} times a month.
      </PageHeading>
      <div className="grid items-start gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <TodayCard />
        <div className="min-w-0 space-y-4">
          <MonthSummary data={data} />
          <Panel>
            <LoadingBar show={isFetching} />
            <div className="flex items-center gap-1 border-b border-line px-3 py-2 sm:px-4">
              <IconButton label="Previous month" onClick={() => setMonth(shiftMonth(data.month, -1))}>
                <ChevronLeft className="h-4 w-4" />
              </IconButton>
              <h2 className="min-w-36 text-center text-sm font-semibold">{monthLabel(year, number - 1)}</h2>
              <IconButton label="Next month" disabled={data.month >= thisMonth} onClick={() => setMonth(shiftMonth(data.month, 1))}>
                <ChevronRight className="h-4 w-4" />
              </IconButton>
            </div>
            <MonthDays data={data} onRegularize={setRegularizing} />
          </Panel>
        </div>
      </div>
      {regularizing && (
        <RegularizeDialog
          day={regularizing}
          left={data.regularization.left}
          limit={data.regularization.limit}
          onClose={() => setRegularizing(null)}
        />
      )}
    </div>
  );
}
