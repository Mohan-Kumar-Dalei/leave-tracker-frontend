import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock3, Lock, Pencil, Plus, Timer, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { StatusBadge } from '../../components/StatusBadge';
import { Button, Dialog, FormError, IconButton, LoadError, RowsSkeleton, SelectBox, inputClass } from '../../components/ui';
import { api } from '../../lib/api';
import { shortDate, slashDate, weekday } from '../../lib/dates';
import { useToast } from '../../lib/toast';

// What the time tracker's pages share: hours as people write them, weeks,
// the log form and a timesheet's detail.

const DAY_MS = 86400000;
const asDate = (value) => new Date(`${value}T00:00:00.000Z`);
export const toDay = (date) => date.toISOString().slice(0, 10);
export const addDays = (value, amount) => toDay(new Date(asDate(value).getTime() + amount * DAY_MS));
export const localToday = () => new Intl.DateTimeFormat('en-CA').format(new Date());

// The Monday of the week a day is in.
export const weekStart = (value) => addDays(value, -((asDate(value).getUTCDay() + 6) % 7));

// 90 -> "1h 30m", 0 -> "0h".
export function hoursText(minutes = 0) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h && m) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

// 90 -> "01:30", as Zoho shows a day's total.
export const clock = (minutes = 0) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.round(minutes % 60)).padStart(2, '0')}`;

// What someone typed for hours: "2:30", "2.5", "2h 30m", "45m" or "3".
export function parseHours(text) {
  const value = String(text ?? '')
    .trim()
    .toLowerCase();
  if (!value) return null;
  let match = value.match(/^(\d{1,2}):([0-5]?\d)$/);
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  match = value.match(/^(?:(\d{1,2})\s*h)?\s*(?:(\d{1,3})\s*m)?$/);
  if (match && (match[1] || match[2])) return Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0);
  if (/^\d{1,2}(\.\d{1,2})?$/.test(value)) return Math.round(Number(value) * 60);
  return null;
}

export const minutesInput = (minutes) => (minutes ? clock(minutes).replace(/^0(\d)/, '$1') : '');

// Why a day is different: the weekly off, a holiday, or leave.
export function dayMark(day) {
  if (!day) return null;
  if (day.holiday) return { label: day.holiday, tone: 'bg-accent-soft text-accent' };
  if (day.weekend) return { label: 'Weekend', tone: 'bg-sunken text-muted' };
  if (day.leave) {
    const part = { full: 'Leave', first: 'First half leave', second: 'Second half leave' }[day.leave.part];
    return { label: part, tone: 'bg-pending-soft text-pending', title: day.leave.type };
  }
  return null;
}

export function DayMark({ day, className = '' }) {
  const mark = dayMark(day);
  if (!mark) return null;
  return (
    <span
      title={mark.title}
      className={`inline-block max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-medium ${mark.tone} ${className}`}
    >
      {mark.label}
    </span>
  );
}

export function BillableTag({ billable }) {
  return billable ? (
    <span className="rounded-full bg-approved-soft px-2 py-0.5 text-[11px] font-medium text-approved">Billable</span>
  ) : (
    <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-muted">Non-billable</span>
  );
}

export const dayLabel = (value) => `${weekday(value)}, ${shortDate(value)}`;

export const useTimeOptions = () => useQuery({ queryKey: ['time', 'options'], queryFn: () => api.get('/time/options'), staleTime: 60000 });

// ----- The log form ----------------------------------------------------------

const blankRow = () => ({
  key: Math.random().toString(36).slice(2),
  project: '',
  job: '',
  workItem: '',
  billable: null,
  description: '',
  hours: '',
  start: '',
  end: '',
  picking: false,
});

// "HH:mm" (24 hour) as minutes, and as people read it ("10:30 AM").
const clockMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
export const twelveHour = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const nowClock = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

// "Log time using": the hours as a number, or a start and end time that give
// them, as Zoho People offers on its time log form.
function LogTimeUsing({ row, onConfirm, onCancel }) {
  const [mode, setMode] = useState('range');
  const [start, setStart] = useState(row.start || '10:00');
  const [end, setEnd] = useState(() => row.end || (nowClock() > (row.start || '10:00') ? nowClock() : '11:00'));
  const [problem, setProblem] = useState('');
  const spent = start && end ? clockMinutes(end) - clockMinutes(start) : 0;
  const confirm = () => {
    if (mode === 'hours') return onConfirm({ start: '', end: '' });
    if (!start || !end) return setProblem('Fill in both times.');
    if (spent < 1) return setProblem('The end time must be after the start time.');
    return onConfirm({ start, end, hours: minutesInput(spent) });
  };
  const option = (value, label) => (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium">
      <input
        type="radio"
        name={`using-${row.key}`}
        checked={mode === value}
        onChange={() => setMode(value)}
        className="h-4 w-4 accent-accent"
      />
      {label}
    </label>
  );
  return (
    <div className="space-y-3 rounded-xl border border-line bg-sunken/60 p-3">
      <p className="text-sm font-semibold">Log time using</p>
      <div className="space-y-3 rounded-lg border border-line bg-surface p-3">
        {option('range', 'Start and end time')}
        {mode === 'range' && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-sunken/70 p-2.5">
            <input
              type="time"
              aria-label="Start time"
              value={start}
              onChange={(event) => setStart(event.target.value)}
              className={`${inputClass(false)} w-36! tabular-nums`}
            />
            <span className="text-muted">–</span>
            <input
              type="time"
              aria-label="End time"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
              className={`${inputClass(spent < 1)} w-36! tabular-nums`}
            />
            <span className="ml-auto text-[13px] tabular-nums text-muted">{spent > 0 ? `${clock(spent)} hrs` : ''}</span>
          </div>
        )}
        {option('hours', 'Hours')}
      </div>
      {problem && <p className="text-[13px] text-rejected">{problem}</p>}
      <div className="flex gap-2">
        <Button className="h-8!" onClick={confirm}>
          Confirm
        </Button>
        <Button variant="secondary" className="h-8!" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function jobsOf(projects, projectId) {
  return projects.find((project) => project.id === projectId)?.jobs ?? [];
}

// A project and a job to pick, in two dropdowns.
export function ProjectJobPicker({ projects, project, job, onChange, invalid, compact = false }) {
  const jobs = jobsOf(projects, project);
  return (
    <>
      <SelectBox
        aria-label="Project"
        value={project}
        error={invalid && !project}
        className={compact ? 'min-w-0 flex-1' : 'w-full'}
        onChange={(event) => {
          const nextJobs = jobsOf(projects, event.target.value);
          onChange({ project: event.target.value, job: nextJobs.length === 1 ? nextJobs[0].id : '' });
        }}
      >
        <option value="">Pick a project</option>
        {projects.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </SelectBox>
      <SelectBox
        aria-label="Job"
        value={job}
        error={invalid && !job}
        className={compact ? 'min-w-0 flex-1' : 'w-full'}
        onChange={(event) => onChange({ project, job: event.target.value })}
      >
        <option value="">{project ? 'Pick a job' : 'Pick a project first'}</option>
        {jobs.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </SelectBox>
    </>
  );
}

function BillableSwitch({ value, onChange }) {
  return (
    <div role="radiogroup" aria-label="Billing" className="inline-flex rounded-lg bg-sunken p-0.5 text-[13px] font-medium">
      {[
        [false, 'Non-billable'],
        [true, 'Billable'],
      ].map(([option, label]) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
          className={`h-8 rounded-md px-2.5 transition-colors ${value === option ? 'bg-surface text-ink shadow-card ring-1 ring-line' : 'text-muted hover:text-ink'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// Logs a day's time in one go (rows of project, job, work item, billing, a
// note and hours), or changes one log (`log`). Opens on `date`.
export function LogDialog({ open, onClose, date, log, today, days = [] }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: options, isPending, isError, error, refetch } = useTimeOptions();
  const [day, setDay] = useState(date);
  const [rows, setRows] = useState(() =>
    log
      ? [
          {
            key: log.id,
            project: log.project.id,
            job: log.job.id,
            workItem: log.workItem,
            billable: log.billable,
            description: log.description,
            hours: minutesInput(log.minutes),
            start: log.startTime ?? '',
            end: log.endTime ?? '',
            picking: false,
          },
        ]
      : [blankRow()],
  );
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState('');
  const projects = options?.projects ?? [];

  const change = (key, patch) => setRows((list) => list.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const minutesOf = (row) => (row.start && row.end ? clockMinutes(row.end) - clockMinutes(row.start) : parseHours(row.hours));
  const total = rows.reduce((sum, row) => sum + (minutesOf(row) ?? 0), 0);
  const rowValid = (row) => row.project && row.job && (minutesOf(row) ?? 0) > 0 && minutesOf(row) <= 1440;
  const billableOf = (row) => row.billable ?? jobsOf(projects, row.project).find((job) => job.id === row.job)?.billable ?? false;
  const shownDay = days.find((item) => item.date === day);

  const save = useMutation({
    mutationFn: () => {
      const body = rows.map((row) => ({
        project: row.project,
        job: row.job,
        workItem: row.workItem.trim(),
        billable: billableOf(row),
        description: row.description.trim(),
        // A start and end time give the hours on the server too.
        ...(row.start && row.end ? { startTime: row.start, endTime: row.end } : { minutes: minutesOf(row) }),
      }));
      return log ? api.patch(`/time/logs/${log.id}`, { ...body[0], date: day }) : api.post('/time/logs', { date: day, rows: body });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['time'] });
      toast.success(log ? 'Log saved' : `${hoursText(total)} logged`, dayLabel(day));
      onClose();
    },
    onError: (issue) => setProblem(issue.message),
  });

  const submit = () => {
    setTried(true);
    setProblem('');
    if (!day) return setProblem('Pick the day.');
    if (!rows.every(rowValid)) return setProblem('Each row needs a project, a job and the hours (like 2:30 or 1.5).');
    if (total > 1440) return setProblem('A day has only 24 hours.');
    return save.mutate();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={log ? 'Edit time log' : 'Log time'}
      footer={
        <>
          <span className="mr-auto self-center text-sm text-muted">
            Total <strong className="tabular-nums text-ink">{clock(total)}</strong> hrs
          </span>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={submit}>
            {log ? 'Save' : 'Log time'}
          </Button>
        </>
      }
    >
      {isPending ? (
        <RowsSkeleton rows={3} />
      ) : isError ? (
        <LoadError error={error} onRetry={refetch} />
      ) : !projects.length ? (
        <p className="text-sm text-muted">
          There are no projects to log time to yet. An assistant manager or a manager adds them under Time Tracker, Projects.
        </p>
      ) : (
        <div className="space-y-4">
          <div>
            <label htmlFor="log-day" className="mb-1.5 block text-[13px] font-medium">
              Date
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="log-day"
                type="date"
                max={today}
                value={day}
                onChange={(event) => setDay(event.target.value)}
                className={`${inputClass(tried && !day)} w-44!`}
              />
              <DayMark day={shownDay} />
            </div>
          </div>
          {rows.map((row, index) => (
            <fieldset key={row.key} className="space-y-2.5 rounded-xl border border-line p-3">
              <legend className="flex w-full items-center justify-between px-1 text-[13px] font-medium text-muted">
                {rows.length > 1 ? `Entry ${index + 1}` : 'Entry'}
              </legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <ProjectJobPicker
                  projects={projects}
                  project={row.project}
                  job={row.job}
                  invalid={tried}
                  onChange={(patch) => change(row.key, { ...patch, billable: null })}
                />
              </div>
              <input
                aria-label="Work item"
                placeholder="Work item (what you worked on)"
                maxLength={200}
                value={row.workItem}
                onChange={(event) => change(row.key, { workItem: event.target.value })}
                className={inputClass(false)}
              />
              <textarea
                aria-label="Description"
                placeholder="Description"
                rows={2}
                maxLength={1000}
                value={row.description}
                onChange={(event) => change(row.key, { description: event.target.value })}
                className={`${inputClass(false)} h-auto! resize-y py-2`}
              />
              <div className="flex flex-wrap items-center gap-2">
                <BillableSwitch value={billableOf(row)} onChange={(billable) => change(row.key, { billable })} />
                <input
                  aria-label="Hours"
                  placeholder="Hours"
                  inputMode="decimal"
                  value={row.hours}
                  // Typing the hours drops the start and end time.
                  onChange={(event) => change(row.key, { hours: event.target.value, start: '', end: '' })}
                  className={`${inputClass(tried && !(minutesOf(row) > 0))} ml-auto w-28! text-right tabular-nums`}
                />
                <IconButton
                  label="Log time using start and end time"
                  className={row.picking || row.start ? 'bg-accent-soft text-accent' : ''}
                  onClick={() => change(row.key, { picking: !row.picking })}
                >
                  <Clock3 className="h-4 w-4" />
                </IconButton>
                {rows.length > 1 && (
                  <IconButton label="Remove this entry" onClick={() => setRows((list) => list.filter((item) => item.key !== row.key))}>
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                )}
              </div>
              {row.start && row.end && !row.picking && (
                <p className="text-right text-[12px] tabular-nums text-muted">
                  {twelveHour(row.start)} – {twelveHour(row.end)}
                </p>
              )}
              {row.picking && (
                <LogTimeUsing
                  row={row}
                  onCancel={() => change(row.key, { picking: false })}
                  onConfirm={(patch) => change(row.key, { ...patch, picking: false })}
                />
              )}
            </fieldset>
          ))}
          {!log && rows.length < 20 && (
            <Button variant="secondary" onClick={() => setRows((list) => [...list, blankRow()])}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add another entry
            </Button>
          )}
          <FormError>{problem}</FormError>
        </div>
      )}
    </Dialog>
  );
}

