import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, Dialog, FormError, inputClass } from '../../components/ui';
import { api } from '../../lib/api';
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

// A day that can be put right with a regularization.
export const canRegularize = (day, today, windowDays) => {
  if (!day || day.date >= today) return false;
  if (!['absent', 'half-day', 'checked-out', 'not-yet', 'checked-in'].includes(day.status) && !day.missingCheckout) return false;
  const oldest = new Date(Date.parse(`${today}T00:00:00Z`) - windowDays * 86400000).toISOString().slice(0, 10);
  return day.date >= oldest;
};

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

// The check-in button in the top bar, as in Zoho People: green "Check in",
// or red "Check out" with the time since the day's first check-in.
export function CheckInButton({ compact = false }) {
  const { data: status } = useAttendanceStatus();
  const check = useCheck();
  const first = status?.record?.sessions?.[0]?.in ?? null;
  const seconds = useSince(status?.checkedIn ? first : null, status);
  if (!status) return null;
  const inside = status.checkedIn;
  return (
    <button
      type="button"
      disabled={check.isPending}
      onClick={() => check.mutate(inside ? 'check-out' : 'check-in')}
      title={inside ? `Checked in at ${timeOf(first)}` : 'Check in for today'}
      className={`inline-flex h-9 items-center gap-2 rounded-full px-3 text-[13px] font-semibold text-white shadow-card transition-[background-color,opacity] disabled:opacity-70 ${
        inside ? 'bg-rejected hover:opacity-90' : 'bg-approved hover:opacity-90'
      }`}
    >
      {inside ? <LogOut className="h-4 w-4" aria-hidden="true" /> : <LogIn className="h-4 w-4" aria-hidden="true" />}
      {inside ? (
        <>
          {!compact && <span>Check out</span>}
          <span className="font-mono tabular-nums">{stopwatch(seconds)}</span>
        </>
      ) : (
        <span>Check in</span>
      )}
    </button>
  );
}

// A request to put a day right: the check-in and check-out it should have,
// and why. Sent to whoever decides the person's leave.
export function RegularizeDialog({ day, left, limit, onClose }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [checkIn, setCheckIn] = useState(() => (day.firstIn ? timeOf24(day.firstIn) : '10:00'));
  const [checkOut, setCheckOut] = useState(() => (day.lastOut ? timeOf24(day.lastOut) : '18:00'));
  const [reason, setReason] = useState(day.missingCheckout ? 'Forgot to check out' : '');
  const [problem, setProblem] = useState('');
  const send = useMutation({
    mutationFn: () => api.post('/attendance/regularizations', { date: day.date, checkIn, checkOut, reason: reason.trim() }),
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
          <Button loading={send.isPending} onClick={submit} disabled={left <= 0}>
            Send request
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold">{dayLabel(day.date)}</p>
            <div className="mt-1">
              <AttendanceBadge day={day} />
            </div>
          </div>
          <p
            className={`rounded-lg px-2.5 py-1.5 text-center text-[12px] ${left > 0 ? 'bg-sunken text-muted' : 'bg-rejected-soft text-rejected'}`}
          >
            <strong className="block text-base tabular-nums text-ink">
              {left}/{limit}
            </strong>
            left this month
          </p>
        </div>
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
            data-autofocus
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={`${inputClass(false)} h-auto! py-2`}
            placeholder="Like: forgot to check out, was in the office till 6"
          />
        </div>
        <p className="text-[13px] text-muted">
          It goes to whoever approves your leave. Approved, this day takes these times. You can send {limit} a month.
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
  if (!status) return <div className="mx-auto mt-3 h-[76px] w-full animate-pulse rounded-xl bg-sunken" />;
  const inside = status.checkedIn;
  const shown = inside ? stopwatch(seconds) : `${hoursText(status.minutes)}:00`;
  return (
    <div className="mt-3 rounded-xl border border-line bg-bg/60 px-3 py-2.5">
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
        className={`mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-full text-[13px] font-semibold text-white shadow-card transition-opacity hover:opacity-90 disabled:opacity-70 ${
          inside ? 'bg-rejected' : 'bg-approved'
        }`}
      >
        {inside ? <LogOut className="h-4 w-4" aria-hidden="true" /> : <LogIn className="h-4 w-4" aria-hidden="true" />}
        {inside ? 'Check out' : sessions.length ? 'Check in again' : 'Check in'}
      </button>
    </div>
  );
}
