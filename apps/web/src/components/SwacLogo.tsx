import type { CSSProperties } from 'react';

/**
 * The SWAC logo: letters in the current text colour, the double tick (the W, "read") in `--logo-tick` (the sand accent
 * on the blue board; unset on light backgrounds so it follows the letters). Source: swac-brand/swac-logo.svg. Sized by
 * height; the width follows (931.2 : 178.94).
 */
const LETTERS =
  'M107.22 64.05C80.12 61.89 65.01 60.21 65.01 52.05C65.01 42.94 84.68 40.78 101.71 40.78C126.89 40.78 149.2 45.82 168.15 58.29L195.97 24.23C171.75 8.16 136.97 0 101.71 0C47.26 0 7.2 20.15 7.2 56.85C7.2 95.23 53.01 106.99 104.58 111.54C135.77 114.18 145.36 117.06 145.36 125.22C145.36 133.61 133.61 137.69 109.62 137.69C76.76 137.69 48.21 127.85 29.03 113.46L0 147.04C27.1 167.43 65.01 178.95 108.66 178.95C170.79 178.95 203.17 155.44 203.17 119.22C203.17 79.4 163.35 68.61 107.22 64.05ZM107.22 64.05 M665.19 173.43H726.83L641.68 5.52H578.11L492.96 173.43H553.89L567.56 144.4H651.51L665.19 173.43ZM585.31 106.51 609.54 54.7 633.76 106.51H585.31ZM585.31 106.51 M835.74 133.13C805.99 133.13 785.84 117.3 785.84 89.48C785.84 61.65 805.99 45.82 835.74 45.82C855.89 45.82 871.72 53.49 882.03 69.56L930.49 44.38C915.86 19.43 880.83 0 836.45 0C770.73 0 726.59 32.14 726.59 89.48C726.59 146.8 770.73 178.95 834.3 178.95C880.83 178.95 916.09 159.76 931.2 134.33L882.99 108.9C871.96 125.93 855.89 133.13 835.74 133.13ZM835.74 133.13';
const TICKS =
  'M260.53 173.43 231.7 94.27H284.83L308.89 173.43H260.53ZM260.53 173.43 M270.13 173.43 321.15 5.52H378.71L317.52 173.43H270.13ZM270.13 173.43 M386.7 173.43 357.87 94.27H411L435.06 173.43H386.7ZM386.7 173.43 M396.3 173.43 447.32 5.52H504.89L443.69 173.43H396.3ZM396.3 173.43';

export function SwacLogo({ height, className }: { height: number; className?: string }) {
  const style: CSSProperties = { height, width: 'auto', display: 'block' };
  return (
    <svg className={className} style={style} viewBox="0 0 931.2 178.94" role="img" aria-label="SWAC">
      <path fill="currentColor" d={LETTERS} />
      <path fill="var(--logo-tick, currentColor)" d={TICKS} />
    </svg>
  );
}
