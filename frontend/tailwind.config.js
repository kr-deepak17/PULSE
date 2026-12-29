/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        loom: {
          blurple: '#625DF5',
          'blurple-hover': '#514BE0',
          lavender: '#EFF0FF',
          'lavender-mid': '#D7D4FB',
          plum: '#2B1C50',
          'plum-deep': '#1F143B',
          'plum-night': '#150D29',
          ink: '#22163F',
          muted: '#5A5472',
          border: '#E4E1F4',
          blush: '#FBE8E4',
          mint: '#E6F4EC',
          sky: '#E5F1FD',
        },
        primary: {
          50: '#F5F4FF',
          100: '#EFF0FF',
          200: '#D7D4FB',
          300: '#B8B3F9',
          400: '#8F88F7',
          500: '#625DF5', // Loom signature Blurple
          600: '#514BE0',
          700: '#423CCB',
          800: '#332DA3',
          900: '#2B1C50',
        },
        dark: {
          50: '#F5F4FD',
          100: '#EFF0FF',
          800: '#2B1C50',
          900: '#1F143B',
          950: '#150D29',
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        'loom-cta': '0 0 0 4px rgba(98, 93, 245, 0.16), 0 8px 24px rgba(98, 93, 245, 0.28)',
        'loom-card': '0 24px 64px rgba(43, 28, 80, 0.10)',
        'loom-soft': '0 10px 30px rgba(43, 28, 80, 0.06)',
        'loom-dark': '0 28px 72px rgba(0, 0, 0, 0.55)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in': 'fadeIn 0.3s ease-out forwards',
        'bounce-slow': 'bounce 2s infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      }
    },
  },
  plugins: [],
}
