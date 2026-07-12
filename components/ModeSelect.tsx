'use client';

// ===== 게임 모드 선택 화면 =====
// 4개 모드(40 Lines / Blitz / Marathon / Zen)를 네온 카드로 표시한다.
import { useTranslations } from 'next-intl';
import { Timer, Zap, TrendingUp, Leaf } from 'lucide-react';
import type { GameMode } from '@/components/game/engine/types';
import { cn } from '@/lib/utils';

interface ModeSelectProps {
  isGuest: boolean;
  onSelect: (mode: GameMode) => void;
}

// 모드별 아이콘과 포인트 색상
const MODE_META: { mode: GameMode; icon: typeof Timer; accent: string }[] = [
  { mode: 'lines40', icon: Timer, accent: 'text-neon-cyan border-neon-cyan/40 hover:shadow-neon-cyan' },
  { mode: 'blitz', icon: Zap, accent: 'text-neon-amber border-neon-amber/40 hover:shadow-[0_0_12px_rgba(255,184,77,0.4)]' },
  { mode: 'marathon', icon: TrendingUp, accent: 'text-neon-magenta border-neon-magenta/40 hover:shadow-neon-magenta' },
  { mode: 'zen', icon: Leaf, accent: 'text-neon-lime border-neon-lime/40 hover:shadow-[0_0_12px_rgba(0,255,157,0.4)]' }
];

export function ModeSelect({ isGuest, onSelect }: ModeSelectProps) {
  const t = useTranslations('menu');
  const tApp = useTranslations('app');

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 px-4 py-6">
      {/* 타이틀 */}
      <div className="text-center">
        <h1 className="neon-text text-4xl font-black tracking-tight text-white sm:text-5xl">
          Tetra<span className="text-neon-cyan">Stack</span>
        </h1>
        <p className="mt-2 text-sm text-slate-400">{tApp('tagline')}</p>
      </div>

      {/* 게스트 안내 배너 */}
      {isGuest && (
        <p className="rounded-xl border border-neon-amber/30 bg-neon-amber/5 px-4 py-2.5 text-center text-xs text-neon-amber sm:text-sm">
          {t('guestNotice')}
        </p>
      )}

      <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-slate-500">{t('title')}</h2>

      {/* 모드 카드 그리드 */}
      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        {MODE_META.map(({ mode, icon: Icon, accent }) => (
          <button
            key={mode}
            onClick={() => onSelect(mode)}
            className={cn(
              'group flex flex-col items-start gap-2 rounded-2xl border bg-surface-light p-5 text-left',
              'transition-all hover:-translate-y-0.5',
              accent
            )}
          >
            <Icon className="h-7 w-7" />
            <span className="text-lg font-bold text-white">{t(`modes.${mode}.name`)}</span>
            <span className="text-xs leading-relaxed text-slate-400">
              {t(`modes.${mode}.desc`)}
            </span>
            <span className="mt-1 text-xs font-bold uppercase tracking-wider opacity-0 transition-opacity group-hover:opacity-100">
              {t('play')} →
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
