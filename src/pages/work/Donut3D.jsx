import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { shade } from './Bars3D';

// A ring chart in 3D: a thick ring seen from above at a slant, each slice in
// its own colour with a lit top, a shaded outer wall at the front and the
// inside of the ring showing at the back. Pointing at a slice (or tabbing to
// it) lifts it out and draws a line from it to a label: the name, how much
// they did and their share.

const W = 420;
const H = 250;
const CX = W / 2;
const CY = 104;
const R = 118;
const K = 0.5; // how flat the ring looks: its height over its width
const INNER = 0.56;
const DEPTH = 24;
const LIFT = 9;
const START = -Math.PI / 2;
const STEP = Math.PI / 90;

const point = (r, a) => [CX + r * Math.cos(a), CY + r * K * Math.sin(a)];
// Points along the rim from a1 to a2, `down` lower.
function arc(r, a1, a2, down = 0) {
  const count = Math.max(2, Math.ceil(Math.abs(a2 - a1) / STEP));
  return Array.from({ length: count + 1 }, (_, i) => {
    const [x, y] = point(r, a1 + ((a2 - a1) * i) / count);
    return [x, y + down];
  });
}
const pts = (list) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const within = (a1, a2, [lo, hi]) => {
  const s = Math.max(a1, lo);
  const e = Math.min(a2, hi);
  return e > s ? [s, e] : null;
};
// The outside shows at the front of the ring, the inside at the back.
const FRONT = [[0, Math.PI]];
const BACK = [
  [-Math.PI, 0],
  [Math.PI, 2 * Math.PI],
];
const walls = (r, a1, a2, parts) =>
  parts
    .map((part) => within(a1, a2, part))
    .filter(Boolean)
    .map(([s, e]) => pts([...arc(r, s, e), ...arc(r, e, s, DEPTH)]));

