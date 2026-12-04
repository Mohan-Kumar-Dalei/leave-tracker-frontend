import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MandalaBackdrop, MandalaCorner } from '../../components/MandalaCorner';
import { Button, Dialog, FormError, Spinner, inputClass } from '../../components/ui';
import { api, toQuery } from '../../lib/api';
import { shortDate, weekday } from '../../lib/dates';
import { useToast } from '../../lib/toast';

// What the attendance pages share: how a day's status looks, times on the
// office clock, the check-in button and the regularization form.

export const OFFICE_ZONE = 'Asia/Kolkata';

export const timeOf = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: OFFICE_ZONE }).toUpperCase()
    : '—';

export function hoursText(minutes = 0) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const dayLabel = (value) => `${weekday(value).slice(0, 3)}, ${shortDate(value)}`;

const STATUS = {
  present: ['Present', 'bg-approved-soft text-approved'],
  'half-day': ['Half day', 'bg-pending-soft text-pending'],
  absent: ['Absent', 'bg-rejected-soft text-rejected'],
  leave: ['Leave', 'bg-accent-soft text-accent'],
  holiday: ['Holiday', 'bg-accent-soft text-accent'],
  weekend: ['Weekend', 'bg-sunken text-muted'],
  'checked-in': ['Checked in', 'bg-approved-soft text-approved'],
  'checked-out': ['Checked out', 'bg-sunken text-ink'],
  'not-yet': ['Not checked in', 'bg-sunken text-muted'],
  upcoming: ['', ''],
  none: ['', ''],
};

export function AttendanceBadge({ day }) {
  if (!day || !STATUS[day.status]?.[0]) return null;
  const [label, tone] = STATUS[day.status];
  const halfLeave = day.leave && day.leave.part !== 'full' && day.status !== 'leave';
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>
        {day.status === 'holiday' && day.holiday ? day.holiday : label}
      </span>
      {halfLeave && (
        <span className="whitespace-nowrap rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
          {day.leave.part === 'first' ? 'First' : 'Second'} half leave
        </span>
      )}
      {day.missingCheckout && (
        <span className="whitespace-nowrap rounded-full border border-rejected/30 px-2 py-0.5 text-[11px] font-medium text-rejected">
          Check-out missing
        </span>
      )}
      {day.regularized && (
        <span className="whitespace-nowrap rounded-full border border-line px-2 py-0.5 text-[11px] font-medium text-muted">
          Regularized
        </span>
      )}
    </span>
  );
}

// Today on the office clock, as YYYY-MM-DD.
export const officeToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: OFFICE_ZONE }).format(new Date());

const shiftDay = (value, by) => new Date(Date.parse(`${value}T00:00:00Z`) + by * 86400000).toISOString().slice(0, 10);

// The oldest day a regularization may be for.
const oldestDay = (today, windowDays) => shiftDay(today, -windowDays);

// A day that can be put right with a regularization: a working day gone by,
// in the last few weeks (also one from before attendance started, with no
// check-in on record).
export const canRegularize = (day, today, windowDays) => {
  if (!day || day.date >= today) return false;
  if (!['absent', 'half-day', 'checked-out', 'not-yet', 'checked-in', 'none'].includes(day.status) && !day.missingCheckout) return false;
  return day.date >= oldestDay(today, windowDays);
};

// Why a day cannot be regularized, or '' when it can.
const notRegularizable = (day) =>
  day.status === 'weekend'
    ? 'This is a weekly off, there is nothing to regularize.'
    : day.status === 'holiday'
      ? `This is a holiday${day.holiday ? ` (${day.holiday})` : ''}, there is nothing to regularize.`
      : day.status === 'leave'
        ? 'You are on leave this day, there is nothing to regularize.'
        : '';

export const useAttendanceStatus = () =>
  useQuery({
    queryKey: ['attendance', 'status'],
    queryFn: async () => ({ ...(await api.get('/attendance/status')), receivedAt: Date.now() }),
    refetchOnWindowFocus: true,
  });

// Seconds since a moment, by the server's clock, ticking each second.
export function useSince(since, status) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return undefined;
    const handle = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(handle);
  }, [since]);
  if (!since || !status) return 0;
  const skew = new Date(status.now).getTime() - status.receivedAt;
  return Math.max(0, Math.floor((now + skew - new Date(since).getTime()) / 1000));
}

