import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: "#0b6b57", dark: "#08503f", light: "#e6f2ef" },
        warn: { DEFAULT: "#f59e0b", light: "#fef3c7" },
        danger: { DEFAULT: "#dc2626", light: "#fee2e2" },
      },
      fontFamily: {
        sans: ['"Noto Sans Devanagari"', "Inter", "system-ui", "sans-serif"],
      },
      minHeight: { tap: "56px" },
      minWidth: { tap: "56px" },
    },
  },
  plugins: [],
};
export default config;
