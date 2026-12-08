/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./public/**/*.html",
    "./public/assets/js/**/*.js"
  ],
  theme: {
    extend: {
      colors: {
        ivory: "#F5F0E8",
        sand: "#D8C7B1",
        taupe: "#9B8065",
        charcoal: "#29251F",
        leather: "#75523B",
        linen: "#FAF7F2",
        espresso: "#1D1A15",
        stone: {
          soft: "#EAE1D5",
          border: "#E2D7C8"
        }
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', '"Playfair Display"', 'Georgia', 'serif'],
        display: ['"Playfair Display"', '"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Manrope"', '"Inter"', 'system-ui', '-apple-system', 'sans-serif']
      },
      letterSpacing: {
        luxury: "0.22em",
        editorial: "0.14em",
        widebrand: "0.32em"
      },
      boxShadow: {
        editorial: "0 20px 60px -24px rgba(41, 37, 31, 0.14)",
        card: "0 12px 32px -18px rgba(41, 37, 31, 0.12)",
        soft: "0 4px 18px rgba(41, 37, 31, 0.06)"
      },
      transitionTimingFunction: {
        luxury: "cubic-bezier(0.22, 1, 0.36, 1)"
      }
    }
  },
  plugins: []
};
