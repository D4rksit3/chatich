/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#e8eaf6',
          100: '#c5cae9',
          200: '#9fa8da',
          300: '#7986cb',
          400: '#5c6bc0',
          500: '#3f51b5',
          600: '#3949ab',
          700: '#303f9f',
          800: '#283593',
          900: '#1a237e',
        },
        gold: {
          400: '#ffd54f',
          500: '#ffc107',
          600: '#ffb300',
        },
        sent: '#dcf8c6',
        'sent-dark': '#056162',
        chat: {
          bg: '#efeae2',
          'bg-dark': '#0d1117',
          sidebar: '#ffffff',
          'sidebar-dark': '#1f2937',
        },
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'Roboto', 'Arial', 'sans-serif'],
      },
      // Altura que excluye la barra del navegador en móviles
      height: {
        'screen-safe': ['100vh', '100dvh'],
      },
      minHeight: {
        'screen-safe': ['100vh', '100dvh'],
      },
    },
  },
  plugins: [],
};
