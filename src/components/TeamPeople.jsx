import { isManager, ManagerBadge } from './OrgTrees';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Building2, Mail, MapPin, Phone, Search, UserRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { slashDate } from '../lib/dates';
import { MandalaCorner } from './MandalaCorner';
import { Avatar, PhotoAvatar } from './ProfilePhoto';
import { Dialog } from './ui';
import { PresenceTag } from '../pages/attendance/attendanceShared';

// The team as people see it: photo, ID and name, how to reach them, and who
// is on leave today. Leave Without Pay shows in red with its dates; any other
// leave shows in yellow.

export const useTeam = () => useQuery({ queryKey: ['team'], queryFn: () => api.get('/team') });

const HALF = { first: 'first half', second: 'second half' };

// 12/11, without the year, to keep the tag short.
const dayMonth = (day) => slashDate(day).slice(0, 5);

// Today's half: a one-day leave's session, or today's half day in a longer one.
const halfToday = (leave) => HALF[leave.today] ?? (leave.from === leave.to ? HALF[leave.session] : undefined);

function leaveWhen(leave) {
  if (leave.from === leave.to) return HALF[leave.session] ? `today, ${HALF[leave.session]}` : 'today';
  if (HALF[leave.today]) return `${dayMonth(leave.from)} – ${dayMonth(leave.to)}, today ${HALF[leave.today]}`;
  return `${dayMonth(leave.from)} – ${dayMonth(leave.to)}`;
}

// A half day of leave is over at the end of its half, in office time: the
// first half (10 AM to 2 PM) at 2 PM, the second (2 PM to 6 PM) at 6 PM. Its
// tag goes then; a full day's stays.
const HALF_ENDS = { first: 14 * 60, second: 18 * 60 };
const OFFICE_CLOCK = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' });
const minutesNow = () => {
  const [hours, minutes] = OFFICE_CLOCK.format(new Date()).split(':').map(Number);
  return hours * 60 + minutes;
};
const halfOf = (leave) => leave?.today ?? (leave && leave.from === leave.to && leave.session !== 'full' ? leave.session : null);
const halfOver = (leave) => Boolean(HALF_ENDS[halfOf(leave)]) && minutesNow() >= HALF_ENDS[halfOf(leave)];

// Someone's leave as it stands now: none once their half day is over.
export const leaveNow = (leave) => (leave && !halfOver(leave) ? leave : null);

// Draws again when a half day shown here ends (once a minute while any is
// still running), so its tag and the counts go by themselves.
export function useHalfDayClock(leaves) {
  const [, setTick] = useState(0);
  const running = leaves.some((leave) => HALF_ENDS[halfOf(leave)] && !halfOver(leave));
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setTick((n) => n + 1), 60 * 1000);
    return () => clearInterval(timer);
  }, [running]);
}

// Short: "On leave today", "On leave today, first half", "Leave without pay".
// Full adds the dates, for the member list and the profile.
function shortLabel(leave) {
  const half = halfToday(leave) ? `, ${halfToday(leave)}` : '';
  return `${leave.unpaid ? 'Leave without pay' : 'On leave today'}${half}`;
}

export function LeaveTag({ leave: given, short = false, className = '' }) {
  useHalfDayClock(given ? [given] : []);
  const leave = leaveNow(given);
  if (!leave) return null;
  const tone = leave.unpaid ? 'bg-rejected-soft text-rejected' : 'bg-pending-soft text-pending';
  const text = short ? shortLabel(leave) : `${leave.unpaid ? 'Leave without pay' : 'On leave'} ${leaveWhen(leave)}`;
  return (
    <span title={leave.type} className={`inline-block rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums ${tone} ${className}`}>
      {text}
    </span>
  );
}

// The weekend: everyone is off, so everyone gets a green tag instead of leave.
export function WeekendTag({ className = '' }) {
  return <span className={`inline-block text-xs font-medium text-approved ${className}`}>Weekend</span>;
}

// An office holiday, by name, in orange with a light passing over the words.
export function HolidayTag({ name, className = '' }) {
  return <span className={`holiday-shimmer inline-block max-w-full truncate align-bottom text-xs font-semibold ${className}`}>Holiday · {name}</span>;
}

// Today's tag: the holiday or the weekend for everyone, else their leave.
export function DayTag({ leave, holiday = null, weekend = false, short = false, className = '' }) {
  if (holiday) return <HolidayTag name={holiday} className={className} />;
  return weekend ? <WeekendTag className={className} /> : <LeaveTag leave={leave} short={short} className={className} />;
}

// People on leave now come first, then everyone by name.
export const leaveFirst = (members) =>
  [...members].sort((a, b) => Number(Boolean(leaveNow(b.leave))) - Number(Boolean(leaveNow(a.leave))) || a.name.localeCompare(b.name));

// `presence` is today's In, Out or Yet to check in, when it is known.
export function MemberRow({ member, onOpen, detail = 'leave', shortTag = false, holiday = null, weekend = false, presence }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(member)}
      className="flex w-full min-w-0 items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-bg"
    >
      <Avatar user={member} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">
          <span className="text-muted">{member.employeeId} - </span>
          <span className="font-medium">{member.name}</span>
          {isManager(member) && (
            <>
              {' '}
              <ManagerBadge />
            </>
          )}
        </span>
        <span className="flex min-w-0 items-center gap-2">
          {detail === 'phone' ? (
            member.phone && <span className="min-w-0 flex-1 truncate text-[13px] tabular-nums text-muted">{member.phone}</span>
          ) : (
            <span className="min-w-0 flex-1 truncate text-[13px] text-muted">{member.designation}</span>
          )}
          {!weekend && !holiday && presence && presence !== 'leave' && <PresenceTag word={presence} className="shrink-0 text-[12px]" />}
        </span>
        <DayTag leave={member.leave} holiday={holiday} weekend={weekend} short={shortTag} className="mt-1" />
      </span>
    </button>
  );
}

