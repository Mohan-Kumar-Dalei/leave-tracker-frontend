import { motion, useInView, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { ArrowRight, Check, Lock, Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MandalaCorner } from '../components/MandalaCorner';
import { useAuth } from '../lib/auth';
import { APP_NAME } from '../lib/brand';
import { homeOf } from '../lib/home';
import { setTheme, useTheme } from '../lib/theme';

// The public page at the app's address. TeamDesk is no longer only leave: it
// keeps the whole workday, with leave, attendance, the work sheet and
// timesheets in one place.
//
// Design note. Brand world: the Contify office in Bhubaneswar and the app's
// own blue, with the Odisha mandala. Palette: the app's blue (#2f5bea, lighter
// in dark mode) as the one accent; the hero runs from black into deep blue in
// dark mode and from white into pale blue in light mode; the privacy band and
// the footer are black into blue in both. Light and dark follow the app's own
// switch. Type: Geist, tight and large. Motif: the product in the page, small
// real screens built in HTML. Signature moment: the four trackers stack up as
// you scroll. Nav: a floating pill with the light and dark switch.

const EASE = [0.16, 1, 0.3, 1];
// Black into blue, for the dark bands.
const DEEP = 'bg-[linear-gradient(150deg,#04060c_0%,#081130_50%,#14307f_100%)]';

const LINKS = [
  ['Trackers', 'trackers'],
  ['A day', 'day'],
  ['Roles', 'roles'],
  ['Privacy', 'privacy'],
];

// ----- Motion --------------------------------------------------------------

// Words rising out of a mask, once, as the heading comes into view.
function Lines({ text, accent = '', as: Tag = 'h2', className = '', delay = 0, onMount = false, id }) {
  const reduce = useReducedMotion();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -10% 0px' });
  const words = text.split(' ');
  const marked = accent ? accent.split(' ').length : 0;
  return (
    <Tag ref={ref} id={id} className={className} aria-label={text}>
      {words.map((word, index) => (
        <span key={`${word}-${index}`} aria-hidden="true" className="inline-block overflow-hidden pb-[0.1em] align-bottom">
          <motion.span
            className={`inline-block ${index >= words.length - marked ? 'text-accent dark:text-[#8aa4ff]' : ''}`}
            initial={reduce ? false : { y: '110%' }}
            animate={onMount || inView ? { y: '0%' } : undefined}
            transition={{ duration: 1, ease: EASE, delay: delay + index * 0.06 }}
          >
            {word}&nbsp;
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

// Fades and rises once, about a tenth into view.
function Rise({ delay = 0, y = 28, className = '', children, as = 'div' }) {
  const reduce = useReducedMotion();
  const Component = motion[as];
  return (
    <Component
      className={className}
      initial={reduce ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={{ duration: 0.9, ease: EASE, delay }}
    >
      {children}
    </Component>
  );
}

// ----- Pieces --------------------------------------------------------------

function Mark({ light = false }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid h-8 w-8 place-items-center rounded-md bg-accent text-white">
        <MandalaCorner className="h-6 w-6" />
      </span>
      <span className={`text-[18px] font-semibold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>{APP_NAME}</span>
    </span>
  );
}

// The main call to action: black into blue, a thin light edge, a shine that
// sweeps across on hover, and the arrow in its own round chip.
function Premium({ to, children, small = false, className = '' }) {
  return (
    <Link
      to={to}
      className={`group relative isolate inline-flex items-center justify-center overflow-hidden rounded-full bg-[linear-gradient(135deg,#050816_0%,#0f2470_55%,#2f5bea_100%)] font-semibold text-white shadow-[0_14px_34px_-12px_rgb(47_91_234/0.75),inset_0_1px_0_rgb(255_255_255/0.22)] ring-1 ring-white/10 transition-transform duration-300 hover:-translate-y-0.5 active:translate-y-0 ${
        small ? 'h-10 gap-2 pl-4 pr-1.5 text-sm' : 'h-12 gap-3 pl-6 pr-2 text-[15px]'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 -left-1/2 -z-10 w-1/3 -skew-x-12 bg-white/25 blur-md transition-transform duration-700 ease-out group-hover:translate-x-[420%]"
      />
      <span>{children}</span>
      <span
        aria-hidden="true"
        className={`grid place-items-center rounded-full bg-white text-[#0f2470] transition-transform duration-300 group-hover:translate-x-0.5 ${small ? 'h-7 w-7' : 'h-8 w-8'}`}
      >
        <ArrowRight className={small ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </span>
    </Link>
  );
}

function Button({ to, children, kind = 'blue', className = '' }) {
  const look = {
    blue: 'bg-accent text-white shadow-[0_10px_30px_-10px_var(--color-accent)] hover:bg-accent-deep dark:hover:bg-[#4a6dff]',
    line: 'border border-ink/15 bg-surface/60 text-ink backdrop-blur-sm hover:border-ink/40 dark:border-white/20 dark:bg-white/5 dark:text-white dark:hover:border-white/50',
    white: 'border border-white/20 bg-white/5 text-white backdrop-blur-sm hover:border-white/50 hover:bg-white/10',
  }[kind];
  return (
    <Link
      to={to}
      className={`inline-flex h-12 items-center justify-center gap-2 rounded-lg px-7 text-[15px] font-semibold transition-[background-color,border-color,transform] duration-300 hover:-translate-y-0.5 ${look} ${className}`}
    >
      {children}
    </Link>
  );
}

// A small blue diamond between facts.
const Diamond = () => <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rotate-45 bg-accent dark:bg-[#8aa4ff]" />;

// Light or dark, the same switch as in the app.
function ThemeSwitch({ className = '' }) {
  const dark = useTheme() === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`grid h-10 w-10 place-items-center rounded-full border border-ink/10 text-ink transition-colors hover:bg-ink/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10 ${className}`}
    >
      {dark ? <Sun className="h-[18px] w-[18px]" aria-hidden="true" /> : <Moon className="h-[18px] w-[18px]" aria-hidden="true" />}
    </button>
  );
}

// ----- Nav -----------------------------------------------------------------

function Nav({ home }) {
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [active, setActive] = useState('');
  const [open, setOpen] = useState(false);

  // Scrolling down tucks the bar away; any scroll up brings it back.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      if (Math.abs(y - last) > 6) {
        setHidden(y > last && y > 140);
        last = y;
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const watch = new IntersectionObserver((entries) => entries.forEach((entry) => entry.isIntersecting && setActive(entry.target.id)), {
      rootMargin: '-45% 0px -50% 0px',
    });
    LINKS.forEach(([, id]) => {
      const element = document.getElementById(id);
      if (element) watch.observe(element);
    });
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const account = home ? (
    <Premium to={home} small>
      My dashboard
    </Premium>
  ) : (
    <Premium to="/login" small>
      Sign in
    </Premium>
  );

  return (
    <>
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: hidden && !open ? '-200%' : 0 }}
        transition={{ duration: 0.5, ease: EASE }}
        className="fixed inset-x-0 top-3 z-50 px-3 sm:top-4"
      >
        <nav
          aria-label="Page"
          className={`mx-auto flex max-w-5xl items-center justify-between rounded-full border px-3 transition-[height,background-color,border-color,box-shadow] duration-500 sm:px-4 ${
            scrolled
              ? 'h-14 border-line bg-surface/80 shadow-[0_12px_40px_-20px_rgb(4_6_12/0.4)] backdrop-blur-md dark:border-white/10 dark:bg-[#070b18]/80'
              : 'h-16 border-transparent bg-transparent'
          }`}
        >
          <Link to="/" aria-label={`${APP_NAME} home`} className="pl-1">
            <Mark />
          </Link>
          <ul className="hidden items-center gap-1 md:flex">
            {LINKS.map(([label, id]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={active === id ? 'true' : undefined}
                  className={`relative rounded-full px-4 py-2 text-sm transition-colors ${
                    active === id ? 'bg-accent-soft text-accent dark:bg-white/10 dark:text-white' : 'text-muted hover:text-ink'
                  }`}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            {!home && (
              <Link to="/register" className="hidden px-3 text-sm font-medium text-muted hover:text-ink lg:inline">
                Register
              </Link>
            )}
            <ThemeSwitch />
            <span className="hidden sm:inline-flex">{account}</span>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-controls="landing-menu"
              className="grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-ink/5 md:hidden dark:hover:bg-white/10"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only">Open the menu</span>
            </button>
          </div>
        </nav>
      </motion.header>

      {open && (
        <div
          id="landing-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-[60] flex flex-col bg-bg text-ink"
        >
          <div className="flex items-center justify-between px-5 py-5">
            <Mark />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5"
              aria-label="Close the menu"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <ul className="mt-6 space-y-2 px-6">
            {LINKS.map(([label, id], index) => (
              <motion.li
                key={id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: EASE, delay: 0.05 * index }}
              >
                <a
                  href={`#${id}`}
                  onClick={() => setOpen(false)}
                  className="block py-2 text-[40px] font-semibold leading-tight tracking-tight"
                >
                  {label}
                </a>
              </motion.li>
            ))}
          </ul>
          <div className="mt-auto flex flex-col gap-3 px-6 pb-10">
            {account}
            {!home && (
              <Button to="/register" kind="line">
                Register as a manager
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// ----- Hero ------------------------------------------------------------------

// The proof in the hero: the app itself, in a window, tilted a little toward
// the reader, with two notes floating beside it.
function Showcase() {
  const reduce = useReducedMotion();
  const side = ['Home', 'Leave Tracker', 'Work Tracker', 'Attendance', 'Department'];
  const away = { 4: 'leave', 10: 'leave', 11: 'leave', 17: 'holiday', 20: 'today', 25: 'holiday' };
  const float = (delay) =>
    reduce ? {} : { animate: { y: [0, -10, 0] }, transition: { duration: 6, repeat: Infinity, ease: 'easeInOut', delay } };
  return (
    <div className="relative mx-auto w-full max-w-[620px] [perspective:1600px]">
      {/* The glow the window sits in. */}
      <div aria-hidden="true" className="absolute inset-x-8 top-10 -z-10 h-3/4 rounded-full bg-accent/30 blur-3xl dark:bg-accent/40" />
      <motion.div
        initial={reduce ? false : { rotateX: 14, rotateY: -12, y: 40, opacity: 0 }}
        animate={{ rotateX: 6, rotateY: -8, y: 0, opacity: 1 }}
        transition={{ duration: 1.4, ease: EASE, delay: 0.4 }}
        className="overflow-hidden rounded-xl border border-line bg-surface shadow-[0_40px_100px_-30px_rgb(4_6_12/0.55)] dark:border-white/10"
        aria-hidden="true"
      >
        {/* Window bar */}
        <div className="flex items-center gap-2 border-b border-line bg-bg px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          <span className="ml-3 truncate rounded-md bg-surface px-3 py-0.5 text-[11px] text-muted">teamdesk / home</span>
        </div>
        <div className="flex text-[12px]">
          {/* Sidebar, as the app draws it */}
          <div className="hidden w-36 shrink-0 bg-[linear-gradient(180deg,#0b1430,#14307f)] p-3 text-white/70 sm:block">
            <p className="mb-3 flex items-center gap-1.5 text-[12px] font-semibold text-white">
              <span className="grid h-5 w-5 place-items-center rounded bg-accent">
                <MandalaCorner className="h-4 w-4" />
              </span>
              {APP_NAME}
            </p>
            {side.map((item, index) => (
              <p key={item} className={`mb-1 truncate rounded-md px-2 py-1.5 ${index === 0 ? 'bg-white/15 text-white' : ''}`}>
                {item}
              </p>
            ))}
          </div>
          {/* The dashboard */}
          <div className="min-w-0 flex-1 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">Dashboard</p>
                <p className="text-[14px] font-semibold text-ink">Good morning, Asha</p>
              </div>
              <span className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-white">Apply Leave</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                ['Casual / Sick', 8, 12],
                ['Restricted', 2, 2],
                ['Comp off', 1, 2],
              ].map(([label, left, total]) => (
                <div key={label} className="rounded-lg border border-line bg-bg p-2">
                  <p className="truncate text-[10px] text-muted">{label}</p>
                  <p className="mt-0.5 text-[16px] font-semibold tabular-nums text-approved">
                    {left} <span className="text-[10px] font-normal text-muted">left</span>
                  </p>
                  <span className="mt-1 block h-1 overflow-hidden rounded-full bg-sunken">
                    <span className="block h-full rounded-full bg-approved" style={{ width: `${(left / total) * 100}%` }} />
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-[1.3fr_1fr]">
              <div className="rounded-lg border border-line p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate font-medium text-ink">Amit Rout, Casual Leave</p>
                  <span className="shrink-0 rounded bg-pending-soft px-1 text-[9px] font-semibold text-pending">Pending</span>
                </div>
                <p className="truncate text-[10px] text-muted">Fri 20 Nov, 1 day. To: Sita Das</p>
                <div className="mt-2 flex gap-1.5">
                  <span className="flex-1 rounded-md bg-accent py-1 text-center text-[10px] font-semibold text-white">Approve</span>
                  <span className="flex-1 rounded-md border border-line py-1 text-center text-[10px] text-ink">Reject</span>
                </div>
              </div>
              <div className="rounded-lg border border-line p-2.5">
                <p className="text-[10px] font-semibold text-muted">November 2026</p>
                <div className="mt-1.5 grid grid-cols-7 gap-0.5 text-center text-[8px] tabular-nums">
                  {Array.from({ length: 28 }, (_, index) => index + 1).map((date) => {
                    const kind = away[date];
                    const look =
                      kind === 'today'
                        ? 'bg-accent text-white'
                        : kind === 'leave'
                          ? 'bg-accent-soft text-accent'
                          : kind === 'holiday'
                            ? 'bg-rejected-soft text-rejected'
                            : 'text-muted';
                    return (
                      <span key={date} className={`rounded-sm py-px ${look}`}>
                        {date}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Approved, bottom left */}
      <motion.div
        {...float(0)}
        className="absolute -bottom-6 left-2 flex items-center gap-2.5 rounded-xl border border-line bg-surface/90 px-3.5 py-2.5 text-[13px] shadow-[0_24px_50px_-20px_rgb(4_6_12/0.5)] backdrop-blur-md sm:-left-6 dark:border-white/10"
        aria-hidden="true"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-approved-soft text-approved">
          <Check className="h-4 w-4" />
        </span>
        <span>
          <span className="block font-semibold text-ink">Leave approved</span>
          <span className="block text-[11px] text-muted">Reply sent from Gmail</span>
        </span>
      </motion.div>

      {/* Away today, top right */}
      <motion.div
        {...float(2.5)}
        className="absolute -right-3 -top-6 hidden items-center gap-3 rounded-xl border border-white/10 bg-[#0b1430]/90 px-3.5 py-2.5 text-white shadow-[0_24px_50px_-20px_rgb(4_6_12/0.6)] backdrop-blur-md sm:flex"
        aria-hidden="true"
      >
        <span className="flex -space-x-1.5">
          {['SD', 'MS', 'AR'].map((initials, index) => (
            <span
              key={initials}
              className={`grid h-7 w-7 place-items-center rounded-full text-[10px] font-semibold ring-2 ring-[#0b1430] ${
                ['bg-accent', 'bg-[#8aa4ff] text-[#0b1430]', 'bg-[#0e7f56]'][index]
              }`}
            >
              {initials}
            </span>
          ))}
        </span>
        <span className="text-[12px]">
          <span className="block font-semibold">3 away today</span>
          <span className="block text-white/55">Content Integration</span>
        </span>
      </motion.div>
    </div>
  );
}

function Hero({ home }) {
  const section = useRef(null);
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end start'] });
  const drift = useTransform(scrollYProgress, [0, 1], ['0%', '14%']);
  const reduce = useReducedMotion();
  return (
    <section
      ref={section}
      className="relative isolate overflow-hidden bg-[linear-gradient(160deg,#ffffff_0%,#eef3ff_45%,#cfdcff_100%)] text-ink dark:bg-[linear-gradient(160deg,#03050b_0%,#081130_45%,#16348a_100%)]"
    >
      <motion.div aria-hidden="true" style={reduce ? undefined : { y: drift }} className="absolute inset-0 -z-10">
        {/* A fine grid of dots, a soft blue light, and the mandala. */}
        <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(rgb(47_91_234/0.18)_1px,transparent_1.3px)] [background-size:24px_24px] dark:opacity-40 dark:[background-image:radial-gradient(rgb(255_255_255/0.12)_1px,transparent_1.3px)]" />
        <div className="absolute -right-40 top-1/4 h-[520px] w-[520px] rounded-full bg-accent/25 blur-[120px] dark:bg-accent/35" />
        <MandalaCorner className="absolute -right-48 -top-40 h-[720px] w-[720px] text-accent opacity-[0.08] dark:text-white dark:opacity-[0.06]" />
        <MandalaCorner className="absolute -bottom-64 -left-48 h-[560px] w-[560px] text-accent opacity-[0.1] dark:opacity-[0.14]" />
      </motion.div>

      <div className="mx-auto grid max-w-7xl items-center gap-16 px-5 pb-24 pt-36 sm:px-8 lg:grid-cols-12 lg:gap-10 lg:px-12 lg:pb-32 lg:pt-44">
        <div className="lg:col-span-6">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: EASE }}
            className="inline-flex items-center gap-2.5 rounded-full border border-accent/20 bg-surface/60 px-3.5 py-1.5 text-[13px] text-muted backdrop-blur-sm dark:border-white/15 dark:bg-white/5 dark:text-white/70"
          >
            <Diamond />
            For Contify teams in Bhubaneswar
          </motion.p>
          <Lines
            as="h1"
            onMount
            text="Your whole workday, in one calm place."
            accent="one calm place."
            className="mt-6 text-[44px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[64px] lg:text-[76px] dark:text-white"
          />
          <Rise delay={0.5} className="mt-7 max-w-xl">
            <p className="text-[18px] leading-relaxed text-muted dark:text-white/65">
              Leave, attendance, the work sheet and timesheets, in one app for your team. Apply, approve and see who is away, without a
              spreadsheet in sight.
            </p>
          </Rise>
          <Rise delay={0.65} className="mt-10 flex flex-wrap gap-3">
            {home ? (
              <Premium to={home}>Open my dashboard</Premium>
            ) : (
              <>
                <Premium to="/login">Sign in</Premium>
                <Button to="/register" kind="line">
                  Register as a manager
                </Button>
              </>
            )}
          </Rise>
          <Rise delay={0.8}>
            <dl className="mt-12 grid max-w-lg grid-cols-3 divide-x divide-ink/10 border-t border-ink/10 pt-6 dark:divide-white/10 dark:border-white/10">
              {[
                ['4', 'trackers'],
                ['1 click', 'to approve'],
                ['0', 'sheets to update'],
              ].map(([value, label], index) => (
                <div key={label} className={index ? 'pl-5' : ''}>
                  <dt className="sr-only">{label}</dt>
                  <dd className="text-[28px] font-semibold tabular-nums tracking-tight dark:text-white">{value}</dd>
                  <dd className="mt-0.5 text-[13px] text-muted dark:text-white/50">{label}</dd>
                </div>
              ))}
            </dl>
          </Rise>
        </div>
        <div className="lg:col-span-6">
          <Showcase />
        </div>
      </div>

      {/* The four trackers, and what else is in the box, passing by. */}
      <div className="border-t border-ink/10 py-5 dark:border-white/10">
        <div className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
          <div className="flex w-max animate-marquee items-center gap-10 motion-reduce:animate-none">
            {[0, 1].map((copy) =>
              [
                'Leave tracker',
                'Attendance',
                'Work tracker',
                'Time tracker',
                'Team calendar',
                'Regularizations',
                'Department trees',
                'Approvals by mail',
              ].map((item) => (
                <span
                  key={`${copy}-${item}`}
                  aria-hidden={copy === 1 || undefined}
                  className="flex shrink-0 items-center gap-10 text-[14px] font-medium uppercase tracking-[0.14em] text-muted dark:text-white/55"
                >
                  {item}
                  <Diamond />
                </span>
              )),
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// ----- The four trackers (the signature: they stack as you scroll) ----------

function LeaveScreen() {
  return (
    <div className="rounded-md border border-line bg-bg p-4 text-[13px]">
      <div className="flex items-center justify-between gap-3 rounded-md border border-line bg-surface p-3">
        <div className="min-w-0">
          <p className="truncate font-medium">Amit Rout, Casual Leave</p>
          <p className="truncate text-muted">Fri 20 Nov, 1 day. To: Sita Das</p>
        </div>
        <span className="shrink-0 rounded bg-pending-soft px-1.5 py-0.5 text-[11px] font-semibold text-pending">Pending</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <span className="rounded bg-ink py-2 text-center font-semibold text-surface">Approve</span>
        <span className="rounded border border-line bg-surface py-2 text-center font-medium">Reject</span>
      </div>
      <div className="mt-4 space-y-2.5">
        {[
          ['Casual / Sick', 8, 12],
          ['Earned', 4, 6],
          ['Restricted holidays', 1, 2],
        ].map(([label, left, total]) => (
          <div key={label}>
            <p className="flex justify-between">
              <span className="text-muted">{label}</span>
              <span className="font-semibold tabular-nums">
                {left} of {total}
              </span>
            </p>
            <span className="mt-1 block h-1 overflow-hidden rounded-full bg-sunken">
              <span className="block h-full bg-approved" style={{ width: `${(left / total) * 100}%` }} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AttendanceScreen() {
  const week = [
    ['Mon', 'Present', '08:04 Hrs', 'border-approved bg-approved-soft'],
    ['Tue', 'Present', '08:21 Hrs', 'border-approved bg-approved-soft'],
    ['Wed', 'Half day', '04:20 Hrs', 'border-pending bg-pending-soft'],
    ['Thu', 'Casual Leave', '', 'border-accent bg-accent-soft'],
    ['Fri', 'Checked in', 'since 10:02 AM', 'border-approved bg-approved-soft'],
  ];
  return (
    <div className="rounded-md border border-line bg-bg p-4 text-[13px]">
      <div className="grid grid-cols-5 gap-1.5">
        {week.map(([day, title, note, tone], index) => (
          <div key={day} className="min-w-0 rounded border border-line bg-surface p-1.5">
            <p
              className={`mb-1.5 inline-grid h-5 min-w-5 place-items-center rounded px-1 text-[11px] tabular-nums ${index === 4 ? 'bg-accent text-on-accent' : 'text-muted'}`}
            >
              {day}
            </p>
            <p className={`truncate rounded-sm border-l-[3px] px-1.5 py-1 text-[11px] font-medium ${tone}`} title={`${title} ${note}`}>
              {title}
              {note && <span className="block truncate text-[10px] font-normal text-muted">{note}</span>}
            </p>
          </div>
        ))}
      </div>
      <ul className="mt-4 divide-y divide-line rounded-md border border-line bg-surface">
        {[
          ['Sita Das', 'In', 'text-approved'],
          ['Ravi Kumar', 'Out', 'text-rejected'],
          ['Pooja Sahoo', 'Yet to check in', 'text-muted'],
        ].map(([name, word, ink]) => (
          <li key={name} className="flex items-center justify-between px-3 py-2">
            <span className="font-medium">{name}</span>
            <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${ink}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
              {word}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function WorkScreen() {
  const rows = [
    ['Sita Das', 50, 54],
    ['Ravi Kumar', 50, 46],
    ['Pooja Sahoo', 40, 40],
  ];
  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface text-[13px]">
      <div className="grid grid-cols-[1.4fr_repeat(3,1fr)] border-b border-line bg-bg px-3 py-2 text-[12px] text-muted">
        <span>Sourcing, 4 Dec</span>
        <span className="text-right">Target</span>
        <span className="text-right">Done</span>
        <span className="text-right">+/-</span>
      </div>
      {rows.map(([name, target, done]) => {
        const diff = done - target;
        return (
          <div key={name} className="grid grid-cols-[1.4fr_repeat(3,1fr)] border-b border-line px-3 py-2.5 tabular-nums last:border-b-0">
            <span className="truncate font-medium">{name}</span>
            <span className="text-right">{target}</span>
            <span className="text-right">{done}</span>
            <span className={`text-right font-semibold ${diff > 0 ? 'text-approved' : diff < 0 ? 'text-rejected' : 'text-muted'}`}>
              {diff > 0 ? `+${diff}` : diff || '0'}
            </span>
          </div>
        );
      })}
      <div className="flex items-center gap-2 border-t border-line bg-bg px-3 py-2.5 text-[12px]">
        <Lock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
        <span className="text-muted">Private: only Content Integration sees this sheet</span>
      </div>
    </div>
  );
}

function TimeScreen() {
  const logs = [
    ['Feeds clean-up', 'Billable', '2:30'],
    ['RSS fixes', 'Billable', '3:15'],
    ['Team meeting', 'Non-billable', '0:45'],
  ];
  return (
    <div className="rounded-md border border-line bg-bg p-4 text-[13px]">
      <div className="flex items-baseline justify-between">
        <p className="text-muted">This week</p>
        <p className="text-[22px] font-semibold tabular-nums">
          31:40 <span className="text-[12px] font-normal text-muted">hrs logged</span>
        </p>
      </div>
      <ul className="mt-3 divide-y divide-line rounded-md border border-line bg-surface">
        {logs.map(([job, kind, hours]) => (
          <li key={job} className="flex items-center justify-between gap-3 px-3 py-2.5">
            <span className="min-w-0">
              <span className="block truncate font-medium">{job}</span>
              <span className="block text-[12px] text-muted">{kind}</span>
            </span>
            <span className="font-semibold tabular-nums">{hours}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 inline-flex items-center gap-1.5 text-[12px] text-approved">
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
        Timesheet sent for approval
      </p>
    </div>
  );
}

const TRACKERS = [
  {
    number: '01',
    name: 'Leave tracker',
    title: 'Apply in a minute. Approve in one click.',
    body: 'Working days are counted for you, holidays skipped, and the mail goes out in your usual Leave Application format.',
    points: [
      'Casual, sick, earned, comp off and restricted holidays',
      'Approve from the app or straight from Gmail',
      'A team calendar of who is away',
    ],
    Screen: LeaveScreen,
  },
  {
    number: '02',
    name: 'Attendance',
    title: 'Check in at ten. Out at six.',
    body: 'Eight hours make Present. Leave early and it is a half day. Forgot to check out? Regularize the day and your approver puts it right.',
    points: ['A month calendar, the way Zoho People draws it', 'Who is In, Out or yet to check in', 'Three regularizations a month'],
    Screen: AttendanceScreen,
  },
  {
    number: '03',
    name: 'Work tracker',
    title: 'The team sheet, without the sheet.',
    body: 'Team leads set daily targets, everyone fills in what they did, and plus or minus shows at a glance. It exports cell for cell.',
    points: [
      'Targets by work type, per person, per day',
      'Comments and what came of the work',
      'Private to the department unless its AM opens it',
    ],
    Screen: WorkScreen,
  },
  {
    number: '04',
    name: 'Time tracker',
    title: 'Every hour has a home.',
    body: 'Log time against projects and jobs, mark it billable or not, and send the week for approval. Reports group it any way you need.',
    points: ['Projects, jobs and estimates', 'Weekly timesheets with approval', 'Reports by project, job, person or date'],
    Screen: TimeScreen,
  },
];

// True on wide screens, where the trackers stack.
function useWide() {
  const query = '(min-width: 1024px)';
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setWide(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return wide;
}

// One card of the stack. As the cards after it slide over, it sinks back a
// little: smaller and dimmer, so the stack reads as depth.
function StackCard({ tracker, index, count, progress, stacked }) {
  const { number, name, title, body, points, Screen } = tracker;
  const start = index / count;
  const scale = useTransform(progress, [start, 1], [1, 1 - (count - index - 1) * 0.04]);
  const shade = useTransform(progress, [start, 1], [0, (count - index - 1) * 0.12]);
  return (
    <div className="mb-6 lg:sticky lg:mb-0 lg:pb-10" style={{ top: `${96 + index * 26}px` }}>
      <motion.article
        style={stacked ? { scale } : undefined}
        className="relative grid origin-top gap-8 overflow-hidden rounded-2xl border border-line bg-surface p-6 shadow-[0_30px_80px_-40px_rgb(4_6_12/0.45)] sm:p-10 lg:min-h-[60svh] lg:grid-cols-12 lg:items-center lg:gap-12 lg:p-12 dark:border-white/10"
      >
        {/* Dims the card as the next one covers it; the card itself stays solid. */}
        {stacked && (
          <motion.span aria-hidden="true" style={{ opacity: shade }} className="pointer-events-none absolute inset-0 z-10 bg-[#04060c]" />
        )}
        {/* A thin blue light along the top edge. */}
        <span
          aria-hidden="true"
          className="absolute inset-x-10 top-0 h-px bg-[linear-gradient(90deg,transparent,var(--color-accent),transparent)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-6 top-4 text-[96px] font-semibold leading-none tracking-tight text-line sm:text-[160px] dark:text-white/[0.05]"
        >
          {number}
        </span>
        <div className="relative lg:col-span-6">
          <p className="inline-flex items-center gap-2.5 rounded-full bg-accent-soft px-3 py-1 text-[13px] font-semibold text-accent">
            <Diamond />
            {name}
          </p>
          <h3 className="mt-5 text-[28px] font-semibold leading-[1.1] tracking-[-0.025em] sm:text-[40px]">{title}</h3>
          <p className="mt-4 max-w-lg text-[17px] leading-relaxed text-muted">{body}</p>
          <ul className="mt-6 space-y-2.5 text-[15px]">
            {points.map((point) => (
              <li key={point} className="flex gap-3">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-approved" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative lg:col-span-6" aria-hidden="true">
          <Screen />
        </div>
      </motion.article>
    </div>
  );
}

function Trackers() {
  const stack = useRef(null);
  const wide = useWide();
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: stack, offset: ['start start', 'end end'] });
  return (
    <section id="trackers" aria-labelledby="trackers-title" className="scroll-mt-24 bg-bg py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="grid gap-6 border-b border-line pb-12 lg:grid-cols-12">
          <p className="text-[14px] text-muted lg:col-span-3">
            <span className="tabular-nums text-ink">01</span> The trackers
          </p>
          <div className="lg:col-span-9">
            <Lines
              text="Four trackers, one sign-in."
              accent="one sign-in."
              className="text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[56px]"
              id="trackers-title"
            />
            <Rise delay={0.15} className="mt-5 max-w-2xl">
              <p className="text-[18px] leading-relaxed text-muted">
                It started as leave. Now the whole day runs here, and every page shows only what your place lets you see.
              </p>
            </Rise>
          </div>
        </div>

        <div ref={stack} className="mt-12">
          {TRACKERS.map((tracker, index) => (
            <StackCard
              key={tracker.number}
              tracker={tracker}
              index={index}
              count={TRACKERS.length}
              progress={scrollYProgress}
              stacked={wide && !reduce}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

// ----- A day, hour by hour ---------------------------------------------------

const DAY = [
  ['10:02', 'Check in from Home', 'The clock starts. Your team sees you are In.', 'Attendance'],
  ['10:20', 'See today’s target', '50 pieces of Sourcing, set by your team lead last night.', 'Work tracker'],
  ['12:45', 'Ask for Friday off', 'One day of casual leave. Sita gets the mail and approves it.', 'Leave tracker'],
  ['15:10', 'Log two hours', 'Feeds clean-up, billable, against this month’s project.', 'Time tracker'],
  ['17:40', 'Fill in what you did', '46 done, 4 to go, with a note on what came of it.', 'Work tracker'],
  ['18:04', 'Check out', '8 hours and 2 minutes. A full day, Present.', 'Attendance'],
];

function Day() {
  return (
    <section id="day" aria-labelledby="day-title" className="scroll-mt-24 border-t border-line bg-surface py-24 md:py-32">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:px-12">
        <div className="lg:col-span-4">
          <p className="text-[14px] text-muted">
            <span className="tabular-nums text-ink">02</span> A day
          </p>
          <Lines
            id="day-title"
            text="From ten to six."
            accent="to six."
            className="mt-6 text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[56px]"
          />
          <Rise delay={0.15}>
            <p className="mt-5 max-w-sm text-[18px] leading-relaxed text-muted">One Friday in Content Integration, as TeamDesk keeps it.</p>
          </Rise>
        </div>
        <ol className="relative lg:col-span-8">
          {/* The thread of the day. */}
          <span
            aria-hidden="true"
            className="absolute bottom-6 left-[7px] top-6 w-px bg-[linear-gradient(180deg,var(--color-accent),transparent)] sm:left-[103px]"
          />
          {DAY.map(([time, title, body, module], index) => (
            <Rise
              as="li"
              key={time}
              delay={0.06 * index}
              y={20}
              className="relative grid grid-cols-[1fr] gap-1 py-5 pl-8 sm:grid-cols-[96px_1fr_auto] sm:gap-8 sm:pl-0"
            >
              <span className="font-mono text-[15px] tabular-nums text-muted sm:pt-1">{time}</span>
              <span
                aria-hidden="true"
                className="absolute left-[3px] top-[26px] h-[9px] w-[9px] rotate-45 bg-accent ring-4 ring-surface sm:left-[99px] sm:top-[30px]"
              />
              <div className="sm:pl-6">
                <p className="text-[22px] font-semibold tracking-[-0.01em]">{title}</p>
                <p className="mt-1 text-[16px] text-muted">{body}</p>
                <p className="mt-2 text-[13px] font-medium text-accent sm:hidden">{module}</p>
              </div>
              <span className="hidden self-start rounded-full bg-accent-soft px-3 py-1 text-[12px] font-semibold text-accent sm:mt-1 sm:block">
                {module}
              </span>
            </Rise>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ----- Roles ---------------------------------------------------------------

const ROLES = [
  {
    title: 'Employee',
    opens: 'Opens on your day',
    points: ['Check in and out, regularize a day', 'Apply for leave and see what is left', 'Your targets, your hours, your team'],
  },
  {
    title: 'Assistant manager',
    opens: 'Opens on your department',
    points: [
      'Approve leave, regularizations and timesheets',
      'Run the work sheet and set targets',
      'Make the department’s work public or private',
    ],
  },
  {
    title: 'Manager',
    opens: 'Opens on every department',
    points: ['Add departments and their assistant managers', 'Approve the assistant managers', 'See work a department chose to share'],
  },
];

function Roles() {
  return (
    <section id="roles" aria-labelledby="roles-title" className="scroll-mt-24 bg-bg py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <div className="grid gap-6 lg:grid-cols-12">
          <p className="text-[14px] text-muted lg:col-span-3">
            <span className="tabular-nums text-ink">03</span> Roles
          </p>
          <Lines
            id="roles-title"
            text="Each place sees its own view."
            accent="own view."
            className="text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[56px] lg:col-span-9"
          />
        </div>
        <div className="mt-14 grid gap-4 md:grid-cols-3">
          {ROLES.map((role, index) => (
            <Rise
              key={role.title}
              delay={0.08 * index}
              className={`group relative overflow-hidden rounded-2xl border p-8 transition-transform duration-500 hover:-translate-y-1 ${
                index === 1 ? `border-transparent text-white ${DEEP}` : 'border-line bg-surface dark:border-white/10'
              }`}
            >
              {index === 1 && (
                <MandalaCorner className="absolute -bottom-20 -right-20 h-56 w-56 text-white opacity-[0.08]" aria-hidden="true" />
              )}
              <p className={`text-[14px] ${index === 1 ? 'text-white/60' : 'text-muted'}`}>{role.opens}</p>
              <h3 className="mt-2 text-[28px] font-semibold tracking-[-0.02em]">{role.title}</h3>
              <ul className="mt-6 space-y-3 text-[16px]">
                {role.points.map((point) => (
                  <li key={point} className="flex items-baseline gap-3">
                    <span
                      aria-hidden="true"
                      className={`inline-block h-1.5 w-1.5 shrink-0 -translate-y-0.5 rotate-45 ${index === 1 ? 'bg-[#8aa4ff]' : 'bg-accent'}`}
                    />
                    <span className={index === 1 ? 'text-white/85' : ''}>{point}</span>
                  </li>
                ))}
              </ul>
            </Rise>
          ))}
        </div>
      </div>
    </section>
  );
}

// ----- Privacy (black into blue, in both modes) ------------------------------

function Privacy() {
  return (
    <section
      id="privacy"
      aria-labelledby="privacy-title"
      className={`relative isolate scroll-mt-24 overflow-hidden py-24 text-white md:py-32 ${DEEP}`}
    >
      <div className="absolute inset-0 -z-10 opacity-40 [background-image:radial-gradient(rgb(255_255_255/0.1)_1px,transparent_1.3px)] [background-size:24px_24px]" />
      <MandalaCorner className="absolute -right-40 -top-40 -z-10 h-[520px] w-[520px] text-white opacity-[0.06]" />
      <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:px-12">
        <div className="lg:col-span-5">
          <p className="text-[14px] text-white/55">
            <span className="tabular-nums text-white">04</span> Privacy
          </p>
          <Lines
            id="privacy-title"
            text="Your work stays in your department."
            accent="your department."
            className="mt-6 text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[56px] [&_.text-accent]:text-[#8aa4ff]"
          />
          <Rise delay={0.15}>
            <p className="mt-5 max-w-md text-[18px] leading-relaxed text-white/65">
              Nobody in another department opens your sheet. Managers and HR see it only when your assistant manager makes it public.
            </p>
          </Rise>
        </div>
        <div className="lg:col-span-6 lg:col-start-7">
          <ul className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-sm">
            {[
              'Passwords are hashed, never kept as typed',
              'Nobody approves their own leave or their own day',
              'Nobody joins a department without approval',
              'Only someone above you can change your details',
            ].map((point, index) => (
              <Rise
                as="li"
                key={point}
                delay={0.05 * index}
                y={16}
                className="flex items-center gap-4 border-b border-white/10 px-5 py-5 text-[16px] text-white/85 last:border-b-0"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10">
                  <Lock className="h-4 w-4 text-[#8aa4ff]" aria-hidden="true" />
                </span>
                {point}
              </Rise>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

// ----- Closing and footer ----------------------------------------------------

function Closing({ home }) {
  return (
    <section className="bg-bg py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        <Rise y={40} className={`relative isolate overflow-hidden rounded-3xl px-6 py-16 text-white sm:px-12 md:py-20 lg:px-16 ${DEEP}`}>
          <div aria-hidden="true" className="absolute -right-24 -top-24 -z-10 h-80 w-80 rounded-full bg-accent/50 blur-[100px]" />
          <MandalaCorner className="absolute -bottom-32 -right-24 -z-10 h-[420px] w-[420px] text-white opacity-[0.07]" aria-hidden="true" />
          <div className="grid items-end gap-10 lg:grid-cols-12">
            <Lines
              text="See you at ten tomorrow."
              accent="ten tomorrow."
              className="text-[40px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[64px] lg:col-span-8 [&_.text-accent]:text-[#8aa4ff]"
            />
            <div className="lg:col-span-4">
              <p className="text-[17px] leading-relaxed text-white/70">
                Sign in with your work email. Running a department? Register as its manager and invite your team.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Premium to={home ?? '/login'} className="ring-white/25">
                  {home ? 'Open my dashboard' : 'Sign in'}
                </Premium>
                {!home && (
                  <Button to="/register" kind="white">
                    Register
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Rise>
      </div>
    </section>
  );
}

function Footer({ home }) {
  const year = new Date().getFullYear();
  return (
    <footer className="relative isolate overflow-hidden bg-[linear-gradient(180deg,#04060c_0%,#081130_70%,#0f2470_100%)] text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 pt-16 sm:px-8 md:grid-cols-12 lg:px-12">
        <div className="md:col-span-5">
          <Mark light />
          <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-white/55">
            Leave, attendance, work and time for Contify. Made in Bhubaneswar, Odisha.
          </p>
        </div>
        <nav aria-label="Footer" className="text-[15px] md:col-span-3 md:col-start-7">
          <p className="text-[13px] text-white/40">On this page</p>
          <ul className="mt-3 space-y-2 text-white/75">
            {LINKS.map(([label, id]) => (
              <li key={id}>
                <a href={`#${id}`} className="hover:text-white">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="text-[15px] md:col-span-3">
          <p className="text-[13px] text-white/40">Account</p>
          <ul className="mt-3 space-y-2 text-white/75">
            <li>
              <Link to={home ?? '/login'} className="hover:text-white">
                {home ? 'My dashboard' : 'Sign in'}
              </Link>
            </li>
            {!home && (
              <li>
                <Link to="/register" className="hover:text-white">
                  Register as a manager
                </Link>
              </li>
            )}
            <li>
              <Link to="/forgot-password" className="hover:text-white">
                Forgot password
              </Link>
            </li>
          </ul>
        </div>
      </div>
      {/* The name, large, as the page signs off. */}
      <div className="mx-auto max-w-7xl overflow-hidden px-5 sm:px-8 lg:px-12">
        <Rise y={60} className="pt-12">
          <p
            aria-hidden="true"
            className="select-none bg-[linear-gradient(180deg,rgb(255_255_255/0.14),rgb(255_255_255/0.02))] bg-clip-text text-[22vw] font-semibold leading-[0.8] tracking-[-0.06em] text-transparent lg:text-[240px]"
          >
            {APP_NAME}
          </p>
        </Rise>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-7xl px-5 py-5 text-[13px] text-white/40 sm:px-8 lg:px-12">
          {APP_NAME} for Contify, Bhubaneswar. {year}.
        </p>
      </div>
    </footer>
  );
}

// Smooth scrolling for this page only (Lenis), off for reduced motion. The
// app's own pages keep the browser's scroll.
function useSmoothScroll() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const lenis = new Lenis({ duration: 1.15, smoothWheel: true, anchors: { offset: -24 } });
    let frame = requestAnimationFrame(function step(time) {
      lenis.raf(time);
      frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
    };
  }, []);
}

export default function Landing() {
  const { user } = useAuth();
  const home = user ? homeOf(user) : null;
  useSmoothScroll();
  return (
    <div className="min-h-dvh overflow-x-clip bg-bg text-ink">
      <Nav home={home} />
      <Hero home={home} />
      <main>
        <Trackers />
        <Day />
        <Roles />
        <Privacy />
        <Closing home={home} />
      </main>
      <Footer home={home} />
    </div>
  );
}
