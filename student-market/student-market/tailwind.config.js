/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1B2A4A",        // donkere blauwe tekstkleur
        paper: "#F4F8FC",      // lichte achtergrond
        line: "#D5DFEA",       // dunne lijnen
        forest: "#274A8B",     // hoofdkleur (donkerblauw uit het logo)
        forestDark: "#1B3566",
        brass: "#F39530",      // accent (oranje uit het logo)
        brassLight: "#FCE3C6",
        danger: "#B3261E",
        magenta: "#C0306F",    // logo: roze
        leaf: "#8AB32E",       // logo: groen
        azure: "#0A9BDB",      // logo: lichtblauw
      },
      fontFamily: {
        display: ["'Montserrat'", "system-ui", "sans-serif"],
        body: ["'Inter'", "system-ui", "sans-serif"],
      },
      borderRadius: {
        sm: "6px",
        md: "12px",
      },
    },
  },
  plugins: [],
};
