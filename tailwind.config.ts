import type { Config } from 'tailwindcss';
export default {
  content: ['./src/**/*.{ts,tsx}', './single/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        pit: { bg: '#F3F4F1', panel: '#FFFFFF', raised: '#F7F8F5', line: '#E4E6E0', mute: '#6B6F66', text: '#0A0A0A' },
        volt: { DEFAULT: '#95D600', ink: '#3F6600', soft: '#EEF8D6' },
        flag: { red: '#E5402A', amber: '#D98E00', green: '#5E9A00' },
      },
      fontFamily: { display: ['"Barlow Condensed"', 'sans-serif'], sans: ['Barlow', 'system-ui', 'sans-serif'] },
      boxShadow: { card: '0 1px 2px rgba(10,10,10,0.04), 0 1px 0 rgba(10,10,10,0.02)' },
    },
  },
  plugins: [],
} satisfies Config;
