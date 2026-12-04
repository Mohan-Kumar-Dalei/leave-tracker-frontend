import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton, LoadError, LoadingBar, PageHeading, RowsSkeleton } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { monthLabel } from '../../lib/dates';
import {
  ArtPanel,
  AttendanceBadge,
  AttendanceHero,
  ON_NAVY,
  RegularizeDialog,
  canRegularize,
  dayLabel,
  hoursText,
  timeOf,
} from './attendanceShared';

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

// The month's days, counted for the banner's ring.
function monthParts(data) {
  const gone = data.days.filter((day) => day.date <= data.today);
  const count = (...statuses) => gone.filter((day) => statuses.includes(day.status)).length;
  return [
    { label: 'Present', value: count('present', 'checked-out', 'checked-in'), colour: ON_NAVY.present },
    { label: 'Half day', value: count('half-day'), colour: ON_NAVY.half },
    { label: 'Absent', value: count('absent'), colour: ON_NAVY.absent },
    { label: 'Leave', value: count('leave'), colour: ON_NAVY.leave },
  ];
}

export default function MyAttendance() {
  const { user } = useAuth();
  const [month, setMonth] = useState(null);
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
  const parts = monthParts(data);
  const firstName = (data.user?.name ?? user?.name ?? '').split(' ')[0];
  const todayRow = data.days.find((day) => day.date === data.today);

  return (
    <div className="space-y-4">
      <PageHeading
        title="My attendance"
        actions={
          <Button onClick={() => setRegularizing('pick')}>
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            Regularize a day
          </Button>
        }
      >
        Check in and out from your profile on Home. Forgot one? Regularize the day, up to {data.regularization.limit} times a month.
      </PageHeading>

      <AttendanceHero
        eyebrow={monthLabel(year, number - 1)}
        title={firstName ? `Hello, ${firstName}` : 'Your month'}
        middle={data.summary.present}
        middleLabel="present"
        parts={parts}
        facts={[
          ['hours worked', hoursText(data.summary.minutes)],
          ['regularizations left', `${data.regularization.left}/${data.regularization.limit}`],
          ...(data.month === thisMonth && todayRow?.firstIn ? [['in today at', timeOf(todayRow.firstIn)]] : []),
        ]}
      />

      <ArtPanel
        title="Day by day"
        actions={
          <div className="ml-auto flex items-center gap-1">
            <IconButton label="Previous month" onClick={() => setMonth(shiftMonth(data.month, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </IconButton>
            <span className="min-w-32 text-center text-sm font-medium">{monthLabel(year, number - 1)}</span>
            <IconButton label="Next month" disabled={data.month >= thisMonth} onClick={() => setMonth(shiftMonth(data.month, 1))}>
              <ChevronRight className="h-4 w-4" />
            </IconButton>
          </div>
        }
      >
        <LoadingBar show={isFetching} />
        <MonthDays data={data} onRegularize={setRegularizing} />
      </ArtPanel>
      {regularizing && (
        <RegularizeDialog
          day={regularizing === 'pick' ? null : regularizing}
          left={data.regularization.left}
          limit={data.regularization.limit}
          onClose={() => setRegularizing(null)}
        />
      )}
    </div>
  );
}
