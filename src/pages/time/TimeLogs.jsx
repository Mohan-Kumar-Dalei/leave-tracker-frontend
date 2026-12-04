import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Play, Plus, Send, Square, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StatusBadge } from '../../components/StatusBadge';
import {
  Button,
  ConfirmDialog,
  Empty,
  IconButton,
  LoadError,
  LoadingBar,
  PageHeading,
  Panel,
  PanelTitle,
  RowsSkeleton,
  inputClass,
} from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { shortDate } from '../../lib/dates';
import { useToast } from '../../lib/toast';
import {
  DayMark,
  LogDialog,
  LogsByDay,
  ProjectJobPicker,
  addDays,
  clock,
  hoursText,
  localToday,
  sheetRange,
  useTimeOptions,
  weekStart,
} from './timeShared';

// The running clock of the timer, ticking each second.
function useElapsed(timer) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!timer) return undefined;
    const handle = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(handle);
  }, [timer]);
  if (!timer) return 0;
  // The server's clock decides when it started; the browser's may differ.
  const skew = new Date(timer.now).getTime() - timer.receivedAt;
  return Math.max(0, Math.floor((now + skew - new Date(timer.startedAt).getTime()) / 1000));
}

const stopwatch = (seconds) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');

// Start a timer on a job, or see the running one and stop it (which logs
// its time for today).
function TimerBar({ timer }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: options } = useTimeOptions();
  const [pick, setPick] = useState({ project: '', job: '' });
  const [workItem, setWorkItem] = useState('');
  const [tried, setTried] = useState(false);
  const elapsed = useElapsed(timer);
  const done = () => queryClient.invalidateQueries({ queryKey: ['time'] });

  const start = useMutation({
    mutationFn: () => api.post('/time/timer/start', { ...pick, workItem: workItem.trim() }),
    onSuccess: () => {
      setWorkItem('');
      setTried(false);
      done();
    },
    onError: (issue) => toast.error('The timer did not start', issue.message),
  });
  const stop = useMutation({
    mutationFn: () => api.post('/time/timer/stop', {}),
    onSuccess: ({ log }) => {
      toast.success(`${hoursText(log.minutes)} logged`, 'From the timer, for today.');
      done();
    },
    onError: (issue) => toast.error('The timer did not stop', issue.message),
  });
  const discard = useMutation({ mutationFn: () => api.delete('/time/timer'), onSuccess: done });

  if (timer) {
    return (
      <Panel className="flex flex-wrap items-center gap-3 border-accent/40 px-4 py-3 sm:px-5">
        <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-approved opacity-60 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-approved" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">
            {timer.job.name} <span className="font-normal text-muted">· {timer.project.name}</span>
          </p>
          {timer.workItem && <p className="truncate text-[13px] text-muted">{timer.workItem}</p>}
        </div>
        <span className="font-mono text-xl font-semibold tabular-nums" aria-live="off">
          {stopwatch(elapsed)}
        </span>
        <Button variant="danger" loading={stop.isPending} onClick={() => stop.mutate()}>
          <Square className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
          Stop
        </Button>
        <IconButton label="Discard the timer without logging" disabled={discard.isPending} onClick={() => discard.mutate()}>
          <Trash2 className="h-4 w-4" />
        </IconButton>
      </Panel>
    );
  }

  const projects = options?.projects ?? [];
  if (!projects.length) return null;
  return (
    <Panel className="px-4 py-3 sm:px-5">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (pick.project && pick.job) start.mutate();
        }}
      >
        <span className="mr-1 text-sm font-semibold">Timer</span>
        <div className="flex min-w-0 flex-[2_1_360px] gap-2">
          <ProjectJobPicker projects={projects} project={pick.project} job={pick.job} invalid={tried} compact onChange={setPick} />
        </div>
        <input
          aria-label="Work item"
          placeholder="Work item"
          maxLength={200}
          value={workItem}
          onChange={(event) => setWorkItem(event.target.value)}
          className={`${inputClass(false)} min-w-0 flex-[1_1_180px]`}
        />
        <Button type="submit" loading={start.isPending}>
          <Play className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true" />
          Start
        </Button>
      </form>
    </Panel>
  );
}

