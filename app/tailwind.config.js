/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'media',
  theme: {
    extend: {
      // Short phones: things shrink so the main button stays in view.
      screens: { short: { raw: '(max-height: 680px)' } },
      fontFamily: {
        // Nunito has no Chinese, Tamil or Thai letters; those come from the phone.
        sans: ['"Nunito Variable"', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      // Light-mode values meet WCAG AA (4.5:1) as text on the page and card
      // backgrounds and under white text.
      colors: {
        go: { DEFAULT: '#177a45', dark: '#4cc983', tint: '#dff3e6', deep: '#143a29' },
        maybe: { DEFAULT: '#94600f', dark: '#eab04c', tint: '#fcefd6', deep: '#3d2c0d' },
        stop: { DEFAULT: '#c0392b', dark: '#f0786a', tint: '#fde6e2', deep: '#451d18' },
        // Greys with a touch of green, so they sit well beside the brand colour.
        stone: {
          50: '#f8faf7', 100: '#f1f5ef', 200: '#e1e8df', 300: '#c8d3c8', 400: '#8fa096', 500: '#5a6961',
          600: '#45534c', 700: '#33403a', 800: '#25322c', 900: '#19231e', 950: '#0e1512',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgb(20 58 41 / 0.05), 0 6px 20px -8px rgb(20 58 41 / 0.12)',
        float: '0 2px 6px rgb(20 58 41 / 0.12), 0 10px 28px -8px rgb(20 58 41 / 0.28)',
      },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(10px)' }, to: { opacity: '1', transform: 'none' } },
        pop: { '0%': { transform: 'scale(.6)' }, '65%': { transform: 'scale(1.08)' }, '100%': { transform: 'none' } },
        ripple: { from: { opacity: '.5', transform: 'scale(1)' }, to: { opacity: '0', transform: 'scale(1.45)' } },
      },
      animation: { rise: 'rise .3s ease-out both', pop: 'pop .35s ease-out both', ripple: 'ripple 2.6s ease-out infinite' },
    },
  },
  plugins: [],
}
