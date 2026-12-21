/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--c-bg) / <alpha-value>)',
        card: 'rgb(var(--c-card) / <alpha-value>)',
        rose: { DEFAULT: '#B66C78', soft: '#C98591', deep: '#9A5562' },
        peach: '#E8B6A9',
        cream: 'rgb(var(--c-fg) / <alpha-value>)',
        mint: '#A7D9B0',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        line: 'rgb(var(--c-line) / <alpha-value>)',
      },
      fontFamily: { sans: ['Heebo', 'Assistant', 'system-ui', 'sans-serif'] },
      borderRadius: { '4xl': '2rem' },
      boxShadow: {
        soft: '0 8px 30px -12px rgba(0,0,0,0.45)',
        glow: '0 10px 40px -10px rgba(182,108,120,0.55)',
      },
    },
  },
  plugins: [],
}
