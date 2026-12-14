/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f0f4f9',
          100: '#d9e3f0',
          200: '#b3c7e1',
          300: '#85a6cf',
          400: '#5582ba',
          500: '#2f5f9c',
          600: '#1d4578',
          700: '#16355e',
          800: '#0f2744',
          900: '#09192e',
        },
        crimson: {
          50: '#fef2f2',
          100: '#fee2e2',
          200: '#fecaca',
          500: '#dc2626',
          600: '#c81e2b',
          700: '#a31621',
          800: '#88131d',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
