import { Heart } from 'lucide-react';

// The app's sign-off: a slogan, large and faint like a sign painted on a wall,
// and where the app comes from.
export function MadeIn({ className = '' }) {
  return (
    <div className={`font-slogan @container select-none ${className}`}>
      {/* Both sizes follow the card's width, so no line ever breaks or runs over.
          The outline makes the letters heavier and rounder than the font goes,
          and the margins put the letters, not the space around them, at the edge. */}
      <p className="-mb-[0.045em] text-[min(19.8cqw,5.5rem)] leading-[0.92] font-extrabold tracking-[0.02em] text-ink opacity-15 [-webkit-text-stroke:0.045em_currentColor] [paint-order:stroke_fill] [stroke-linejoin:round]">
        <span className="-ml-[0.04em] block">Better</span>
        <span className="ml-[0.02em] block">together!</span>
      </p>
      <p className="mt-8 flex items-center gap-x-[0.33em] text-[min(6.2cqw,1.125rem)] font-normal tracking-wide whitespace-nowrap text-ink/40">
        Crafted with
        <Heart className="h-[1.15em] w-[1.15em] fill-current text-[#800020] dark:text-[#b23a55]" aria-label="love" />
        in Odisha, India
      </p>
    </div>
  );
}
