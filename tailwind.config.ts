import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#ecfdf4",
          100: "#d1fae1",
          500: "#1ec773",
          600: "#12a85d",
          700: "#0f8a4d"
        },
        ink: "#1f2937",
        muted: "#667085",
        line: "#e8edf2",
        page: "#f3f6fa"
      },
      boxShadow: {
        soft: "0 8px 26px rgba(31, 41, 55, 0.06)"
      }
    }
  },
  plugins: []
};

export default config;

