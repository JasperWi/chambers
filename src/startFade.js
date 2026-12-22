let started=0;
export const START_FADE_MS=1800;
export function beginStartFade() { started=performance.now(); }
export function startOpacity() {
  if (!started) return 1;
  const t=Math.max(0,Math.min(1,(performance.now()-started)/START_FADE_MS));
  return t*t*(3-2*t);
}