// The seven days of the week, each with its hours and why it is off.
function WeekStrip({ days, logs, today, onPick }) {
  return (
    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
      {days.map((day) => {
        const minutes = logs.filter((log) => log.date === day.date).reduce((sum, log) => sum + log.minutes, 0);
        const off = day.weekend || day.holiday || day.leave?.part === 'full';
        const future = day.date > today;
        return (
          <button
            key={day.date}
            type="button"
            disabled={future}
            onClick={() => onPick(day.date)}
            title={future ? 'A day to come' : `Log time for ${shortDate(day.date)}`}
            className={`group flex min-w-0 flex-col items-center gap-1 rounded-xl border px-1 py-2.5 text-center transition-colors disabled:cursor-default disabled:opacity-50 ${
              day.date === today ? 'border-accent bg-accent-soft/50' : 'border-line bg-surface hover:border-accent/50'
            } ${off && !minutes ? 'bg-sunken/60' : ''}`}
          >
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted">{day.weekday}</span>
            <span className="text-sm font-semibold">{Number(day.date.slice(8))}</span>
            <span className={`text-[13px] tabular-nums ${minutes ? 'font-semibold text-ink' : 'text-muted'}`}>{clock(minutes)}</span>
            <span className="flex h-5 w-full justify-center max-sm:hidden">
              <DayMark day={day} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default function TimeLogs() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [from, setFrom] = useState(() => weekStart(localToday()));
  const to = addDays(from, 6);
  const [logging, setLogging] = useState(null); // { date, log }
  const [removing, setRemoving] = useState(null);
  const [sending, setSending] = useState(false);
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['time', 'logs', from],
    queryFn: async () => {
      const result = await api.get(`/time/logs${toQuery({ from, to })}`);
      return { ...result, timer: result.timer ? { ...result.timer, receivedAt: Date.now() } : null };
    },
    placeholderData: (previous) => previous,
  });

  const remove = useMutation({
    mutationFn: (log) => api.delete(`/time/logs/${log.id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['time'] });
      toast.success('Log removed');
      setRemoving(null);
    },
    onError: (issue) => toast.error('Could not remove it', issue.message),
  });
  const send = useMutation({
    mutationFn: () => api.post('/time/timesheets', { from, to: data.today < to ? data.today : to }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['time'] });
      const names = result.reviewers.map((person) => person.name).join(', ');
      toast.success('Timesheet sent', names ? `To ${names} for approval.` : 'It waits for approval.');
      setSending(false);
    },
    onError: (issue) => {
      toast.error('Could not send it', issue.message);
      setSending(false);
    },
  });

  if (isPending) return <RowsSkeleton rows={8} />;
  if (isError) return <LoadError error={error} onRetry={refetch} />;

  const { days, logs, today, timesheets, timer } = data;
  const total = logs.reduce((sum, log) => sum + log.minutes, 0);
  const billable = logs.filter((log) => log.billable).reduce((sum, log) => sum + log.minutes, 0);
  const open = logs.filter((log) => !log.timesheet);
  const openMinutes = open.reduce((sum, log) => sum + log.minutes, 0);
  const active = timesheets.find((sheet) => sheet.status !== 'rejected');
  const rejected = timesheets.find((sheet) => sheet.status === 'rejected' && !active);
  const thisWeek = weekStart(today);
  const canSend = open.length > 0 && !active && from <= today;

  return (
    <div className="space-y-4">
      <PageHeading
        title="Time logs"
        actions={
          <Button onClick={() => setLogging({ date: today <= to && today >= from ? today : to < today ? to : today })}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Log time
          </Button>
        }
      >
        The hours you spend on each project and job, by hand or with the timer.
      </PageHeading>

      <TimerBar timer={timer} />

      <Panel>
        <LoadingBar show={isFetching} />
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex items-center gap-1">
            <IconButton label="Previous week" onClick={() => setFrom(addDays(from, -7))}>
              <ChevronLeft className="h-4 w-4" />
            </IconButton>
            <h2 className="min-w-40 text-center text-sm font-semibold tabular-nums">
              {shortDate(from)} – {shortDate(to)}
            </h2>
            <IconButton label="Next week" disabled={from >= thisWeek} onClick={() => setFrom(addDays(from, 7))}>
              <ChevronRight className="h-4 w-4" />
            </IconButton>
            {from !== thisWeek && (
              <Button variant="ghost" className="h-8! px-2.5" onClick={() => setFrom(thisWeek)}>
                This week
              </Button>
            )}
          </div>
          <dl className="flex gap-4 text-[13px] text-muted">
            <div>
              <dt className="inline">Total </dt>
              <dd className="inline font-semibold tabular-nums text-ink">{clock(total)}</dd>
            </div>
            <div>
              <dt className="inline">Billable </dt>
              <dd className="inline font-semibold tabular-nums text-ink">{clock(billable)}</dd>
            </div>
          </dl>
          <div className="ml-auto flex items-center gap-2">
            {active && (
              <span className="flex items-center gap-2 text-[13px] text-muted">
                Timesheet <StatusBadge status={active.status} />
              </span>
            )}
            {canSend && (
              <Button variant="secondary" onClick={() => setSending(true)}>
                <Send className="h-4 w-4" aria-hidden="true" />
                Submit for approval
              </Button>
            )}
          </div>
        </div>
        {rejected && !active && (
          <p className="border-b border-line bg-rejected-soft px-4 py-2 text-[13px] text-rejected sm:px-5">
            The timesheet for {sheetRange(rejected)} was rejected{rejected.note ? `: ${rejected.note}` : ''}. Fix the logs and submit again.
          </p>
        )}
        <div className="border-b border-line p-3 sm:p-4">
          <WeekStrip days={days} logs={logs} today={today} onPick={(date) => setLogging({ date })} />
        </div>
        {logs.length ? (
          <LogsByDay
            days={days}
            logs={logs}
            today={today}
            onEdit={(log) => setLogging({ date: log.date, log })}
            onRemove={(log) => setRemoving(log)}
            removing={remove.isPending ? remove.variables?.id : null}
          />
        ) : (
          <Empty title="Nothing logged this week">Pick a day above, or use Log time, to add your hours.</Empty>
        )}
      </Panel>

      {logging && (
        <LogDialog
          key={`${logging.date}|${logging.log?.id ?? 'new'}`}
          open
          date={logging.date}
          log={logging.log}
          today={today}
          days={days}
          onClose={() => setLogging(null)}
        />
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title="Remove this log?"
        body={removing ? `${hoursText(removing.minutes)} on ${removing.job.name}, ${shortDate(removing.date)}.` : ''}
        confirmLabel="Remove"
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate(removing)}
      />
      <ConfirmDialog
        open={sending}
        onClose={() => setSending(false)}
        title="Submit this week's timesheet?"
        body={`${hoursText(openMinutes)} in ${open.length} ${open.length === 1 ? 'log' : 'logs'}, ${shortDate(from)} to ${shortDate(
          today < to ? today : to,
        )}. Once sent, these logs are locked until it is decided.`}
        confirmLabel="Submit"
        loading={send.isPending}
        onConfirm={() => send.mutate()}
      />
    </div>
  );
}
