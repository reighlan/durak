/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        felt: {
          DEFAULT: '#1a472a',
          light: '#2d5a3e',
          dark: '#0f2d1a',
        },
        card: {
          white: '#f8f8f8',
          back: '#1e3a5f',
        },
      },
      animation: {
        'card-deal': 'deal 0.3s ease-out',
        'card-flip': 'flip 0.4s ease-in-out',
      },
      keyframes: {
        deal: {
          '0%': { transform: 'translateY(-100px) rotate(-5deg)', opacity: '0' },
          '100%': { transform: 'translateY(0) rotate(0)', opacity: '1' },
        },
        flip: {
          '0%': { transform: 'rotateY(0)' },
          '50%': { transform: 'rotateY(90deg)' },
          '100%': { transform: 'rotateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
