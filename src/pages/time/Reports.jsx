import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Tabs } from '../../components/Tabs';
import { Empty, LoadError, LoadingBar, PageHeading, Panel, RowsSkeleton, SelectBox, inputClass } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { shortDate, weekday } from '../../lib/dates';
import { addDays, clock, hoursText, localToday, useTimeOptions, weekStart } from './timeShared';

const GROUPS = [
  { id: 'project', label: 'Project' },
  { id: 'job', label: 'Job' },
  { id: 'person', label: 'Employee' },
  { id: 'billable', label: 'Billing' },
  { id: 'date', label: 'Date' },
];

const monthStart = (value) => `${value.slice(0, 7)}-01`;
const monthEnd = (value) => {
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
};

function presets(today) {
  const lastMonth = addDays(monthStart(today), -1);
  return [
    ['week', 'This week', weekStart(today), addDays(weekStart(today), 6)],
    ['last-week', 'Last week', addDays(weekStart(today), -7), addDays(weekStart(today), -1)],
    ['month', 'This month', monthStart(today), monthEnd(today)],
    ['last-month', 'Last month', monthStart(lastMonth), lastMonth],
  ];
}

function Tile({ label, minutes, sub }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
      <p className="text-[12px] font-medium text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{minutes === null ? sub : hoursText(minutes)}</p>
      {minutes !== null && sub && <p className="text-[12px] text-muted">{sub}</p>}
    </div>
  );
}

