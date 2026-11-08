import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: '#F6F0E4',
          deep: '#EFE5D3',
          light: '#FBF7EF'
        },
        ink: {
          DEFAULT: '#1D1812',
          soft: '#4C4338',
          faint: '#7A6E5F'
        },
        line: '#D9CCB8',
        vermilion: {
          DEFAULT: '#C7462D',
          dark: '#9E3320',
          light: '#E36A50'
        },
        marigold: {
          DEFAULT: '#E7A23A',
          light: '#F3C77A',
          dark: '#B8781F'
        },
        indigo: {
          DEFAULT: '#2A3550',
          light: '#435273'
        },
        sage: {
          DEFAULT: '#7B8468',
          light: '#A5AC93'
        },
        brass: '#A47C45'
      },
      fontFamily: {
        display: ['var(--font-fraunces)', 'Georgia', 'serif'],
        sans: ['var(--font-manrope)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
        devanagari: ['var(--font-devanagari)', 'serif']
      },
      fontSize: {
        'display-sm': ['clamp(2.6rem, 6vw, 4.8rem)', { lineHeight: '0.94', letterSpacing: '-0.035em' }],
        'display-md': ['clamp(3.4rem, 8vw, 7rem)', { lineHeight: '0.9', letterSpacing: '-0.045em' }],
        'display-lg': ['clamp(4rem, 12vw, 11rem)', { lineHeight: '0.82', letterSpacing: '-0.055em' }]
      },
      boxShadow: {
        paper: '0 1px 0 rgba(29,24,18,0.06), 0 18px 60px -32px rgba(29,24,18,0.35)',
        lift: '0 2px 0 rgba(29,24,18,0.08), 0 30px 80px -40px rgba(29,24,18,0.55)',
        stamp: '4px 4px 0 rgba(29,24,18,0.9)'
      },
      borderRadius: {
        xs: '2px',
        sm: '4px',
        md: '8px',
        lg: '14px',
        xl: '22px'
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' }
        },
        drift: {
          '0%, 100%': { transform: 'translate3d(0,0,0) rotate(0deg)' },
          '50%': { transform: 'translate3d(8px,-14px,0) rotate(4deg)' }
        },
        sway: {
          '0%, 100%': { transform: 'rotate(-2deg)' },
          '50%': { transform: 'rotate(2deg)' }
        },
        petal: {
          '0%': { transform: 'translate3d(0,-8vh,0) rotate(0deg)', opacity: '0' },
          '10%': { opacity: '0.9' },
          '100%': { transform: 'translate3d(40px,108vh,0) rotate(280deg)', opacity: '0' }
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' }
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' }
        }
      },
      animation: {
        marquee: 'marquee 32s linear infinite',
        drift: 'drift 9s ease-in-out infinite',
        sway: 'sway 7s ease-in-out infinite',
        petal: 'petal 14s linear infinite',
        shimmer: 'shimmer 3.5s linear infinite',
        pulseSoft: 'pulseSoft 2.4s ease-in-out infinite'
      },
      backgroundImage: {
        'paper-grain':
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.055'/%3E%3C/svg%3E\")"
      }
    }
  },
  plugins: []
};

export default config;
