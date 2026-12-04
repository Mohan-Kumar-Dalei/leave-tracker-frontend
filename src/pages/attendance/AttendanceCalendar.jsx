import { hoursText, timeOf } from './attendanceShared';

// A month of attendance as Zoho People draws it: a week to a row from Sunday,
// the weekly off shaded, today's date in a blue pill, and on each day a small
// card: Present with the hours, Half day, Absent, the leave or the holiday.

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// The colours of a day's card: a soft fill with a firmer edge on the left.
const TONE = {
  green: 'border-approved bg-approved-soft text-ink',
  amber: 'border-pending bg-pending-soft text-ink',
  red: 'border-rejected bg-rejected-soft text-ink',
  blue: 'border-accent bg-accent-soft text-ink',
  grey: 'border-line bg-sunken text-muted',
};

export function Chip({ tone, title, note, className = '' }) {
  return (
    <span
      className={`block min-w-0 rounded-md border border-l-[3px] px-2 py-1 text-left leading-tight ${TONE[tone]} ${className}`}
      title={[title, note].filter(Boolean).join(', ')}
    >
      <span className="block truncate text-[12px] font-medium">{title}</span>
      {note && <span className="block truncate text-[11px] tabular-nums text-muted">{note}</span>}
    </span>
  );
}

const hrs = (minutes) => `${hoursText(minutes)} Hrs`;

// What one person's day says. `full` is false for a colleague, who sees
// whether someone was in, not their times.
export function dayChips(day, { full = true } = {}) {
  const chips = [];
  const halfLeave = day.leave && day.leave.part !== 'full' && day.status !== 'leave';
  switch (day.status) {
    case 'present':
    case 'checked-out':
      chips.push(['green', 'Present', full && day.minutes ? hrs(day.minutes) : day.regularized ? 'Regularized' : '']);
      break;
    case 'checked-in':
      chips.push(['green', 'Checked in', full && day.firstIn ? `since ${timeOf(day.firstIn)}` : '']);
      break;
    case 'half-day':
      chips.push(['amber', 'Half day', full && day.minutes ? hrs(day.minutes) : '']);
      break;
    case 'absent':
      chips.push(['red', 'Absent', day.missingCheckout ? 'Check-out missing' : '']);
      break;
    case 'not-yet':
      chips.push(['grey', 'Yet to check in', '']);
      break;
    case 'leave':
      chips.push(['blue', day.leave?.type ?? 'Leave', '']);
      break;
    case 'holiday':
      chips.push(['blue', `${day.holiday ?? 'Holiday'}(Holiday)`, '']);
      break;
    default:
  }
  if (halfLeave) chips.push(['blue', `${day.leave.part === 'first' ? 'First' : 'Second'} half leave`, day.leave.type ?? '']);
  return chips;
}

// The month. `days` are the month's days in order (each with `date` and
// `status`), `renderDay(day)` what shows inside a day, and `onPick(day)`,
// when given, makes the days that `canPick(day)` allows into buttons.
export function MonthCalendar({ days, today, renderDay, onPick, canPick = () => true, label = 'Attendance calendar' }) {
  if (!days.length) return null;
  const lead = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const cells = [...Array(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  return (
    <div className="overflow-x-auto">
      <div role="grid" aria-label={label} className="grid min-w-[640px] grid-cols-7 border-l border-t border-line">
        {WEEK.map((name) => (
          <div key={name} role="columnheader" className="border-b border-r border-line px-2 py-1.5 text-[12px] font-medium text-muted">
            {name}
          </div>
        ))}
        {cells.map((day, index) => {
          if (!day) return <div key={`blank-${index}`} className="min-h-24 border-b border-r border-line bg-bg/40" />;
          // The weekly off, shaded even before it comes.
          const off = day.status === 'weekend' || (day.status === 'upcoming' && ['Sat', 'Sun'].includes(day.weekday));
          const isToday = day.date === today;
          const pickable = onPick && canPick(day);
          const body = (
            <>
              <span
                className={`mb-1.5 inline-grid h-6 min-w-6 place-items-center rounded-md px-1 text-[12px] tabular-nums ${
                  isToday ? 'bg-accent font-semibold text-on-accent' : day.date > today ? 'text-muted/70' : 'text-muted'
                }`}
              >
                {Number(day.date.slice(8))}
              </span>
              <span className="flex w-full flex-col gap-1">{renderDay(day)}</span>
            </>
          );
          const cellClass = `min-h-24 min-w-0 border-b border-r border-line p-1.5 text-left align-top ${
            off ? 'bg-[#fff6e3] dark:bg-[#2a2216]' : 'bg-surface'
          }`;
          return pickable ? (
            <button
              key={day.date}
              type="button"
              role="gridcell"
              onClick={() => onPick(day)}
              className={`${cellClass} flex flex-col items-start justify-start transition-colors hover:bg-accent-soft/40 focus-visible:relative focus-visible:z-10`}
            >
              {body}
            </button>
          ) : (
            <div key={day.date} role="gridcell" className={cellClass}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// One person's month, as chips.
export function PersonCalendar({ days, today, full = true, onPick, canPick }) {
  return (
    <MonthCalendar
      days={days}
      today={today}
      onPick={onPick}
      canPick={canPick}
      renderDay={(day) => dayChips(day, { full }).map(([tone, title, note]) => <Chip key={title} tone={tone} title={title} note={note} />)}
    />
  );
}
