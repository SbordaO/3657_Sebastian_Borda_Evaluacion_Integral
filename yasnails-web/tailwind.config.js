// La consigna exige este archivo. Tailwind 4 lo carga mediante @config.
export default {
  theme: {
    extend: {
      colors: {
        background: '#FAF7F5', primary: '#C48B8B',
        'primary-hover': '#B07A7A', 'text-dark': '#2D2D2D',
        'text-light': '#66605E', 'card-bg': '#FFFFFF', accent: '#EBE3DF'
      },
      fontFamily: { sans: ['Arial', 'sans-serif'], serif: ['Georgia', 'serif'] }
    }
  }
};
