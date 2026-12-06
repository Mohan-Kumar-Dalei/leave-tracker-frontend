import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { WeekendCanvas } from './WeekendCanvas';

// The weekend picture on Home. It is drawn in WebGL (WeekendCanvas.jsx), so
// it looks like a real place. Without WebGL it falls back to the plain
// drawing below: one still SVG, painted once, with only the clouds, the birds
// and the leaves moving, each as a small layer moved with `transform` alone,
// still while off screen and with reduced motion. Those moves are in
// index.css (.scene-*).

// One coordinate box for every layer, so the layers line up at any width.
const BOX = '0 0 400 150';

function Still() {
  // Ids of its own, in case the picture shows twice on a page.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg viewBox={BOX} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fa6dc" />
          <stop offset="0.55" stopColor="#b9d6ee" />
          <stop offset="1" stopColor="#f1eadb" />
        </linearGradient>
        <radialGradient id={`${id}-sun`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff7dc" stopOpacity="0.95" />
          <stop offset="0.35" stopColor="#fff3cf" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff3cf" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-far`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9fb4cc" />
          <stop offset="1" stopColor="#c9d6e2" />
        </linearGradient>
        <linearGradient id={`${id}-near`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6f8ca8" />
          <stop offset="1" stopColor="#9db3c4" />
        </linearGradient>
        <linearGradient id={`${id}-haze`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4efe2" stopOpacity="0" />
          <stop offset="1" stopColor="#f4efe2" stopOpacity="0.75" />
        </linearGradient>
        <linearGradient id={`${id}-hill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#97c172" />
          <stop offset="1" stopColor="#6fa552" />
        </linearGradient>
        <linearGradient id={`${id}-meadow`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#77b155" />
          <stop offset="1" stopColor="#3f7d30" />
        </linearGradient>
        <linearGradient id={`${id}-bark`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4a3221" />
          <stop offset="0.6" stopColor="#6e4b30" />
          <stop offset="1" stopColor="#8a6340" />
        </linearGradient>
      </defs>

      {/* Sky and the sun's glow. */}
      <rect width="400" height="150" fill={`url(#${id}-sky)`} />
      <circle cx="318" cy="40" r="58" fill={`url(#${id}-sun)`} />
      <circle cx="318" cy="40" r="11" fill="#fffaf0" />

      {/* Mountains far off, pale with distance, with snow on the peaks. */}
      <path
        d="M0 100 L28 82 L52 88 L84 60 L104 72 L132 50 L158 70 L186 64 L214 80 L246 56 L270 66 L298 48 L326 70 L352 62 L380 76 L400 70 L400 112 L0 112 Z"
        fill={`url(#${id}-far)`}
      />
      <path
        d="M84 60 L92 66 L88 66 L84 63 L80 66 L78 64 Z M132 50 L141 58 L136 57 L132 60 L128 57 L124 58 Z M246 56 L253 62 L249 61 L246 64 L242 61 L239 62 Z M298 48 L307 56 L302 55 L298 58 L294 55 L290 56 Z"
        fill="#f4f7fb"
        opacity="0.9"
      />
      {/* Nearer ridges, darker. */}
      <path
        d="M0 108 L36 90 L64 98 L96 80 L124 94 L160 84 L196 98 L232 82 L262 96 L300 86 L336 98 L372 86 L400 94 L400 118 L0 118 Z"
        fill={`url(#${id}-near)`}
      />
      <rect y="84" width="400" height="34" fill={`url(#${id}-haze)`} />

      {/* Rolling hills, then the meadow. */}
      <path d="M0 116 C60 104 120 108 180 114 C240 120 300 104 400 110 L400 150 L0 150 Z" fill={`url(#${id}-hill)`} />
      <path d="M0 126 C80 118 150 122 220 126 C290 130 340 120 400 124 L400 150 L0 150 Z" fill={`url(#${id}-meadow)`} />

      {/* The tree's shadow on the grass, cast away from the sun. */}
      <ellipse cx="86" cy="131" rx="44" ry="4.5" fill="#24501c" opacity="0.35" />

      {/* Trunk and branches. */}
      <path
        d="M90 132 C92 120 93 104 92 90 C91 82 86 76 80 72 L83 70 C88 73 92 77 94 82 C95 76 98 70 104 66 L106 68 C101 73 98 80 98 90 C98 104 99 120 102 132 Z"
        fill={`url(#${id}-bark)`}
      />

      {/* Someone sitting with their back to the trunk, knees up, a book in hand. */}
      <g>
        {/* Legs. */}
        <path d="M104 129 L114 120 L120 129" fill="none" stroke="#33465f" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="121.5" cy="129.6" rx="2.4" ry="1.2" fill="#2a2a2a" />
        {/* Body, leaning back. */}
        <path d="M101 128 L103.5 114" stroke="#c4553b" strokeWidth="5.2" strokeLinecap="round" />
        {/* Arm to the book on the knees. */}
        <path d="M104 117 L111 120" stroke="#c4553b" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M110 117.5 L114.5 116 L115 120.5 L110.5 121.5 Z" fill="#f3efe4" stroke="#b9b2a2" strokeWidth="0.4" />
        {/* Head and hair. */}
        <circle cx="104.2" cy="109.6" r="3.6" fill="#d9a77c" />
        <path
          d="M100.6 109.4 C100.6 106 102.4 105 104.4 105 C106.6 105 108 106.4 107.8 108.4 C106.6 107.2 104 107 102.4 108.2 Z"
          fill="#2b1d14"
        />
      </g>

      {/* A few tufts and flowers up close. */}
      <g stroke="#356b28" strokeWidth="0.9" strokeLinecap="round">
        <path d="M24 146 l-2 -7 M26 146 l0 -8 M28 146 l2 -6" />
        <path d="M170 147 l-2 -6 M172 147 l1 -7 M174 147 l3 -5" />
        <path d="M262 146 l-1 -7 M264 146 l2 -6" />
        <path d="M352 147 l-2 -6 M354 147 l0 -7 M356 147 l2 -5" />
      </g>
      <g>
        <circle cx="150" cy="138" r="1.2" fill="#fff6c9" />
        <circle cx="156" cy="141" r="1" fill="#ffe27a" />
        <circle cx="214" cy="136" r="1.1" fill="#ffffff" />
        <circle cx="300" cy="140" r="1.2" fill="#ffe27a" />
        <circle cx="306" cy="137" r="1" fill="#fff6c9" />
        <circle cx="46" cy="140" r="1.1" fill="#ffffff" />
      </g>
    </svg>
  );
}

// The tree's leaves, on a layer of their own so they can sway a little
// without the rest being painted again.
function Leaves() {
  return (
    <svg viewBox={BOX} preserveAspectRatio="none" className="scene-leaves absolute inset-0 h-full w-full">
      {/* Shade underneath, then the mass of leaves, then the sunlit side. */}
      <g fill="#275d26">
        <circle cx="70" cy="72" r="14" />
        <circle cx="86" cy="78" r="13" />
        <circle cx="104" cy="77" r="14" />
        <circle cx="122" cy="70" r="12" />
      </g>
      <g fill="#33722f">
        <circle cx="66" cy="60" r="12" />
        <circle cx="78" cy="68" r="14" />
        <circle cx="96" cy="68" r="15" />
        <circle cx="114" cy="64" r="14" />
        <circle cx="128" cy="58" r="9" />
      </g>
      <g fill="#418a38">
        <circle cx="74" cy="50" r="12" />
        <circle cx="90" cy="44" r="14" />
        <circle cx="106" cy="40" r="14" />
        <circle cx="120" cy="50" r="11" />
        <circle cx="98" cy="58" r="13" />
        <circle cx="82" cy="58" r="10" />
      </g>
      <g fill="#58a044">
        <circle cx="110" cy="36" r="9" />
        <circle cx="122" cy="46" r="7.5" />
        <circle cx="96" cy="38" r="8" />
        <circle cx="116" cy="58" r="6" />
      </g>
      {/* Bits of light catching single leaves. */}
      <g fill="#8cc865" opacity="0.85">
        <circle cx="113" cy="32" r="3.2" />
        <circle cx="125" cy="43" r="2.6" />
        <circle cx="101" cy="34" r="2.4" />
        <circle cx="119" cy="55" r="2.2" />
        <circle cx="128" cy="54" r="1.8" />
      </g>
      {/* A few dark gaps between the leaves. */}
      <g fill="#1f4c1f" opacity="0.6">
        <circle cx="88" cy="60" r="2.2" />
        <circle cx="104" cy="54" r="1.8" />
        <circle cx="76" cy="64" r="1.6" />
      </g>
    </svg>
  );
}

function Cloud({ className }) {
  return (
    <svg viewBox="0 0 120 44" className={`scene-cloud absolute ${className}`}>
      {/* Grey-blue underside first, the white tops over it. */}
      <g fill="#d5e0ec">
        <ellipse cx="38" cy="32" rx="24" ry="9" />
        <ellipse cx="66" cy="33" rx="30" ry="9" />
        <ellipse cx="92" cy="32" rx="20" ry="8" />
      </g>
      <g fill="#ffffff">
        <ellipse cx="30" cy="28" rx="20" ry="10" />
        <ellipse cx="48" cy="21" rx="18" ry="14" />
        <ellipse cx="68" cy="16" rx="20" ry="15" />
        <ellipse cx="88" cy="24" rx="17" ry="11" />
        <ellipse cx="102" cy="29" rx="12" ry="7" />
      </g>
    </svg>
  );
}

// A small flock; the wings beat by squashing each bird's V up and down.
function Birds({ className, count = 2 }) {
  const spots = [
    [6, 8],
    [20, 3],
    [30, 12],
  ].slice(0, count);
  return (
    <div className={`scene-flight absolute ${className}`}>
      <svg viewBox="0 0 40 18" className="scene-wings h-full w-full">
        {spots.map(([x, y]) => (
          <path
            key={x}
            d={`M${x - 5} ${y} Q${x - 2.5} ${y - 3} ${x} ${y + 1} Q${x + 2.5} ${y - 3} ${x + 5} ${y}`}
            fill="none"
            stroke="#2c3440"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    </div>
  );
}

function PlainScene() {
  const box = useRef(null);
  // Stop every move while the picture is out of view.
  useEffect(() => {
    const node = box.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const watch = new IntersectionObserver(([entry]) => node.classList.toggle('scene-paused', !entry.isIntersecting));
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="absolute inset-0">
      <Still />
      <Cloud className="scene-cloud-slow left-0 top-[6%] w-[30%]" />
      <Cloud className="scene-cloud-fast left-0 top-[20%] w-[20%] opacity-90" />
      <Birds className="scene-flight-a left-0 top-[16%] w-[11%]" count={3} />
      <Birds className="scene-flight-b left-0 top-[30%] w-[8%]" count={2} />
      <Leaves />
    </div>
  );
}

// backdrop is what shows until the first frame is drawn (the canvas then
// fades in over it), so switching tabs never flashes another colour.
export function WeekendScene({ className = 'aspect-[8/3]', grove = 0, house = false, backdrop = 'bg-[#b9d6ee]' }) {
  const [plain, setPlain] = useState(false);
  const fail = useCallback(() => setPlain(true), []);
  return (
    <div aria-hidden="true" className={`relative isolate overflow-hidden [contain:paint] ${backdrop} ${className}`}>
      {plain ? <PlainScene /> : <WeekendCanvas onFail={fail} grove={grove} house={house} />}
      {/* Evening light in the dark theme, so the picture is not too bright. */}
      <div className="absolute inset-0 hidden bg-[#0b1220]/35 dark:block" />
    </div>
  );
}
