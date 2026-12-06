import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { monthGrid, monthLabel, slashDate, weekday } from '../lib/dates';
import { IconButton } from './ui';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CHIP = {
  holiday: 'bg-rejected-soft text-rejected',
  restricted: 'bg-[#fff6c2] text-[#7a6200] dark:bg-[#3b3410] dark:text-[#f0dc7a]',
  approved: 'bg-accent-soft text-accent',
  pending: 'bg-pending-soft text-pending',
};

const LEGEND = [
  ['approved', 'Approved'],
  ['pending', 'Pending'],
  ['holiday', 'Holiday'],
  ['restricted', 'Restricted holiday'],
];

// Month view. Wide screens show names inside the cells. On phones the cells are
// too small for names, so a cell shows a count and the chosen day lists below.
export function CalendarGrid({ year, month, today, eventsByDay, onMonthChange, minMonth, maxMonth, weekendDays = [0] }) {
  const cells = useMemo(() => monthGrid(year, month), [year, month]);
  const [picked, setPicked] = useState(null);

  const inMonth = picked && cells.includes(picked);
  const selected = inMonth ? picked : cells.includes(today) ? today : cells.find(Boolean);
  const selectedEvents = eventsByDay[selected] ?? [];

  const step = (delta) => {
    const next = new Date(Date.UTC(year, month + delta, 1));
    onMonthChange(next.getUTCFullYear(), next.getUTCMonth());
  };

  const atStart = minMonth !== undefined && month <= minMonth;
  const atEnd = maxMonth !== undefined && month >= maxMonth;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-3 py-2 sm:px-4">
        <div className="flex items-center gap-1">
          <IconButton label="Previous month" disabled={atStart} onClick={() => step(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </IconButton>
          <h2 className="min-w-36 text-center text-[15px]">{monthLabel(year, month)}</h2>
          <IconButton label="Next month" disabled={atEnd} onClick={() => step(1)}>
            <ChevronRight className="h-4 w-4" />
          </IconButton>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-[13px] text-muted">
          {LEGEND.map(([tone, label]) => (
            <li key={tone} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${CHIP[tone]} ring-1 ring-inset ring-current/25`} />
              {label}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-7 border-b border-line bg-bg text-center text-xs font-medium text-muted">
        {WEEKDAYS.map((day, index) => (
          <div key={day} className={`py-2 ${weekendDays.includes((index + 1) % 7) ? 'text-rejected' : ''}`}>
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {cells.map((cell, index) => {
          const events = cell ? (eventsByDay[cell] ?? []) : [];
          // Columns start on Monday, while day numbers start on Sunday.
          const weekend = weekendDays.includes((index + 1) % 7);
          const holiday = events.some((event) => event.tone === 'holiday');
          // Sundays and office holidays are days off, shown in red.
          const off = weekend || holiday;
          const isToday = cell === today;
          // Every box is the same height: up to three entries, or two and
          // how many more, so a busy day never makes its week taller.
          const shown = events.length > 3 ? events.slice(0, 2) : events;
          // Days outside the month are empty boxes, not buttons.
          if (!cell) {
            return (
              <div
                key={`blank-${index}`}
                aria-hidden="true"
                className={`h-14 border-b border-r border-line sm:h-28 ${weekend ? 'bg-bg/60' : ''} ${index % 7 === 6 ? 'border-r-0' : ''}`}
              />
            );
          }
          return (
            <button
              key={cell}
              type="button"
              onClick={() => setPicked(cell)}
              aria-label={`${slashDate(cell)}, ${events.length} ${events.length === 1 ? 'entry' : 'entries'}`}
              aria-pressed={cell === selected}
              className={`flex h-14 min-w-0 flex-col items-stretch justify-start overflow-hidden border-b border-r border-line p-1 text-left sm:h-28 sm:p-1.5 ${
                holiday ? 'bg-rejected-soft/40' : weekend ? 'bg-bg/60' : ''
              } ${cell === selected ? 'bg-accent-soft' : ''} ${index % 7 === 6 ? 'border-r-0' : ''}`}
            >
              {cell && (
                <>
                  <span
                    className={`inline-grid h-6 w-6 place-items-center rounded-full text-xs font-medium tabular-nums ${
                      isToday ? 'bg-accent text-on-accent' : off ? 'font-semibold text-rejected' : 'text-muted'
                    }`}
                  >
                    {Number(cell.slice(8))}
                  </span>
                  <span className="mt-1 hidden space-y-0.5 sm:block">
                    {shown.map((event) => (
                      <span
                        key={event.key}
                        title={event.detail}
                        className={`block truncate rounded px-1.5 py-0.5 text-[11px] font-medium ${CHIP[event.tone]}`}
                      >
                        {event.label}
                      </span>
                    ))}
                    {events.length > shown.length && (
                      <span className="block px-1.5 text-[11px] text-muted">{events.length - shown.length} more</span>
                    )}
                  </span>
                  {events.length > 0 && (
                    <span className="mt-0.5 block text-center text-xs font-medium tabular-nums text-accent sm:hidden">{events.length}</span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4">
        <p className="text-sm font-medium">
          {slashDate(selected)}, {weekday(selected)}
        </p>
        {selectedEvents.length === 0 && <p className="mt-1 text-sm text-muted">Nobody is on leave and there is no holiday on this day.</p>}
        <ul className="mt-2 space-y-2">
          {selectedEvents.map((event) => (
            <li key={event.key} className="flex items-center gap-2 text-sm">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 shrink-0 rounded-sm ${CHIP[event.tone]} ring-1 ring-inset ring-current/25`}
              />
              <span className="min-w-0">{event.detail}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
