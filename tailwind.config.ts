import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#16171A",
        graphite: "#2A2C30",
        slate2: "#55585E",
        stone: "#D9D0C1",
        sand: "#EDE6DA",
        paper: "#F8F5EF",
        ok: "#1F7A4D",
        okbg: "#E4F2EA",
        bad: "#B3261E",
        badbg: "#FBE9E7",
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
