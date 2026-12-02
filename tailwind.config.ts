import type { Config } from 'tailwindcss';
export default {
  content: ['./src/**/*.{ts,tsx}', './single/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        pit: { bg: '#000000', panel: '#121310', raised: '#1A1C17', line: '#2A2D25', mute: '#8A8D84', text: '#F2F3EE' },
        volt: { DEFAULT: '#95D600', dim: '#4E7000' },
        flag: { red: '#FF4D3D', amber: '#FFB547', green: '#95D600' },
      },
      fontFamily: { display: ['"Barlow Condensed"', 'sans-serif'], sans: ['Barlow', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
} satisfies Config;