// Someone's place, as badges: Manager, Assistant Manager, Team Lead, WFH.
function roleBadges(member, members) {
  const badges = [];
  if (isManager(member)) badges.push(['Manager', 'bg-[#f2a93b]/15 text-[#a8650b] dark:text-[#f5c26b]']);
  else if (member.role === 'admin' || /assistant\s*manager/i.test(member.designation ?? '')) {
    badges.push(['Assistant Manager', 'bg-accent-soft text-accent']);
  } else if (member.teamLead || members.some((other) => other.reportsTo === member.id)) {
    badges.push(['Team Lead', 'bg-approved-soft text-approved']);
  }
  if (member.workFromHome) badges.push(['WFH', 'bg-sunken text-ink']);
  return badges;
}

function Row({ icon: Icon, label, children }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
      <dt className="w-28 shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 truncate text-right text-sm font-medium">{children}</dd>
    </div>
  );
}

// A person's card, kept plain and solid (no gradients): a navy band with
// their photo, name, role badges and leave today; mail and call; then their
// details in one list, including who they report to.
export function MemberProfile({ member, onClose }) {
  const { data } = useTeam();
  const members = data?.members ?? [];
  const boss = members.find((other) => other.id === member.reportsTo);
  const badges = roleBadges(member, members);
  const phone = member.phone ? member.phone.replace(/\s+/g, '') : '';

  return (
    <Dialog open onClose={onClose} title="Profile" kind="modal">
      <div className="-mx-5 -mt-5">
        {/* The navy band with mandalas, solid, no gradient. */}
        <div className="relative h-20 overflow-hidden bg-[#16204a]" aria-hidden="true">
          <MandalaCorner className="absolute -right-10 -top-16 h-48 w-48 text-white opacity-[0.18]" />
          <MandalaCorner className="absolute left-[38%] -top-12 h-32 w-32 text-white opacity-[0.08]" />
          <MandalaCorner className="absolute -bottom-16 -left-10 h-36 w-36 text-[#f2a93b] opacity-[0.22]" />
        </div>
        <div className="px-5">
          <div className="-mt-10 flex items-end justify-between gap-3">
            <span className="rounded-full bg-surface p-1 shadow-card">
              <PhotoAvatar user={member} size={80} wave />
            </span>
            {badges.length > 0 && (
              <div className="mb-1 flex flex-wrap justify-end gap-1.5">
                {badges.map(([label, look]) => (
                  <span key={label} className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${look}`}>
                    {label}
                  </span>
                ))}
              </div>
            )}
          </div>
          <p className="mt-3 text-[22px] font-semibold leading-tight tracking-tight">{member.name}</p>
          <p className="mt-0.5 text-sm text-muted">
            {member.designation}
            <span className="mx-1.5 text-line">·</span>
            <span className="tabular-nums">{member.employeeId}</span>
          </p>
          <DayTag leave={member.leave} holiday={data?.holiday} weekend={Boolean(data?.weekend)} className="mt-2" />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <a
              href={`mailto:${member.email}`}
              className="flex h-10 items-center justify-center gap-2 rounded-lg bg-accent text-sm font-medium text-on-accent transition-colors hover:bg-accent-deep"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              Email
            </a>
            {phone ? (
              <a
                href={`tel:${phone}`}
                className="flex h-10 items-center justify-center gap-2 rounded-lg border border-line bg-surface text-sm font-medium transition-colors hover:bg-bg"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Call
              </a>
            ) : (
              <span className="flex h-10 items-center justify-center gap-2 rounded-lg border border-line text-sm text-muted">
                <Phone className="h-4 w-4" aria-hidden="true" />
                No phone
              </span>
            )}
          </div>
        </div>
      </div>
      <dl className="mt-5 divide-y divide-line rounded-xl border border-line">
        <Row icon={Mail} label="Email">
          {member.email}
        </Row>
        <Row icon={Phone} label="Phone">
          {member.phone || 'Not set'}
        </Row>
        <Row icon={Building2} label="Department">
          {member.department}
        </Row>
        <Row icon={UserRound} label="Reports to">
          {boss ? boss.name : 'Nobody above'}
        </Row>
        <Row icon={MapPin} label="Location">
          {member.location}
        </Row>
        <Row icon={BadgeCheck} label="Employee ID">
          {member.employeeId}
        </Row>
      </dl>
    </Dialog>
  );
}

export function AllMembers({ members, onOpen, onClose, holiday = null, weekend = false, presence = {} }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase();
    if (!words) return members;
    return members.filter((member) => `${member.name} ${member.employeeId} ${member.designation}`.toLowerCase().includes(words));
  }, [members, query]);

  return (
    <Dialog open onClose={onClose} title="Department members" kind="modal">
      <label className="relative block">
        <span className="sr-only">Search employee</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          data-autofocus
          type="search"
          value={query}
          placeholder="Search employee"
          onChange={(event) => setQuery(event.target.value)}
          className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-base focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15 sm:text-sm"
        />
      </label>
      <ul className="mt-3 h-[min(420px,50dvh)] divide-y divide-line overflow-y-auto overscroll-contain">
        {shown.map((member) => (
          <li key={member.id}>
            <MemberRow member={member} onOpen={onOpen} holiday={holiday} weekend={weekend} presence={presence[member.id]} />
          </li>
        ))}
        {shown.length === 0 && <li className="px-2 py-6 text-center text-sm text-muted">Nobody matches that search.</li>}
      </ul>
    </Dialog>
  );
}
