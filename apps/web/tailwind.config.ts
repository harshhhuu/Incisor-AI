import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "../../packages/ui/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#fcf9f2",
        panel: "rgba(255, 255, 255, 0.65)",
        border: "rgba(0, 0, 0, 0.08)",
        accent: "#a3d9a5",
        violet: "#d4bbee",
        danger: "#f8a9a9"
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"]
      },
      boxShadow: {
        glow: "0 0 48px rgba(163, 217, 165, 0.4)",
        panel: "0 12px 40px rgba(0,0,0,0.06)"
      }
    }
  },
  plugins: []
};

export default config;
