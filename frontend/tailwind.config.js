/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        midnight: "#101014",
        surface: "#18181F",
        graphite: "#25252D",
        "lime-electric": "#C5FF4A",
        ultraviolet: "#9B7BFF",
        "coral-pop": "#FF6B75",
        cloud: "#F4F2ED",
      },
      fontFamily: {
        display: ['"Space Grotesk"', "sans-serif"],
        sans: ['"Inter"', "sans-serif"],
      },
    },
  },
  plugins: [],
};
