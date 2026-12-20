/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        desk: {
          DEFAULT: 'var(--surface)',
          raised: 'var(--surface-raised)',
          sunken: 'var(--surface-sunken)',
          chrome: 'var(--surface-chrome)',
          header: 'var(--surface-header)',
        },
        ink: {
          DEFAULT: 'var(--text)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
          on: 'var(--text-on-accent)',
        },
        // Administrative scale (kept for existing class usage; mapped toward schema)
        admin: {
          50: 'var(--accent-soft)',
          100: 'var(--surface-chrome)',
          200: 'var(--control-fill-tertiary)',
          300: 'var(--border)',
          400: 'var(--text-muted)',
          500: 'var(--text-muted)',
          600: 'var(--text-secondary)',
          700: 'var(--text-secondary)',
          800: 'var(--text)',
          900: 'var(--text)',
          950: 'var(--accent-pressed)',
        },
        navy: {
          DEFAULT: 'var(--heading)',
          soft: 'var(--accent-hover)',
          deep: 'var(--accent-pressed)',
          softBg: 'var(--accent-soft)',
          mid: 'var(--accent-mid)',
        },
        charcoal: {
          DEFAULT: 'var(--text)',
          raised: 'var(--surface-raised)',
          muted: 'var(--text-muted)',
        },
        // Role indicators — muted institutional (not purple SaaS)
        role: {
          hr: {
            DEFAULT: 'var(--success)',
            soft: '#12b76a',
            muted: '#054f31',
          },
          accountant: {
            DEFAULT: '#0e7090',
            soft: '#088ab2',
            muted: '#0a4458',
          },
          admin: {
            DEFAULT: '#b54708',
            soft: '#dc6803',
            muted: '#7a2e0e',
          },
        },
        danger: {
          DEFAULT: 'var(--danger)',
          hover: 'var(--danger-hover)',
          soft: 'var(--danger-soft)',
        },
        success: {
          DEFAULT: 'var(--success)',
          soft: 'var(--success-soft)',
        },
      },
      borderColor: {
        desk: 'var(--border)',
        strong: 'var(--border-strong)',
        focus: 'var(--border-focus)',
      },
      backgroundColor: {
        control: 'var(--control-fill)',
        'control-secondary': 'var(--control-fill-secondary)',
        'control-hover': 'var(--control-hover)',
        'row-selected': 'var(--row-selected)',
        'row-hover': 'var(--row-hover)',
        'grid-header': 'var(--grid-header)',
        titlebar: 'var(--titlebar)',
        menubar: 'var(--menubar)',
        statusbar: 'var(--statusbar)',
      },
      textColor: {
        'grid-header': 'var(--grid-header-text)',
        titlebar: 'var(--titlebar-text)',
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
      },
      // App-wide readability: every step is the Tailwind default + 2px.
      fontSize: {
        xs: ['14px', '18px'],
        sm: ['16px', '22px'],
        base: ['18px', '26px'],
        lg: ['20px', '28px'],
        xl: ['22px', '30px'],
        '2xl': ['26px', '34px'],
        '3xl': ['32px', '38px'],
        '4xl': ['38px', '42px'],
      },
      fontFamily: {
        arabic: ['Tajawal', 'Cairo', 'Segoe UI', 'Tahoma', 'sans-serif'],
        latin: ['Segoe UI', 'system-ui', 'Tahoma', 'sans-serif'],
        sans: ['Segoe UI', 'Tajawal', 'system-ui', 'sans-serif'],
      },
      spacing: {
        'mm-1': '3.78px',
        'mm-2': '7.56px',
        'mm-5': '18.9px',
        'mm-10': '37.8px',
        row: 'var(--row-height)',
        nav: 'var(--nav-w)',
        status: 'var(--status-h)',
      },
      boxShadow: {
        menu: '0 4px 16px rgba(22, 58, 95, 0.18)',
        dialog: '0 8px 28px rgba(22, 58, 95, 0.22)',
      },
    },
  },
  plugins: [
    function rtlPeer({ addVariant }) {
      addVariant('rtl', '[dir="rtl"] &');
      addVariant('ltr', '[dir="ltr"] &');
    },
  ],
};
