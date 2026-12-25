import { useEffect, useRef, useState } from 'react';
import { rememberSanta, santaSeen } from '../lib/christmas';
import { Santa } from './Santa';

const STILL = '(prefers-reduced-motion: reduce)';
const FRAME = 1000 / 30;

// Blue-grey on the light theme, where white snow would not show; white on dark.
const COLOURS = { light: '#7f9fd6', dark: '#ffffff' };

// One six-armed flake, drawn once and then stamped, which is far cheaper than
// drawing its lines for every flake on every frame.
function stamp(colour) {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.translate(24, 24);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (let arm = 0; arm < 6; arm += 1) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -20);
    ctx.moveTo(-6, -17);
    ctx.lineTo(0, -11);
    ctx.lineTo(6, -17);
    ctx.stroke();
    ctx.rotate(Math.PI / 3);
  }
  return canvas;
}

function newFlake(width, height, anywhere) {
  // Near flakes are bigger, brighter and faster, so the snow has depth.
  const near = Math.random();
  return {
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : -16,
    size: 1.2 + near * 2.4,
    crystal: near > 0.72,
    speed: 18 + near * 38,
    sway: 6 + Math.random() * 16,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.3 + near * 0.4,
  };
}

// While Santa is here it is night: the snow turns white and thicker, and falls
// between the moon and the sleigh.
function Snow({ night }) {
  const ref = useRef(null);
  const dark = useRef(night);
  useEffect(() => {
    dark.current = night;
  }, [night]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const stamps = { light: stamp(COLOURS.light), dark: stamp(COLOURS.dark) };
    let width = 0;
    let height = 0;
    let flakes = [];
    let frame = 0;
    let last = 0;
    let thick = false;

    const size = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.round(Math.min(70, Math.max(24, (width * height) / 18000)));
      flakes = Array.from({ length: count }, (_, index) => flakes[index] ?? newFlake(width, height, true));
    };

    const draw = (now) => {
      frame = requestAnimationFrame(draw);
      if (now - last < FRAME - 2) return;
      // After a pause the snow carries on from where it was.
      const step = Math.min((now - last) / 1000, 0.1);
      last = now;
      const theme = document.documentElement.dataset.theme === 'dark' || dark.current ? 'dark' : 'light';
      if (dark.current && !thick) {
        thick = true;
        flakes.push(...Array.from({ length: Math.round(flakes.length * 1.6) }, () => newFlake(width, height, true)));
      }
      if (!dark.current && thick) {
        thick = false;
        size();
      }
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = COLOURS[theme];
      flakes.forEach((flake, index) => {
        flake.y += flake.speed * step;
        if (flake.y > height + 16) flakes[index] = newFlake(width, height, false);
        const turn = now / 1600 + flake.phase;
        const x = flake.x + Math.sin(turn) * flake.sway;
        ctx.globalAlpha = flake.alpha;
        if (flake.crystal) {
          const side = flake.size * 5;
          ctx.save();
          ctx.translate(x, flake.y);
          ctx.rotate(turn / 3);
          ctx.drawImage(stamps[theme], -side / 2, -side / 2, side, side);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(x, flake.y, flake.size, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    };

    // Nothing is drawn while the tab is in the background.
    const wake = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) frame = requestAnimationFrame(draw);
    };

    size();
    wake();
    window.addEventListener('resize', size);
    document.addEventListener('visibilitychange', wake);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', size);
      document.removeEventListener('visibilitychange', wake);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none fixed inset-0 h-full w-full ${night ? 'z-[51]' : 'z-40'}`} />;
}

export default function ChristmasSky() {
  const [still] = useState(() => window.matchMedia(STILL).matches);
  const [santa, setSanta] = useState(false);
  const [night, setNight] = useState(false);

  // Santa waits for the page to settle and for someone to be looking at it.
  useEffect(() => {
    if (santaSeen()) return undefined;
    let timer;
    const wait = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      timer = setTimeout(() => {
        document.removeEventListener('visibilitychange', wait);
        rememberSanta();
        setSanta(true);
      }, 1500);
    };
    wait();
    document.addEventListener('visibilitychange', wait);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wait);
    };
  }, []);

  return (
    <>
      {!still && <Snow night={night} />}
      {santa && (
        <Santa
          still={still}
          onCome={() => setNight(true)}
          onGone={() => {
            setSanta(false);
            setNight(false);
          }}
        />
      )}
    </>
  );
}