// ----- Logs, by day ----------------------------------------------------------

// A day's logs as rows: the job and project, what was done, billing and
// hours; open ones can be changed or removed.
export function LogRows({ logs, onEdit, onRemove, removing }) {
  return (
    <ul className="divide-y divide-line">
      {logs.map((log) => (
        <li key={log.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-medium">{log.job.name}</span>
              <span className="text-muted">· {log.project.name}</span>
              <BillableTag billable={log.billable} />
              {log.source === 'timer' && (
                <span title="Logged with the timer" className="text-muted">
                  <Timer className="h-3.5 w-3.5" aria-label="Timer" />
                </span>
              )}
            </p>
            {log.workItem && <p className="mt-0.5 text-[13px] text-ink">{log.workItem}</p>}
            {log.description && <p className="mt-0.5 whitespace-pre-line text-[13px] text-muted">{log.description}</p>}
          </div>
          <span className="shrink-0 pt-0.5 text-right text-sm font-semibold tabular-nums">
            {clock(log.minutes)}
            {log.startTime && (
              <span className="block text-[12px] font-normal text-muted">
                {twelveHour(log.startTime)} – {twelveHour(log.endTime)}
              </span>
            )}
          </span>
          {onEdit &&
            (log.timesheet ? (
              <span title="In a timesheet sent for approval" className="grid h-9 w-9 shrink-0 place-items-center text-muted">
                <Lock className="h-4 w-4" aria-label="Locked" />
              </span>
            ) : (
              <span className="-my-1 flex shrink-0">
                <IconButton label="Edit this log" onClick={() => onEdit(log)}>
                  <Pencil className="h-4 w-4" />
                </IconButton>
                <IconButton label="Remove this log" disabled={removing === log.id} onClick={() => onRemove(log)}>
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </span>
            ))}
        </li>
      ))}
    </ul>
  );
}

// Days with their logs, a heading for each day with its total.
export function LogsByDay({ days, logs, onEdit, onRemove, removing, onLog, today, showEmpty = false }) {
  const byDay = new Map();
  for (const log of logs) byDay.set(log.date, [...(byDay.get(log.date) ?? []), log]);
  const shown = days.filter((day) => byDay.has(day.date) || (showEmpty && day.date <= today && !day.weekend && !day.holiday));
  if (!shown.length) return null;
  return (
    <div className="divide-y divide-line">
      {shown.map((day) => {
        const list = byDay.get(day.date) ?? [];
        const total = list.reduce((sum, log) => sum + log.minutes, 0);
        return (
          <section key={day.date} aria-label={dayLabel(day.date)}>
            <header className="flex items-center gap-2 bg-bg/60 px-4 py-2 sm:px-5">
              <h3 className="text-[13px] font-semibold">{dayLabel(day.date)}</h3>
              <DayMark day={day} />
              <span className="ml-auto text-[13px] tabular-nums text-muted">
                {clock(total)} <span className="text-[11px]">hrs</span>
              </span>
            </header>
            {list.length ? (
              <LogRows logs={list} onEdit={onEdit} onRemove={onRemove} removing={removing} />
            ) : (
              <p className="flex items-center justify-between px-4 py-3 text-[13px] text-muted sm:px-5">
                Nothing logged.
                {onLog && (
                  <button type="button" className="font-medium text-accent hover:underline" onClick={() => onLog(day.date)}>
                    Log time
                  </button>
                )}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

// ----- A timesheet -----------------------------------------------------------

export const sheetRange = (sheet) =>
  sheet.from === sheet.to ? slashDate(sheet.from) : `${slashDate(sheet.from)} to ${slashDate(sheet.to)}`;

// A timesheet's logs, day by day, and (for whoever decides it) approve or
// reject with a note.
export function TimesheetDialog({ id, onClose }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState('');
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['time', 'timesheet', id],
    queryFn: () => api.get(`/time/timesheets/${id}`),
    enabled: Boolean(id),
  });
  const decide = useMutation({
    mutationFn: (decision) => api.post(`/time/timesheets/${id}/review`, { decision, note: note.trim() || undefined }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['time'] });
      toast.success(`Timesheet ${result.timesheet.status}`, `${result.timesheet.user?.name ?? ''}, ${sheetRange(result.timesheet)}`);
      onClose();
    },
    onError: (issue) => setProblem(issue.message),
  });
  const sheet = data?.timesheet;
  const billable = data?.logs.filter((log) => log.billable).reduce((sum, log) => sum + log.minutes, 0) ?? 0;
  const total = data?.logs.reduce((sum, log) => sum + log.minutes, 0) ?? 0;

  return (
    <Dialog
      open={Boolean(id)}
      onClose={onClose}
      title="Timesheet"
      footer={
        data?.canDecide ? (
          rejecting ? (
            <>
              <Button variant="ghost" onClick={() => setRejecting(false)}>
                Back
              </Button>
              <Button
                variant="danger"
                loading={decide.isPending && decide.variables === 'rejected'}
                onClick={() => (note.trim() ? decide.mutate('rejected') : setProblem('Say why it is rejected, so it can be fixed.'))}
              >
                Reject
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setRejecting(true)}>
                <X className="h-4 w-4" aria-hidden="true" />
                Reject
              </Button>
              <Button loading={decide.isPending && decide.variables === 'approved'} onClick={() => decide.mutate('approved')}>
                <Check className="h-4 w-4" aria-hidden="true" />
                Approve
              </Button>
            </>
          )
        ) : null
      }
    >
      {isPending ? (
        <RowsSkeleton rows={4} />
      ) : isError ? (
        <LoadError error={error} onRetry={refetch} />
      ) : (
        <div className="-mx-5 -my-5">
          <div className="space-y-3 border-b border-line px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{sheet.user?.name}</p>
                <p className="text-[13px] text-muted">
                  {[sheet.user?.employeeId, sheet.user?.designation, sheet.user?.department].filter(Boolean).join(' · ')}
                </p>
              </div>
              <StatusBadge status={sheet.status} />
            </div>
            <p className="text-sm">{sheetRange(sheet)}</p>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[
                ['Total', total],
                ['Billable', billable],
                ['Non-billable', total - billable],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-sunken px-2 py-2">
                  <dt className="text-[11px] text-muted">{label}</dt>
                  <dd className="text-sm font-semibold tabular-nums">{hoursText(value)}</dd>
                </div>
              ))}
            </dl>
            {sheet.note && (
              <p className="rounded-lg bg-rejected-soft px-3 py-2 text-[13px] text-rejected">
                {sheet.reviewedBy?.name ? `${sheet.reviewedBy.name}: ` : ''}
                {sheet.note}
              </p>
            )}
            {sheet.status === 'approved' && sheet.reviewedBy && (
              <p className="text-[13px] text-muted">Approved by {sheet.reviewedBy.name}.</p>
            )}
          </div>
          {rejecting && (
            <div className="border-b border-line px-5 py-4">
              <label htmlFor="reject-note" className="mb-1.5 block text-[13px] font-medium">
                Why is it rejected?
              </label>
              <textarea
                id="reject-note"
                data-autofocus
                rows={3}
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className={`${inputClass(false)} h-auto! py-2`}
                placeholder="Like: add the hours for Tuesday"
              />
            </div>
          )}
          <LogsByDay days={data.days} logs={data.logs} today={data.days.at(-1)?.date} />
          {problem && (
            <div className="px-5 pb-4">
              <FormError>{problem}</FormError>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
