import { Heart } from 'lucide-react';

// The app's sign-off: a slogan, large and faint like a sign painted on a wall,
// and where the app comes from.
export function MadeIn({ className = '' }) {
  return (
    <div className={`font-slogan select-none ${className}`}>
      {/* The outline makes the letters heavier and rounder than the font goes. The
          margin puts the M, not the space before it, at the card's edge. */}
      <p className="-ml-[0.04em] text-[clamp(4rem,20vw,6rem)] leading-[0.92] font-extrabold tracking-[0.02em] text-ink opacity-15 [-webkit-text-stroke:0.045em_currentColor] [paint-order:stroke_fill] [stroke-linejoin:round] lg:text-[clamp(4rem,6.6vw,6.75rem)]">
        Make it
        <br />
        count!
      </p>
      <p className="mt-4 flex flex-wrap items-center gap-x-1.5 text-lg font-normal tracking-wide text-ink/40">
        Crafted with
        <Heart className="h-[1.15em] w-[1.15em] fill-current text-[#800020] dark:text-[#b23a55]" aria-label="love" />
        in Odisha, India
      </p>
    </div>
  );
}