// Hours by project, job, person, billing or day, for a week, a month or any
// dates; managers see the people they look after, everyone else their own.
export default function Reports() {
  const today = localToday();
  const ranges = presets(today);
  const [preset, setPreset] = useState('month');
  const [custom, setCustom] = useState({ from: monthStart(today), to: today });
  const [groupBy, setGroupBy] = useState('project');
  const [person, setPerson] = useState('');
  const [project, setProject] = useState('');
  const [status, setStatus] = useState('all');
  const picked = ranges.find(([id]) => id === preset);
  const from = picked ? picked[2] : custom.from;
  const to = picked ? picked[3] : custom.to;
  const params = { from, to, groupBy, user: person || undefined, project: project || undefined, status };

  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['time', 'report', params],
    queryFn: () => api.get(`/time/reports${toQuery(params)}`),
    // The last report stays on screen while the next one loads, marked with
    // how it was grouped, so a switch to Date never reads a project's name as
    // a date.
    placeholderData: (previous, previousQuery) => previous && { ...previous, groupBy: previousQuery?.queryKey[2]?.groupBy },
    enabled: Boolean(from && to && from <= to),
  });
  const shownBy = data?.groupBy ?? groupBy;
  const { data: people } = useQuery({ queryKey: ['time', 'people'], queryFn: () => api.get('/time/reports/people') });
  const { data: options } = useTimeOptions();
  const canSeeOthers = data?.canSeeOthers;
  const top = Math.max(1, ...(data?.groups ?? []).map((group) => group.minutes));
  const totals = data?.totals;

  return (
    <div className="space-y-4">
      <PageHeading
        title="Time reports"
        actions={
          <a
            href={`/api/time/reports.xlsx${toQuery(params)}`}
            download
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-sm font-medium shadow-card hover:bg-bg max-sm:h-11"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export to Excel
          </a>
        }
      >
        {canSeeOthers
          ? 'Hours your people logged, by project, job, person or billing.'
          : 'The hours you logged, by project, job or billing.'}
      </PageHeading>

      <Panel className="space-y-3 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            label="Dates"
            value={preset}
            onChange={setPreset}
            tabs={[...ranges.map(([id, label]) => ({ id, label })), { id: 'custom', label: 'Custom' }]}
          />
          {preset === 'custom' && (
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <input
                type="date"
                aria-label="From"
                value={custom.from}
                onChange={(event) => setCustom({ ...custom, from: event.target.value })}
                className={`${inputClass(false)} w-40!`}
              />
              to
              <input
                type="date"
                aria-label="To"
                value={custom.to}
                onChange={(event) => setCustom({ ...custom, to: event.target.value })}
                className={`${inputClass(custom.from > custom.to)} w-40!`}
              />
            </span>
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {canSeeOthers && (
            <SelectBox aria-label="Employee" value={person} onChange={(event) => setPerson(event.target.value)}>
              <option value="">Everyone</option>
              {(people?.items ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </SelectBox>
          )}
          <SelectBox aria-label="Project" value={project} onChange={(event) => setProject(event.target.value)}>
            <option value="">All projects</option>
            {(options?.projects ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectBox>
          <SelectBox aria-label="Timesheet status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">All logged time</option>
            <option value="approved">Approved timesheets only</option>
          </SelectBox>
        </div>
      </Panel>

      {totals && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Total hours" minutes={totals.minutes} sub={`${totals.logs} ${totals.logs === 1 ? 'log' : 'logs'}`} />
          <Tile
            label="Billable"
            minutes={totals.billableMinutes}
            sub={totals.minutes ? `${Math.round((totals.billableMinutes / totals.minutes) * 100)}% of the time` : null}
          />
          <Tile label="Non-billable" minutes={totals.nonBillableMinutes} />
          <Tile label="People" minutes={null} sub={String(totals.people)} />
        </div>
      )}

      <Panel>
        <LoadingBar show={isFetching && !isPending} />
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5 sm:px-5">
          <span className="text-sm font-semibold">
            {shortDate(from)} – {shortDate(to)}
          </span>
          <Tabs
            className="ml-auto"
            label="Group by"
            value={groupBy}
            onChange={setGroupBy}
            tabs={GROUPS.filter((group) => canSeeOthers || group.id !== 'person')}
          />
        </div>
        {isPending ? (
          <RowsSkeleton rows={5} />
        ) : isError ? (
          <LoadError error={error} onRetry={refetch} />
        ) : !data.groups.length ? (
          <Empty title="No time logged">Nothing was logged on these dates{status === 'approved' ? ' in approved timesheets' : ''}.</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[12px] text-muted">
                <th className="px-4 py-2 font-medium sm:px-5">{GROUPS.find((group) => group.id === shownBy)?.label}</th>
                <th className="w-[38%] px-2 py-2 font-medium max-sm:hidden">
                  <span className="sr-only">Share</span>
                </th>
                <th className="px-2 py-2 text-right font-medium max-sm:hidden">Billable</th>
                <th className="px-4 py-2 text-right font-medium sm:px-5">Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.groups.map((group) => (
                <tr key={group.key}>
                  <td className="px-4 py-2.5 sm:px-5">
                    <p className="font-medium">
                      {shownBy === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(group.label)
                        ? `${weekday(group.label)}, ${shortDate(group.label)}`
                        : group.label}
                    </p>
                    <p className="text-[12px] text-muted">
                      {[
                        group.sub,
                        canSeeOthers && shownBy !== 'person' ? `${group.people} ${group.people === 1 ? 'person' : 'people'}` : null,
                        shownBy === 'job' && group.estimatedHours ? `${group.estimatedHours}h estimated` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </td>
                  <td className="px-2 py-2.5 max-sm:hidden">
                    <span className="flex h-2 overflow-hidden rounded-full bg-sunken">
                      <span className="h-full bg-approved" style={{ width: `${(group.billableMinutes / top) * 100}%` }} />
                      <span className="h-full bg-accent" style={{ width: `${((group.minutes - group.billableMinutes) / top) * 100}%` }} />
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums text-muted max-sm:hidden">{clock(group.billableMinutes)}</td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums sm:px-5">{clock(group.minutes)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-bg/60 font-semibold">
                <td className="px-4 py-2.5 sm:px-5">Total</td>
                <td className="max-sm:hidden" />
                <td className="px-2 py-2.5 text-right tabular-nums max-sm:hidden">{clock(totals.billableMinutes)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums sm:px-5">{clock(totals.minutes)}</td>
              </tr>
            </tfoot>
          </table>
        )}
        <p className="flex items-center gap-3 border-t border-line px-4 py-2 text-[12px] text-muted sm:px-5">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-approved" aria-hidden="true" /> Billable
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" /> Non-billable
          </span>
          <span className="ml-auto">Hours as hh:mm</span>
        </p>
      </Panel>
    </div>
  );
}