export const stopwatch = (seconds) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');

export function useCheck() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (inOrOut) => api.post(`/attendance/${inOrOut}`),
    onSuccess: (state, inOrOut) => {
      queryClient.setQueryData(['attendance', 'status'], { ...state, receivedAt: Date.now() });
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      toast.success(inOrOut === 'check-in' ? 'Checked in' : 'Checked out', `At ${timeOf(state.now)}.`);
    },
    onError: (issue) => toast.error('That did not go through', issue.message),
  });
}

// A request to put a day right: the check-in and check-out it should have,
// and why. Sent to whoever decides the person's leave. Opened on a day of
// the month, or with no `day` to pick any day of the last few weeks.
export function RegularizeDialog({ day: given = null, left: givenLeft, limit: givenLimit, onClose }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const today = officeToday();
  const [date, setDate] = useState(() => given?.date ?? shiftDay(today, -1));
  const picking = !given;
  // The picked day's month: its status, and how many requests are left in it.
  const { data: month, isFetching } = useQuery({
    queryKey: ['attendance', 'month', date.slice(0, 7)],
    queryFn: () => api.get(`/attendance/month${toQuery({ month: date.slice(0, 7) })}`),
    enabled: picking && /^\d{4}-\d{2}-\d{2}$/.test(date),
    placeholderData: (previous) => previous,
  });
  const found = month?.days.find((item) => item.date === date);
  const day = given ?? found ?? { date, status: 'none' };
  const left = given ? givenLeft : month?.month === date.slice(0, 7) ? month.regularization.left : null;
  const limit = givenLimit ?? month?.regularization.limit ?? 3;
  const windowDays = month?.regularization.days ?? 30;
  const waiting = picking && month?.regularization.requests.some((item) => item.date === date && item.status === 'pending');
  const blocked =
    picking && found ? notRegularizable(found) || (waiting ? 'A request for this day is already waiting for approval.' : '') : '';

  const [checkIn, setCheckIn] = useState(() => (given?.firstIn ? timeOf24(given.firstIn) : '10:00'));
  const [checkOut, setCheckOut] = useState(() => (given?.lastOut ? timeOf24(given.lastOut) : '18:00'));
  const [reason, setReason] = useState(given?.missingCheckout ? 'Forgot to check out' : '');
  const [problem, setProblem] = useState('');
  // A picked day starts from its own check-in and check-out, once known.
  const [filledFor, setFilledFor] = useState(given?.date ?? null);
  if (picking && found && filledFor !== date) {
    setFilledFor(date);
    setCheckIn(found.firstIn ? timeOf24(found.firstIn) : '10:00');
    setCheckOut(found.lastOut && !found.open ? timeOf24(found.lastOut) : '18:00');
    if (found.missingCheckout && !reason) setReason('Forgot to check out');
  }

  const send = useMutation({
    mutationFn: () => api.post('/attendance/regularizations', { date, checkIn, checkOut, reason: reason.trim() }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      const names = result.reviewers.map((person) => person.name).join(', ');
      toast.success('Regularization sent', `${names ? `To ${names}. ` : ''}${result.left} of ${limit} left this month.`);
      onClose();
    },
    onError: (issue) => setProblem(issue.message),
  });
  const submit = () => {
    setProblem('');
    if (!date) return setProblem('Pick the day.');
    if (date >= today) return setProblem('Pick a day gone by. Today you can still check in and out.');
    if (date < oldestDay(today, windowDays)) return setProblem(`Only the last ${windowDays} days can be regularized.`);
    if (blocked) return setProblem(blocked);
    if (!checkIn || !checkOut) return setProblem('Fill in both times.');
    if (checkOut <= checkIn) return setProblem('Check-out must be after check-in.');
    if (reason.trim().length < 3) return setProblem('Say what happened.');
    return send.mutate();
  };
  return (
    <Dialog
      open
      kind="modal"
      onClose={onClose}
      title="Regularize attendance"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={send.isPending} onClick={submit} disabled={left === 0 || Boolean(blocked)}>
            Send request
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          {picking ? (
            <div className="min-w-0 flex-1">
              <label htmlFor="reg-date" className="mb-1.5 block text-[13px] font-medium">
                Day
              </label>
              <input
                id="reg-date"
                type="date"
                data-autofocus
                value={date}
                min={oldestDay(today, windowDays)}
                max={shiftDay(today, -1)}
                onChange={(event) => {
                  setProblem('');
                  setDate(event.target.value);
                }}
                className={inputClass(false)}
              />
              <div className="mt-1.5 flex min-h-6 items-center gap-2">
                {isFetching && !found ? <Spinner className="h-3.5 w-3.5" /> : <AttendanceBadge day={day} />}
                {found && day.firstIn && (
                  <span className="text-[12px] tabular-nums text-muted">
                    {timeOf(day.firstIn)} – {day.lastOut && !day.open ? timeOf(day.lastOut) : 'no check-out'}
                  </span>
                )}
                {found?.status === 'none' && <span className="text-[12px] text-muted">No check-in on record</span>}
              </div>
            </div>
          ) : (
            <div>
              <p className="font-semibold">{dayLabel(day.date)}</p>
              <div className="mt-1">
                <AttendanceBadge day={day} />
              </div>
            </div>
          )}
          <p
            className={`shrink-0 rounded-lg px-2.5 py-1.5 text-center text-[12px] ${left === 0 ? 'bg-rejected-soft text-rejected' : 'bg-sunken text-muted'}`}
          >
            <strong className="block text-base tabular-nums text-ink">
              {left ?? '–'}/{limit}
            </strong>
            left this month
          </p>
        </div>
        {blocked && <p className="rounded-lg bg-pending-soft px-3 py-2 text-[13px] text-pending">{blocked}</p>}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="reg-in" className="mb-1.5 block text-[13px] font-medium">
              Check-in
            </label>
            <input
              id="reg-in"
              type="time"
              value={checkIn}
              onChange={(event) => setCheckIn(event.target.value)}
              className={inputClass(false)}
            />
          </div>
          <div>
            <label htmlFor="reg-out" className="mb-1.5 block text-[13px] font-medium">
              Check-out
            </label>
            <input
              id="reg-out"
              type="time"
              value={checkOut}
              onChange={(event) => setCheckOut(event.target.value)}
              className={inputClass(false)}
            />
          </div>
        </div>
        <div>
          <label htmlFor="reg-reason" className="mb-1.5 block text-[13px] font-medium">
            Reason
          </label>
          <textarea
            id="reg-reason"
            {...(picking ? {} : { 'data-autofocus': true })}
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={`${inputClass(false)} h-auto! py-2`}
            placeholder="Like: forgot to check out, was in the office till 6"
          />
        </div>
        <p className="text-[13px] text-muted">
          It goes to whoever approves your leave. Approved, this day takes these times. You can send {limit} a month, for any of the last{' '}
          {windowDays} days.
        </p>
        <FormError>{problem}</FormError>
      </div>
    </Dialog>
  );
}

