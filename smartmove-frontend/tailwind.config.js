/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        /* Navy - professional structure/navigation */
        primary: {
          50: '#f4f6f9',
          100: '#e8ecf2',
          200: '#cfd8e3',
          300: '#a7b7ca',
          400: '#6f87a3',
          500: '#4a5f7a',
          600: '#344861',
          700: '#26384d',
          800: '#1d2b3d',
          900: '#172337',
          950: '#0f1826',
        },
        /* Brand orange - primary actions/highlights (Alibaba-inspired) */
        secondary: {
          50: '#fff7f0',
          100: '#ffeddc',
          200: '#ffd6b8',
          300: '#ffb87a',
          400: '#ff8f3d',
          500: '#ff6a00',
          600: '#e85f00',
          700: '#c24a00',
          800: '#9a3b05',
          900: '#7c3209',
        },
        accent: {
          50: '#fff7f0',
          100: '#ffeddc',
          200: '#ffd6b8',
          300: '#ffb87a',
          400: '#ff8f3d',
          500: '#ff6a00',
          600: '#e85f00',
          700: '#c24a00',
          800: '#9a3b05',
          900: '#7c3209',
        },
        surface: {
          DEFAULT: '#ffffff',
          muted: '#f5f7fa',
          subtle: '#eef2f6',
        },
        ink: {
          DEFAULT: '#222222',
          muted: '#667085',
          border: '#e5e7eb',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 35, 55, 0.04), 0 10px 28px -12px rgba(23, 35, 55, 0.14)',
        lift: '0 18px 48px -20px rgba(23, 35, 55, 0.28)',
        focus: '0 0 0 4px rgba(255, 106, 0, 0.16)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.5s ease-out both',
        'fade-in': 'fade-in 0.4s ease-out both',
      },
    },
  },
  plugins: [],
};
