'use client';

// ===== 모바일 전용 대형 온스크린 터치 버튼 =====
// 스와이프로 하기 어려운 회전/홀드를 큰 터치 타겟으로 제공한다.
// (md 이상 화면에서는 숨김 — 키보드 사용 전제)
import { useTranslations } from 'next-intl';
import { RotateCcw, RotateCw, ArchiveRestore } from 'lucide-react';

interface TouchControlsProps {
  onAction: (action: 'rotateCw' | 'rotateCcw' | 'hold') => void;
}

export function TouchControls({ onAction }: TouchControlsProps) {
  const t = useTranslations('controls');

  // 버튼 공통 스타일 — 최소 56px 높이의 넉넉한 터치 타겟
  const btnClass =
    'flex min-h-[56px] flex-1 select-none flex-col items-center justify-center gap-0.5 ' +
    'rounded-xl border border-surface-lighter bg-surface-light/90 text-slate-200 ' +
    'active:scale-95 active:border-neon-cyan active:text-neon-cyan transition-transform';

  // click 대신 touchstart/pointerdown으로 즉각 반응하게 한다
  const press = (action: 'rotateCw' | 'rotateCcw' | 'hold') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onAction(action);
    }
  });

  return (
    <div className="flex w-full max-w-lg gap-2 px-1 pb-1 md:hidden">
      <button type="button" className={btnClass} {...press('rotateCcw')} aria-label={t('rotate')}>
        <RotateCcw className="h-6 w-6" />
        <span className="text-[10px] uppercase tracking-wide">{t('rotate')} ↺</span>
      </button>
      <button type="button" className={btnClass} {...press('hold')} aria-label={t('hold')}>
        <ArchiveRestore className="h-6 w-6" />
        <span className="text-[10px] uppercase tracking-wide">{t('hold')}</span>
      </button>
      <button type="button" className={btnClass} {...press('rotateCw')} aria-label={t('rotate')}>
        <RotateCw className="h-6 w-6" />
        <span className="text-[10px] uppercase tracking-wide">{t('rotate')} ↻</span>
      </button>
    </div>
  );
}
