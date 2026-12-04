import { ArrowRight, LogOut } from 'lucide-react';
import { Spinner } from './ui';

// The check-in button, as the Home profile card shows it: square, green to
// check in and red to check out, a light sweeping across on hover. The text
// comes first and the icon after it (an arrow in, the way out for out), no box;
// hover the arrow steps forward once. `layer` draws under
// the label (the landing page fills it while the button is held).
export function CheckButton({ inside = false, again = false, pending = false, layer = null, className = '', children, ...props }) {
  const colour = inside ? 'var(--color-rejected)' : 'var(--color-approved)';
  const Icon = inside ? LogOut : ArrowRight;
  return (
    <button
      type="button"
      {...props}
      className={`group relative inline-flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-md px-4 text-[14px] font-semibold text-white transition-[filter,transform] duration-200 hover:brightness-110 active:scale-[0.98] disabled:opacity-70 motion-reduce:transition-none ${className}`}
      style={{
        background: `linear-gradient(135deg, color-mix(in oklab, ${colour} 78%, white), ${colour} 55%, color-mix(in oklab, ${colour} 80%, black))`,
      }}
    >
      {layer}
      {/* A light that sweeps across on hover. */}
      <span
        className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent transition-transform duration-700 group-hover:translate-x-[300%] motion-reduce:hidden"
        aria-hidden="true"
      />
      <span className="relative">{children ?? (inside ? 'Check out' : again ? 'Check in again' : 'Check in')}</span>
      <span className="relative" aria-hidden="true">
        {pending ? (
          <Spinner />
        ) : (
          <Icon
            className="h-[18px] w-[18px] transition-transform duration-300 ease-out group-hover:translate-x-1 motion-reduce:transition-none"
            strokeWidth={2.2}
          />
        )}
      </span>
    </button>
  );
}
