import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./context/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-plus-jakarta-sans)", "system-ui", "sans-serif"],
      },
      colors: {
        diya: {
          ivory: "#FFFDF9",
          border: "#F3E8D2",
          gold: "#D97706",
          "gold-hover": "#B45309",
          "gold-soft": "#FEF3C7",
          charcoal: "#18181B",
        },
        platform: {
          blinkit: "#F8CB46",
          zepto: "#5B21B6",
          swiggy: "#FC8019",
          bigbasket: "#689F38",
          flipkart: "#2874F0",
        },
      },
    },
  },
  plugins: [],
};

export default config;
