// GL Solutions · Noche y Menta — preset para Tailwind CSS v3
// Uso en tailwind.config.js:  presets: [require('./design/tailwind.preset.js')]
module.exports = {
  theme: {
    extend: {
      colors: {
        gl: {
          bg: '#F3F5FA',
          surface: '#FFFFFF',
          brand: '#23235B',
          ink: '#14153A',
          ink2: '#43476B',
          muted: '#54587A',
          border: '#E1E4F0',
          divider: '#EAECF5',
          track: '#E4E7F2',
          tint: '#E8EAF8',
          'on-brand-muted': '#C9CCEB',
          accent: '#7FD8BE',
          info: '#4DA3FF',
          'alert-dot': '#E5484D',
        },
        'gl-success': { bg: '#E3F6EC', fg: '#17714A' },
        'gl-warning': { bg: '#FFF1E0', fg: '#8A4B00' },
        'gl-danger': { bg: '#FDE9E3', fg: '#9B2C1F' },
        'gl-brandsoft': { bg: '#E8EAF8', fg: '#23235B' },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'gl-page': ['32px', { lineHeight: '1.15', letterSpacing: '-0.03em', fontWeight: '800' }],
        'gl-section': ['20px', { lineHeight: '1.25', letterSpacing: '-0.02em', fontWeight: '800' }],
        'gl-kpi': ['32px', { lineHeight: '1.1', letterSpacing: '-0.03em', fontWeight: '800' }],
        'gl-hero': ['60px', { lineHeight: '1.05', letterSpacing: '-0.04em', fontWeight: '800' }],
      },
      borderRadius: {
        'gl-field': '16px',
        'gl-card': '28px',
        'gl-card-m': '20px',
        'gl-icon': '14px',
      },
      height: {
        'gl-field': '54px',
        'gl-primary': '56px',
        'gl-secondary': '48px',
        'gl-chip': '40px',
      },
      minHeight: { 'gl-touch': '44px' },
      minWidth: { 'gl-touch': '44px' },
      width: { 'gl-sidebar': '256px' },
      boxShadow: {
        'gl-float': '0 24px 50px rgba(0,0,0,.25)',
        'gl-fab': '0 10px 24px rgba(35,35,91,.28)',
      },
    },
  },
};
