import { reducedMotion } from './motion';

/** A short vibration on phones that support it (Android); silently nothing elsewhere. */
export function buzz(pattern: number | number[]) {
  if (reducedMotion()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not allowed before a user gesture: fine */
  }
}
