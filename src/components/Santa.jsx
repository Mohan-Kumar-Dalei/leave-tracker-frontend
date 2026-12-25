import { useEffect, useRef, useState } from 'react';
import gifts from '../assets/christmas/gifts.webp';
import sleigh from '../assets/christmas/sleigh.webp';

// Santa's visit: the page dims to night, a moon rises, and the sleigh flies in
// from the left, stops to say Merry Christmas and drops a few presents, then
// goes up and away. Stardust follows it all the way. Clicks go through all of
// it, so it never blocks the page. The motion is in index.css.
//
// The sleigh and the presents are renders of models from WillowBoxArt's free
// Christmas Pack (https://willowboxart.itch.io), whose licence asks for the
// credit shown at the foot of the page while he is here.

// Places on the picture, as shares of its width and height.
const NOSES = [
  [0.819, 0.481],
  [0.964, 0.422],
];
const TAIL = [0.05, 0.74];
const HOOVES = [0.7, 0.9];
const SACK = [0.215, 0.12];

const GIFT_KINDS = 4;
const GIFT_TIMES = [3.2, 3.8, 4.4, 5, 5.6, 6.1];
const GOLD = '#ffd56b';
const DUST = [GOLD, GOLD, '#fff3c9', '#ffffff', '#a9d2ff'];
const MOST = 520;

// A soft glowing dot and a four-pointed star, drawn once in each colour.
function sprite(colour, star) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.16, colour);
  glow.addColorStop(1, `${colour}00`);
  ctx.globalAlpha = star ? 0.55 : 1;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  if (star) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(32, 2);
    ctx.quadraticCurveTo(33, 31, 62, 32);
    ctx.quadraticCurveTo(33, 33, 32, 62);
    ctx.quadraticCurveTo(31, 33, 2, 32);
    ctx.quadraticCurveTo(31, 31, 32, 2);
    ctx.fill();
  }
  return canvas;
}

const any = (from, to) => from + Math.random() * (to - from);

