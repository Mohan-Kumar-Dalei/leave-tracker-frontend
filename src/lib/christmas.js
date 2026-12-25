// The Christmas dressing (snow, and Santa once) shows until the end of
// 31 December 2026, office time. After that nothing of it is loaded or drawn.
export const CHRISTMAS_ENDS = Date.parse('2027-01-01T00:00:00+05:30');

export const isChristmas = (now = Date.now()) => now < CHRISTMAS_ENDS;

// Santa comes by once in each browser.
const SEEN = 'td-santa-2026';

export function santaSeen() {
  // On a developer's computer, opening any page with ?santa plays it again.
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('santa')) return false;
  try {
    return localStorage.getItem(SEEN) !== null;
  } catch {
    // Without storage he would come on every page load, so he stays away.
    return true;
  }
}

export function rememberSanta() {
  try {
    localStorage.setItem(SEEN, '1');
  } catch {
    // Nothing to remember it in.
  }
}