// "HH:mm" (24 hour) on the office clock, for a time input.
export const timeOf24 = (iso) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: OFFICE_ZONE });

// Check-in on the Home profile card, as Zoho People shows it: the time
// since the day's first check-in (or the hours so far), and the button.
export function ProfileCheckIn() {
  const { data: status } = useAttendanceStatus();
  const check = useCheck();
  const sessions = status?.record?.sessions ?? [];
  const seconds = useSince(status?.checkedIn ? sessions[0]?.in : null, status);
  if (!status) return <div className="mx-auto mt-3 h-[84px] w-full animate-pulse rounded-lg bg-sunken" />;
  const inside = status.checkedIn;
  const shown = inside ? stopwatch(seconds) : `${hoursText(status.minutes)}:00`;
  return (
    <div className="mt-3">
      <p className="font-mono text-xl font-semibold tabular-nums">{shown}</p>
      <p className="text-[12px] text-muted">
        {inside
          ? `Checked in at ${timeOf(sessions[0]?.in)}`
          : sessions.length
            ? `Checked out at ${timeOf(sessions[sessions.length - 1].out)}`
            : 'Yet to check in'}
      </p>
      <button
        type="button"
        disabled={check.isPending}
        onClick={() => check.mutate(inside ? 'check-out' : 'check-in')}
        className={`mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg text-[13px] font-semibold text-white shadow-card transition-opacity hover:opacity-90 disabled:opacity-70 ${
          inside ? 'bg-rejected' : 'bg-approved'
        }`}
      >
        {inside ? <LogOut className="h-4 w-4" aria-hidden="true" /> : <LogIn className="h-4 w-4" aria-hidden="true" />}
        {inside ? 'Check out' : sessions.length ? 'Check in again' : 'Check in'}
      </button>
    </div>
  );
}

