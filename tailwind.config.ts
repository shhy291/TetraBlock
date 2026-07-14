import type { Config } from 'tailwindcss';

// 네온 사이버펑크 테마 색상을 정의한 Tailwind 설정
const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        // 게임 전체 배경 (짙은 남색 계열)
        surface: {
          DEFAULT: '#0a0a14',
          light: '#12121f',
          lighter: '#1a1a2e'
        },
        // 포인트 네온 색상
        neon: {
          cyan: '#00e5ff',
          magenta: '#ff2d95',
          lime: '#00ff9d',
          amber: '#ffb84d'
        }
      },
      boxShadow: {
        // 네온 글로우 효과용 그림자
        'neon-cyan': '0 0 12px rgba(0, 229, 255, 0.55)',
        'neon-magenta': '0 0 12px rgba(255, 45, 149, 0.55)'
      },
      keyframes: {
        pulseGlow: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' }
        }
      },
      animation: {
        pulseGlow: 'pulseGlow 2s ease-in-out infinite'
      }
    }
  },
  plugins: []
};

export default config;
