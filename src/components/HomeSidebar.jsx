import { useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { positionOf } from '../lib/home';
import { ProfileCheckIn, usePresence } from '../pages/attendance/attendanceShared';
import { PhotoAvatar } from './ProfilePhoto';
import { WeekendScene } from './WeekendScene';
import { AllMembers, DayTag, MemberProfile, MemberRow, leaveFirst, leaveNow, useHalfDayClock, useTeam } from './TeamPeople';
import { SkyBanner } from './SkyBanner';
import { Panel } from './ui';

// The column at the side of the home page: who you are, who you report to,
// and the people in your department with who is on leave today.

// Waves hello the first time the card shows after signing in, not on every
// visit to the page. The mark is cleared on sign out (lib/auth.jsx). The
// short window keeps React's double render in development from losing it.
const firstSeen = new Map();

function firstLookThisSignIn(userId) {
  const key = `lt-hello-${userId}`;
  try {
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      firstSeen.set(userId, Date.now());
      return true;
    }
  } catch {
    // Without storage, skip the hello rather than wave on every visit.
    return false;
  }
  return Date.now() - (firstSeen.get(userId) ?? 0) < 1500;
}

// On the weekend, a note at the top of the department list: a quiet picture
// (mountains, a meadow, someone resting under a tree, clouds and birds going
// by) and the day off for everyone.
function WeekendNote({ today }) {
  const day = new Date(`${today}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
  return (
    <div className="mx-2 mb-1 overflow-hidden rounded-xl border border-line">
      <WeekendScene />
      <div className="px-3 py-2.5">
        <p className="text-sm font-semibold">Happy {day}!</p>
        <p className="mt-0.5 text-[13px] leading-snug text-pretty text-muted">Everyone is off today. Rest, recharge and enjoy the day.</p>
      </div>
    </div>
  );
}

function ProfileCard({ me, onOpen, weekend = false }) {
  const [wave] = useState(() => firstLookThisSignIn(me.id));
  return (
    <Panel className="overflow-hidden text-center">
      <SkyBanner className="h-20" />
      <div className="relative -mt-10 px-4 pb-4">
        <PhotoAvatar user={me} size={80} onClick={() => onOpen(me)} wave={wave} className="mx-auto block ring-4 ring-surface" />
        <p className="mt-3 text-sm">
          <span className="text-muted">{me.employeeId} - </span>
          <span className="font-semibold">{me.name}</span>
        </p>
        <p className="mt-0.5 text-[13px] text-muted">{me.designation}</p>
        {(weekend || me.leave) && (
          <div className="mt-2">
            <DayTag leave={me.leave} weekend={weekend} short />
          </div>
        )}
        <ProfileCheckIn />
      </div>
    </Panel>
  );
}

function ReportingTo({ manager, onOpen, weekend = false, presence }) {
  return (
    <Panel className="p-2">
      <p className="px-2 pt-1 text-xs font-medium uppercase tracking-wide text-muted">Reporting to</p>
      <MemberRow member={manager} onOpen={onOpen} shortTag weekend={weekend} presence={presence} />
    </Panel>
  );
}

export function HomeSidebar({ show = 3 }) {
  const { user } = useAuth();
  const { data } = useTeam();
  // Who has checked in, checked out or is yet to, today.
  const here = usePresence().data?.presence ?? {};
  const [open, setOpen] = useState(null);
  const [all, setAll] = useState(false);
  // The "on leave today" count and order change when a half day ends.
  useHalfDayClock((data?.members ?? []).map((member) => member.leave).filter(Boolean));
  // On a wide screen the department list fills the height the column has
  // (it is as tall as the page beside it), so it shows as many people as fit
  // there before "+N more", instead of three and an empty space below.
  const listBox = useRef(null);
  const [fit, setFit] = useState(show);
  useLayoutEffect(() => {
    const box = listBox.current;
    if (!box) return undefined;
    const wide = window.matchMedia('(min-width: 1024px)');
    const measure = () => {
      if (!wide.matches) return setFit(show);
      const rows = [...box.querySelectorAll(':scope > ul > li')];
      const room = box.clientHeight;
      const fits = rows.filter((row) => row.offsetTop + row.offsetHeight <= room).length;
      return setFit(Math.max(show, fits));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    wide.addEventListener('change', measure);
    return () => {
      watch.disconnect();
      wide.removeEventListener('change', measure);
    };
  }, [show, data]);

  // While it loads, blocks the size of the profile card, "Reporting to" and
  // the department list, in the same column, so nothing jumps when they come.
  if (!data) {
    const block = 'animate-pulse rounded-xl bg-sunken motion-reduce:animate-none';
    return (
      <div className="flex flex-col gap-4 lg:h-full" aria-busy="true">
        <div className={`h-[312px] ${block}`} />
        <div className={`h-[116px] ${block}`} />
        <div className={`h-72 lg:flex-1 ${block}`} />
      </div>
    );
  }

  const me = data.members.find((member) => member.id === user.id) ?? {
    ...user,
    designation: user.designation || (user.role === 'admin' ? 'Admin' : 'Analyst'),
    leave: null,
  };
  // On the dashboard, "Reporting to" is whoever decides your leave: the
  // department's assistant manager for an employee (not their team lead, who
  // shows in the Employee tree), and the manager for the assistant manager.
  const admins = data.members.filter((member) => member.role === 'admin' && member.id !== user.id && member.department === me.department);
  const isAssistant = (member) => /assistant\s*manager/i.test(member.designation ?? '');
  const position = positionOf(user);
  // The manager may have chosen another assistant manager for your leave.
  const chosen = me.leaveReportTo ? data.members.find((member) => member.id === me.leaveReportTo) : null;
  const departmentManager = data.members.find((member) => member.id !== user.id && (member.manages ?? []).includes(me.department));
  const manager =
    chosen ??
    (position === 'hr' || position === 'manager'
      ? null
      : position === 'assistantmanager'
        ? (departmentManager ?? admins.find((member) => !isAssistant(member)) ?? null)
        : (admins.find(isAssistant) ?? admins[0] ?? null));
  // Only the people in the same department, now that there are several.
  const others = leaveFirst(data.members.filter((member) => member.id !== user.id && member.department === me.department));
  // A half day of leave stops counting once its half is over.
  const away = others.filter((member) => leaveNow(member.leave)).length;
  const rest = others.length - fit;
  const weekend = Boolean(data.weekend);

  return (
    <div className="flex flex-col gap-4 lg:h-full">
      <ProfileCard me={me} onOpen={setOpen} weekend={weekend} />
      {manager && <ReportingTo manager={manager} onOpen={setOpen} weekend={weekend} presence={here[manager.id]} />}

      <Panel className="lg:flex lg:flex-1 lg:flex-col">
        <div className="px-4 pb-1 pt-3">
          <h2 className="text-sm font-semibold">Department members</h2>
          <p className="text-xs text-muted">
            {weekend ? 'Weekend, nobody is working today' : away > 0 ? `${away} on leave today` : 'Nobody on leave today'}
          </p>
        </div>
        {weekend && <WeekendNote today={data.today} />}
        {/* On a wide screen every row is laid out (taking no height of its
            own, so the list never makes the column taller) and the ones past
            the bottom are hidden; below that, the first few. */}
        <div ref={listBox} className="relative lg:min-h-[11rem] lg:flex-1 lg:overflow-hidden">
          <ul className="divide-y divide-line px-2 pb-1 lg:absolute lg:inset-x-0 lg:top-0">
            {others.map((member, index) => (
              <li key={member.id} aria-hidden={index >= fit || undefined} className={index >= fit ? 'max-lg:hidden lg:invisible' : ''}>
                <MemberRow member={member} onOpen={setOpen} shortTag weekend={weekend} presence={here[member.id]} />
              </li>
            ))}
          </ul>
        </div>
        {rest > 0 && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="w-full border-t border-line px-4 py-2.5 text-left text-sm font-medium text-accent hover:bg-bg"
          >
            +{rest} more
          </button>
        )}
      </Panel>

      {all && (
        <AllMembers
          members={others}
          weekend={weekend}
          presence={here}
          onClose={() => setAll(false)}
          onOpen={(member) => {
            setAll(false);
            setOpen(member);
          }}
        />
      )}
      {open && <MemberProfile member={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
