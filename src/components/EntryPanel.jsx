import { CalendarDays, Palmtree, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { dayRange, dayWord, monthLabel, slashDate, weekday } from '../lib/dates';
import { StatusBadge } from './StatusBadge';
import { Button, Empty, Panel, RowsSkeleton, SelectBox } from './ui';

export const UPCOMING_FILTERS = [
  ['all', 'Upcoming Leaves & Holidays'],
  ['leave', 'Upcoming Leaves'],
  ['holiday', 'Upcoming Holidays'],
];

export const PAST_FILTERS = [
  ['all', 'Past Leaves & Holidays'],
  ['leave', 'Past Leaves'],
  ['holiday', 'Past Holidays'],
];

// The dashboard's lists also hold the department's leave ("team"): who is
// away and when, never why.
export const MY_UPCOMING_FILTERS = [
  ['all', 'Upcoming Leaves & Holidays'],
  ['leave', 'My upcoming leaves'],
  ['team', 'Who is going on leave'],
  ['holiday', 'Upcoming Holidays'],
];

export const MY_PAST_FILTERS = [
  ['all', 'Past Leaves & Holidays'],
  ['leave', 'My past leaves'],
  ['team', 'Who has taken leave'],
  ['holiday', 'Past Holidays'],
];

function EntryRow({ entry, onAvail }) {
  const isTeam = entry.kind === 'team';
  const isLeave = entry.kind === 'leave' || isTeam;
  const detail = isTeam
    ? `Teammate's leave, ${entry.detail}`
    : isLeave
      ? (entry.detail ?? `${entry.days} ${dayWord(entry.days)}. ${entry.reason}`)
      : entry.note;

  return (
    // Laid out by the width of the list, not the screen. Narrow (a half-width
    // panel, a phone): the date with the status beside it, then the name, then
    // the note on one line. Wide: all four in one row.
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 border-b border-line px-4 py-2.5 last:border-b-0 @md:px-5 @4xl:grid-cols-[170px_minmax(150px,240px)_1fr_90px] @4xl:gap-x-4 @4xl:py-3">
      <p className="col-start-1 row-start-1 text-[13px] tabular-nums text-muted @4xl:col-start-auto @4xl:row-start-auto">
        {isLeave && entry.from !== entry.to ? (
          dayRange(entry.from, entry.to)
        ) : (
          <>
            {slashDate(entry.from)}, {weekday(entry.from)}
          </>
        )}
      </p>
      <p className="col-span-2 flex items-center gap-2 text-sm font-medium @4xl:col-span-1">
        {isTeam ? (
          <Users className="h-4 w-4 shrink-0 text-pending" aria-hidden="true" />
        ) : isLeave ? (
          <Palmtree className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        ) : (
          <CalendarDays className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        )}
        <span className="min-w-0">
          {entry.title}
          {entry.restricted && <span className="font-normal text-muted"> (Restricted)</span>}
        </span>
      </p>
      {/* One line (the whole note shows on hover), so a long mail does not
          make the row tall. */}
      <p title={detail} className="col-span-2 min-w-0 truncate text-[13px] text-muted @4xl:col-span-1">
        {detail}
      </p>
      <div className="col-start-2 row-start-1 justify-self-end @4xl:col-start-auto @4xl:row-start-auto">
        {isLeave && <StatusBadge status={entry.status} />}
        {!isLeave && entry.availed && <span className="text-[13px] font-medium text-accent">Availed</span>}
        {!isLeave && entry.canAvail && (
          <Button variant="secondary" className="h-8!" onClick={() => onAvail(entry)}>
            Avail
          </Button>
        )}
      </div>
    </li>
  );
}

// With `fill`, the panel takes the height its place on the page gives it (on
// a desktop the page lines its panels up), and the list scrolls inside. On
// phones and tablets nothing scrolls inside: the whole page does.
export function EntryPanel({ filters, entries, loading, scroll, fill = false, onAvail, label }) {
  const [filter, setFilter] = useState('all');
  const shown = useMemo(() => (filter === 'all' ? entries : entries.filter((entry) => entry.kind === filter)), [entries, filter]);

  return (
    <Panel className={fill ? 'flex flex-col lg:h-full' : ''}>
      <div className="shrink-0 border-b border-line p-3 sm:px-5">
        <SelectBox aria-label={label} value={filter} onChange={(event) => setFilter(event.target.value)} className="w-full sm:w-64">
          {filters.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </SelectBox>
      </div>
      {loading && <RowsSkeleton rows={3} />}
      {!loading && shown.length === 0 && <Empty title="Nothing here yet" />}
      {!loading && shown.length > 0 && (
        <ul
          tabIndex={scroll ? 0 : undefined}
          className={`@container ${scroll && !fill ? 'lg:max-h-96 lg:overflow-y-auto' : ''} ${fill ? 'lg:min-h-0 lg:flex-1 lg:overflow-y-auto' : ''}`}
        >
          {shown.map((entry, index) => {
            // A heading for each month, kept at the top while its days scroll by.
            const month = entry.from.slice(0, 7);
            const heading = index === 0 || shown[index - 1].from.slice(0, 7) !== month;
            return [
              heading && (
                <li
                  key={`month-${month}`}
                  className="sticky top-0 z-10 border-b border-line bg-sunken/95 px-4 py-1.5 text-xs font-semibold tracking-wide text-muted uppercase backdrop-blur sm:px-5"
                >
                  {monthLabel(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1)}
                </li>
              ),
              <EntryRow key={`${entry.kind}-${entry.id}`} entry={entry} onAvail={onAvail} />,
            ];
          })}
        </ul>
      )}
    </Panel>
  );
}
