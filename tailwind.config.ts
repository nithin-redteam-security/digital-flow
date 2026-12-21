import type { Config } from 'tailwindcss';
export default {
  content: ['./app/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: { ink: '#030712', navy: '#07111f', panel: '#0a1628', cyan2: '#22d3ee', blue2: '#3b82f6', violet2: '#8b5cf6' },
    fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
    boxShadow: { glow: '0 0 40px rgba(34,211,238,.18)' },
  }},
  plugins: [],
} satisfies Config;
