/** @type {import('tailwindcss').Config} */
export default {
  presets: [require('./design/tailwind.preset.js')],
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}

