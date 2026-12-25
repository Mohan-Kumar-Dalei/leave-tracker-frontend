import { lazy, Suspense, useEffect, useState } from 'react';
import { CHRISTMAS_ENDS, isChristmas } from '../lib/christmas';

const ChristmasSky = lazy(() => import('./ChristmasSky'));

// Snow over the whole app until the end of the year. A page left open past
// midnight clears by itself, and later visits never download any of it.
export function Christmas() {
  const [on, setOn] = useState(isChristmas);

  useEffect(() => {
    if (!on) return undefined;
    // Checked every so often rather than with one long timer, which a
    // sleeping laptop would run late.
    const left = CHRISTMAS_ENDS - Date.now();
    const timer = left < 60_000 ? setTimeout(() => setOn(false), Math.max(left, 0)) : setInterval(() => setOn(isChristmas()), 30_000);
    return () => {
      clearTimeout(timer);
      clearInterval(timer);
    };
  }, [on]);

  if (!on) return null;
  return (
    <Suspense fallback={null}>
      <ChristmasSky />
    </Suspense>
  );
}
