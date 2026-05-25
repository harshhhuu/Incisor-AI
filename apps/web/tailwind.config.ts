import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "../../packages/ui/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#05070d",
        panel: "rgba(15, 20, 32, 0.72)",
        border: "rgba(148, 163, 184, 0.16)",
        accent: "#5eead4",
        violet: "#8b5cf6",
        danger: "#fb7185"
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"]
      },
      boxShadow: {
        glow: "0 0 48px rgba(94,234,212,0.18)",
        panel: "0 24px 80px rgba(0,0,0,0.36)"
      }
    }
  },
  plugins: []
};

export default config;
