/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef5ff',
          100: '#d9e8ff',
          200: '#bcd7ff',
          300: '#8ebdff',
          400: '#5997ff',
          500: '#3376f7',
          600: '#1b5ce8',
          700: '#1549c4',
          800: '#173f9e',
          900: '#18397d',
          950: '#11244d',
        },
        teal: {
          50: '#eafaf7',
          100: '#cdf3ed',
          200: '#9ee7de',
          300: '#66d4c9',
          400: '#33bbb2',
          500: '#169f99',
          600: '#0b807d',
          700: '#0c6665',
          800: '#0d5251',
          900: '#0d4444',
        },
        ink: {
          DEFAULT: '#0f1c2e',
          soft: '#34435a',
          mute: '#67788f',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'Noto Sans',
          'Noto Sans Kannada',
          'Noto Sans Devanagari',
          'Noto Sans Telugu',
          'Noto Sans Tamil',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 28, 46, 0.04), 0 8px 24px -12px rgba(15, 28, 46, 0.18)',
        lift: '0 12px 32px -16px rgba(15, 28, 46, 0.28)',
        focus: '0 0 0 4px rgba(51, 118, 247, 0.16)',
      },
      borderRadius: {
        xl2: '1rem',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.28s ease-out both',
        'pulse-soft': 'pulse-soft 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
