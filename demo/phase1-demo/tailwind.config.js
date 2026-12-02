import { tokens } from './src/styles/tokens.js';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: tokens.bg,
        panel: tokens.panel,
        'panel-2': tokens['panel-2'],
        accent: tokens.accent,
        'accent-2': tokens['accent-2'],
        success: tokens.success,
        warn: tokens.warn,
        danger: tokens.danger,
        muted: tokens.muted,
      },
      fontFamily: {
        sans: ['Fira Sans', 'system-ui', 'sans-serif'],
        mono: ['Fira Code', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