function startEffects(canvas, picture) {
  const ctx = canvas.getContext('2d');
  const looks = new Map([...new Set([...DUST, '#ff3b30'])].map((colour) => [colour, [sprite(colour, false), sprite(colour, true)]]));
  const boxes = new Image();
  boxes.src = gifts;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.scale(ratio, ratio);

  let bits = [];
  let presents = [];
  let frame = 0;
  let start = 0;
  let last = 0;
  let before = null;
  let dropped = 0;
  let greeted = false;

  const add = (x, y, speedX, speedY, size, life, fall = 40, colour = DUST[Math.floor(Math.random() * DUST.length)]) => {
    if (bits.length < MOST)
      bits.push({ x, y, speedX, speedY, size, life, age: 0, fall, colour, star: Math.random() < 0.4, beat: any(0, 6) });
  };
  const burst = (x, y, count, speed) => {
    for (let index = 0; index < count; index += 1) {
      const angle = any(0, Math.PI * 2);
      const push = speed * any(0.25, 1);
      add(x, y, Math.cos(angle) * push, Math.sin(angle) * push, any(5, 15), any(0.6, 1.5), 90);
    }
  };

  const draw = (now) => {
    frame = requestAnimationFrame(draw);
    if (!start) {
      start = now;
      last = now;
    }
    // Real time, so that on a slow computer things still fall at the right speed.
    const step = Math.min((now - last) / 1000, 0.3);
    const time = (now - start) / 1000;
    last = now;

    const box = picture.getBoundingClientRect();
    const at = ([x, y]) => [box.left + box.width * x, box.top + box.height * y];
    const scale = box.width / 620;
    const [tailX, tailY] = at(TAIL);
    const moved = before ? Math.hypot(tailX - before[0], tailY - before[1]) : 0;

    // The trail: the faster the sleigh, the more dust, laid along its path so
    // that it stays a ribbon and does not break into clumps.
    if (before && tailX > -40 && box.left < width + 40) {
      const count = Math.min(16, 1 + Math.round(moved / 3.2));
      for (let index = 0; index < count; index += 1) {
        const share = Math.random();
        const x = before[0] + (tailX - before[0]) * share + any(-8, 8) * scale;
        const y = before[1] + (tailY - before[1]) * share + any(-16, 16) * scale;
        add(x, y, any(-70, -12), any(-16, 26), any(5, 15) * Math.max(scale, 0.65), any(0.9, 2.3), 18);
      }
      const [hoofX, hoofY] = at(HOOVES);
      if (Math.random() < 0.6)
        add(hoofX + any(-90, 100) * scale, hoofY + any(-6, 12), any(-60, -10), any(6, 40), any(4, 10), any(0.5, 1.1));
    }
    before = [tailX, tailY];

    if (!greeted && time > 2.55) {
      greeted = true;
      burst(box.left + box.width * 0.42, box.top - 34 * scale, 80, 330 * Math.max(scale, 0.6));
    }
    while (dropped < GIFT_TIMES.length && time > GIFT_TIMES[dropped]) {
      const [x, y] = at(SACK);
      const across = (dropped / (GIFT_TIMES.length - 1) - 0.36) * Math.min(width * 0.5, 460);
      presents.push({ x, y, speedX: across, speedY: any(-330, -250), turn: any(-0.4, 0.4), spin: any(-3, 3), kind: dropped % GIFT_KINDS });
      burst(x, y, 12, 130);
      dropped += 1;
    }

    ctx.clearRect(0, 0, width, height);

    const side = 74 * Math.max(scale, 0.62);
    presents = presents.filter((present) => {
      present.speedY += 520 * step;
      present.x += present.speedX * step;
      present.y += present.speedY * step;
      present.turn += present.spin * step;
      if (present.y > height - side * 0.6) {
        burst(present.x, height - side * 0.5, 34, 300);
        return false;
      }
      if (Math.random() < 0.7) add(present.x + any(-14, 14), present.y, any(-14, 14), any(-20, 20), any(4, 9), any(0.4, 0.9), 10);
      if (boxes.complete && boxes.naturalWidth) {
        const cut = boxes.naturalHeight;
        ctx.save();
        ctx.translate(present.x, present.y);
        ctx.rotate(present.turn);
        ctx.drawImage(boxes, present.kind * cut, 0, cut, cut, -side / 2, -side / 2, side, side);
        ctx.restore();
      }
      return true;
    });

    // Light adds up, so where the dust is thick it glows.
    ctx.globalCompositeOperation = 'lighter';
    bits = bits.filter((bit) => {
      bit.age += step;
      if (bit.age >= bit.life) return false;
      bit.speedY += bit.fall * step;
      bit.speedX *= 1 - 0.9 * step;
      bit.x += bit.speedX * step;
      bit.y += bit.speedY * step;
      const left = 1 - bit.age / bit.life;
      const twinkle = 0.65 + 0.35 * Math.sin(bit.age * 14 + bit.beat);
      const size = bit.size * (0.4 + 0.6 * left) * (bit.star ? 1.7 : 1);
      ctx.globalAlpha = left * twinkle;
      ctx.drawImage(looks.get(bit.colour)[bit.star ? 1 : 0], bit.x - size / 2, bit.y - size / 2, size, size);
      return true;
    });
    // The noses light the way.
    NOSES.forEach((place, index) => {
      const [x, y] = at(place);
      const size = (86 + 22 * Math.sin(now / 170 + index * 2)) * scale;
      ctx.globalAlpha = 0.6;
      ctx.drawImage(looks.get('#ff3b30')[0], x - size / 2, y - size / 2, size, size);
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };

  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}

export function Santa({ still = false, onCome, onGone }) {
  const [ready, setReady] = useState(false);
  const canvas = useRef(null);
  const picture = useRef(null);
  const come = useRef(onCome);
  const gone = useRef(onGone);
  useEffect(() => {
    come.current = onCome;
    gone.current = onGone;
  });

  // Nothing starts until the picture is here, so he never flies in half drawn.
  useEffect(() => {
    let wanted = true;
    const image = new Image();
    image.src = sleigh;
    image.decode().then(
      () => {
        if (!wanted) return;
        setReady(true);
        come.current();
      },
      () => wanted && gone.current(),
    );
    return () => {
      wanted = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || still) return undefined;
    return startEffects(canvas.current, picture.current);
  }, [ready, still]);

  if (!ready) return null;
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
        <div className="santa-night absolute inset-0 bg-[#070d26]" />
        <div className="santa-moon absolute top-[calc(17vh+clamp(2.75rem,12vw,5rem))] left-1/2 aspect-square w-[min(74vw,430px)] rounded-full" />
      </div>
      {/* The snow falls between these two (z-51, ChristmasSky.jsx). */}
      <div className="pointer-events-none fixed inset-0 z-[52] overflow-hidden">
        {!still && <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" />}
        <div
          className="santa-flight absolute top-[17vh] left-0 w-[min(96vw,640px)]"
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) onGone();
          }}
        >
          <div className="santa-bob">
            <div className="santa-words relative z-10 mx-auto w-max text-center">
              <p
                role="status"
                className="santa-title font-slogan text-[clamp(2rem,9.5vw,3.75rem)] leading-none font-extrabold tracking-tight whitespace-nowrap"
              >
                Merry Christmas!
              </p>
            </div>
            <img ref={picture} src={sleigh} alt="" className="relative block w-full" />
          </div>
        </div>
        <p className="santa-credit absolute inset-x-0 bottom-3 text-center text-[11px] text-white/70">Christmas art by WillowBoxArt</p>
      </div>
    </>
  );
}
