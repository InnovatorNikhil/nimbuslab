import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
    './src/app/**/*.{ts,tsx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1440px',
      },
    },
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        nimbus: {
          bg: '#F5F5F2',
          surface: '#FFFFFF',
          slate: '#6D828B',
          'slate-soft': '#EEF2F3',
          terracotta: '#AE5641',
          'terracotta-soft': '#F8ECE8',
          mustard: '#CD9E53',
          'mustard-soft': '#FBF3E4',
          beige: '#CFB398',
          'beige-soft': '#F7F1EB',
          olive: '#342E1E',
          'olive-muted': '#6B6454',
          sage: '#A7B5A0',
          'sage-soft': '#EFF3ED',
          grey: '#CBCCCE',
          'grey-soft': '#F0F0ED',
          border: '#E7E5DF',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        sidebar: {
          DEFAULT: 'hsl(var(--sidebar))',
          foreground: 'hsl(var(--sidebar-foreground))',
          accent: 'hsl(var(--sidebar-accent))',
          border: 'hsl(var(--sidebar-border))',
        },
      },
      borderRadius: {
        '2xl': '1.125rem',
        xl: '0.875rem',
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      boxShadow: {
        card: '0 1px 2px rgba(52, 46, 30, 0.03), 0 4px 16px -6px rgba(52, 46, 30, 0.06)',
        elevated: '0 12px 32px -12px rgba(52, 46, 30, 0.14), 0 4px 12px -4px rgba(52, 46, 30, 0.06)',
        pill: '0 1px 3px rgba(52, 46, 30, 0.08)',
      },
    },
  },
  plugins: [animate],
};

export default config;