// ----- The dashboard look, as the work tracker's ------------------------------

// Colours that read on the navy banner, by what a day (or a person) was.
export const ON_NAVY = {
  present: '#5fd3a0',
  half: '#f2a93b',
  absent: '#ff9b8f',
  leave: '#8fb3ff',
  waiting: 'rgba(255,255,255,0.55)',
};

// A ring split into the parts given (present, half day, absent, leave...),
// each in its colour, over a faint track.
function PartsRing({ parts, size = 104 }) {
  const r = size / 2 - 8;
  const length = 2 * Math.PI * r;
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  let before = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="8" />
      {total > 0 &&
        parts.map((part) => {
          const share = part.value / total;
          const arc = (
            <circle
              key={part.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={part.colour}
              strokeWidth="8"
              strokeDasharray={`${Math.max(0, length * share - (share < 1 ? 2 : 0))} ${length}`}
              strokeDashoffset={-length * before}
              className="transition-[stroke-dasharray] duration-700 ease-out"
            />
          );
          before += share;
          return part.value > 0 ? arc : null;
        })}
    </svg>
  );
}

// The banner: navy, with the Odisha jhoti mandala in its corners, the ring of
// the parts, a tile for each part, and a few facts beside them.
export function AttendanceHero({ eyebrow, title, middle, middleLabel, parts, facts = [] }) {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#1b2654_0%,#141c42_60%,#0f1534_100%)] p-5 text-white shadow-card sm:p-6">
      <MandalaCorner className="absolute -top-20 -right-16 -z-10 h-64 w-64 text-white opacity-[0.14]" />
      <MandalaCorner className="absolute -bottom-24 left-[42%] -z-10 h-56 w-56 text-[#f2a93b] opacity-[0.16]" />
      <MandalaCorner className="absolute -bottom-16 -left-14 -z-10 h-44 w-44 text-white opacity-[0.08]" />
      <div className="flex flex-wrap items-center gap-5">
        <div className="relative grid place-items-center">
          <PartsRing parts={parts} />
          <span className="absolute text-center">
            <span className="block text-xl font-semibold tabular-nums">{middle}</span>
            <span className="block text-[10px] tracking-wide text-white/60 uppercase">{middleLabel}</span>
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium tracking-[0.14em] text-[#f5c26b] uppercase">{eyebrow}</p>
          <h2 className="mt-1 text-xl font-semibold sm:text-2xl">{title}</h2>
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:max-w-xl sm:grid-cols-4">
            {parts.map((part) => (
              <div key={part.label} className="rounded-xl bg-white/[0.07] px-3 py-2 ring-1 ring-white/10 backdrop-blur-sm">
                <dt className="flex items-center gap-1.5 text-[11px] text-white/60">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: part.colour }} aria-hidden="true" />
                  {part.label}
                </dt>
                <dd className="text-lg font-semibold tabular-nums">{part.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {facts.length > 0 && (
          <ul className="flex w-full flex-wrap gap-2 text-xs sm:w-auto sm:flex-col">
            {facts.map(([label, value]) => (
              <li key={label} className="flex items-center gap-2 rounded-full bg-white/[0.07] px-3 py-1.5 ring-1 ring-white/10">
                <span className="font-semibold tabular-nums">{value}</span>
                <span className="text-white/70">{label}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

// A panel with the mandala faintly behind its title.
export function ArtPanel({ title, actions = null, children, className = '' }) {
  return (
    <section className={`relative isolate overflow-hidden rounded-xl border border-line bg-surface shadow-card ${className}`}>
      <MandalaBackdrop className="-top-24 -right-20 h-48 w-48 text-[#a8650b]" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2.5 sm:px-5">
        <h3 className="text-sm font-semibold">{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}
