/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#090B10',
          900: '#0F131C',
          850: '#141925',
          800: '#1A2130',
        },
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(99,102,241,0.28), 0 10px 30px -10px rgba(79,70,229,0.45)',
      },
    },
  },
  plugins: [],
};
