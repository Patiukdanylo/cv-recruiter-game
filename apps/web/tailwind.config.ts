import type { Config } from 'tailwindcss';

// Mirrors src/styles/tokens.css (docs/02-design-system.md §2). Don't add values that aren't there.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        text: 'var(--text)',
        muted: 'var(--muted)',
        line: 'var(--line)',
        glass: 'var(--glass)',
        paper: 'var(--paper)',
        accent: 'var(--accent)',
        good: 'var(--good)',
        bad: 'var(--bad)',
        hl: 'var(--hl)',
        'good-tint': 'var(--good-tint)',
        'bad-tint': 'var(--bad-tint)',
      },
      fontFamily: { ui: ['Manrope', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'] },
      borderRadius: {
        panel: '28px',
        sheet: '26px',
        hero: '22px',
        doc: '18px',
        btn: '16px',
        row: '14px',
        key: '9px',
        hl: '6px',
      },
      boxShadow: {
        panel: 'var(--shadow-panel)',
        doc: 'var(--shadow-doc)',
        primary: 'var(--shadow-primary)',
      },
    },
  },
  plugins: [],
} satisfies Config;