// How wide the chart is on the page.
function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(([item]) => setWidth(Math.round(item.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

// The slices grow round from the top when the chart first shows.
function useGrow() {
  const [grown, setGrown] = useState(() => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 1 : 0));
  useEffect(() => {
    if (grown >= 1) return undefined;
    let frame = 0;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / 900);
      setGrown(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // Only once, when it first shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return grown;
}

export function Donut3D({ items, active = null, onActive, center, label }) {
  const id = useId().replace(/:/g, '');
  const [ref, width] = useWidth();
  const grown = useGrow();
  const note = useRef(null);
  const total = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);

  let turned = 0;
  const slices = items.map((item, index) => {
    const span = total ? (Math.max(0, item.value) / total) * 2 * Math.PI * grown : 0;
    const a1 = START + turned;
    turned += span;
    const a2 = a1 + span;
    const mid = (a1 + a2) / 2;
    const lifted = active === index;
    const shift = lifted ? [LIFT * Math.cos(mid), LIFT * K * Math.sin(mid)] : [0, 0];
    return { ...item, index, a1, a2, mid, span, shift, share: total ? Math.round((item.value / total) * 100) : 0 };
  });
  // The lifted slice is drawn last, over its neighbours.
  const order = slices.filter((slice) => slice.span > 0).sort((a, b) => (a.index === active) - (b.index === active));
  const chosen = active === null ? null : slices[active];
  const scale = width / W;

  // Where the line from the chosen slice ends, and which way its label goes.
  let leader = null;
  if (chosen && chosen.span > 0) {
    const [dx, dy] = chosen.shift;
    const front = Math.sin(chosen.mid) > 0;
    const [rx, ry] = point(R, chosen.mid);
    const from = [rx + dx, ry + dy + (front ? DEPTH / 2 : 0)];
    const [ex, ey] = point(R + 26, chosen.mid);
    const bend = [ex + dx, ey + dy + (front ? DEPTH / 2 : 0)];
    const right = Math.cos(chosen.mid) >= 0;
    const end = [bend[0] + (right ? 18 : -18), bend[1]];
    leader = { from, bend, end, right };
  }

  // Keeps the label inside the chart's box.
  useLayoutEffect(() => {
    const box = note.current;
    if (!box || !leader) return;
    const x = leader.end[0] * scale;
    const w = box.offsetWidth;
    const left = leader.right ? x + 6 : x - 6 - w;
    box.style.left = `${Math.max(0, Math.min(width - w, left))}px`;
  });

  const enter = (index) => () => onActive?.(index);
  return (
    <div ref={ref} className="relative mx-auto w-full max-w-[420px]">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={label}
        onPointerLeave={() => onActive?.(null)}
      >
        <defs>
          <linearGradient id={`${id}-wall`} gradientUnits="userSpaceOnUse" x1={CX - R} x2={CX + R} y1="0" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity="0.35" />
            <stop offset="0.45" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.4" />
          </linearGradient>
          <radialGradient id={`${id}-sheen`} gradientUnits="userSpaceOnUse" cx={CX - R * 0.35} cy={CY - R * K * 0.6} r={R * 1.3}>
            <stop offset="0" stopColor="#fff" stopOpacity="0.32" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* A soft shadow on the ground under the ring. */}
        <ellipse cx={CX} cy={CY + DEPTH + 6} rx={R * 1.02} ry={R * K * 1.02} fill="var(--color-ink)" opacity="0.08" />
        {/* The inside of the ring at the back, then the outside at the front, then the tops. */}
        {order.map((slice) => (
          <g
            key={`in${slice.index}`}
            style={{ transform: `translate(${slice.shift[0]}px, ${slice.shift[1]}px)`, transition: 'transform 200ms ease-out' }}
          >
            {walls(R * INNER, slice.a1, slice.a2, BACK).map((wall) => (
              <polygon key={wall} points={wall} fill={shade(slice.colour, -0.42)} />
            ))}
          </g>
        ))}
        {order.map((slice) => (
          <g
            key={`out${slice.index}`}
            onPointerEnter={enter(slice.index)}
            style={{ transform: `translate(${slice.shift[0]}px, ${slice.shift[1]}px)`, transition: 'transform 200ms ease-out' }}
          >
            {walls(R, slice.a1, slice.a2, FRONT).map((wall) => (
              <g key={wall}>
                <polygon points={wall} fill={shade(slice.colour, -0.22)} />
                <polygon points={wall} fill={`url(#${id}-wall)`} />
              </g>
            ))}
          </g>
        ))}
        {order.map((slice) => {
          const top = pts([...arc(R, slice.a1, slice.a2), ...arc(R * INNER, slice.a2, slice.a1)]);
          return (
            <g
              key={`top${slice.index}`}
              tabIndex={0}
              role="button"
              aria-label={`${slice.label}: ${slice.detail}`}
              onPointerEnter={enter(slice.index)}
              onFocus={enter(slice.index)}
              onBlur={() => onActive?.(null)}
              className="cursor-pointer outline-none"
              style={{
                transform: `translate(${slice.shift[0]}px, ${slice.shift[1]}px)`,
                transition: 'transform 200ms ease-out, opacity 200ms',
                opacity: active === null || active === slice.index ? 1 : 0.55,
              }}
            >
              <polygon points={top} fill={slice.colour} stroke={shade(slice.colour, 0.25)} strokeWidth="0.6" />
              <polygon points={top} fill={`url(#${id}-sheen)`} pointerEvents="none" />
            </g>
          );
        })}
        {center && (
          <g pointerEvents="none">
            <text x={CX} y={CY + 15} textAnchor="middle" fontSize="21" fontWeight="700" fill="var(--color-ink)">
              {center.value}
            </text>
            <text x={CX} y={CY + 28} textAnchor="middle" fontSize="10.5" fill="var(--color-muted)">
              {center.caption}
            </text>
          </g>
        )}
        {leader && (
          <g pointerEvents="none">
            <polyline points={pts([leader.from, leader.bend, leader.end])} fill="none" stroke="var(--color-ink)" strokeWidth="1.2" />
            <circle cx={leader.from[0]} cy={leader.from[1]} r="2.6" fill="var(--color-ink)" />
          </g>
        )}
      </svg>
      {leader && chosen && (
        <div
          ref={note}
          className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-card"
          style={{ top: leader.end[1] * scale, transform: 'translateY(-50%)' }}
        >
          <p className="flex items-center gap-1.5 font-semibold text-ink">
            <span className="h-2 w-2 rounded-sm" style={{ background: chosen.colour }} aria-hidden="true" />
            {chosen.label}
          </p>
          <p className="mt-0.5 tabular-nums text-muted">
            {chosen.detail} · {chosen.share}% of all
          </p>
        </div>
      )}
    </div>
  );
}
