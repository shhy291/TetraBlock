'use client';

// ===== 리워드 광고 플레이스홀더 =====
// [연동 안내] 실제 배포 시 이 컴포넌트 내부를 광고 SDK(Google AdMob/IMA, AppLovin MAX 등)의
// 리워드 광고 호출로 교체하세요. 지금은 실제 광고 대신 30초 카운트다운으로 시청을 시뮬레이션하고,
// 카운트다운이 끝나면 onComplete()를 호출해 "1회 부활" 보상을 지급한다.
// 사용자는 언제든 취소할 수 있으며, 취소 시에는 보상을 받지 못한다(onCancel).
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Gift, PlayCircle } from 'lucide-react';

const AD_DURATION_MS = 30_000;

interface RewardedAdModalProps {
  onComplete: () => void;
  onCancel: () => void;
}

export function RewardedAdModal({ onComplete, onCancel }: RewardedAdModalProps) {
  const t = useTranslations('rewardedAd');
  const [remainingMs, setRemainingMs] = useState(AD_DURATION_MS);

  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      const left = Math.max(0, AD_DURATION_MS - (performance.now() - start));
      setRemainingMs(left);
      if (left <= 0) {
        clearInterval(timer);
        onComplete();
      }
    }, 100);
    return () => clearInterval(timer);
    // onComplete는 호출 시점에 고정된 콜백을 써야 하므로 의도적으로 deps에서 제외한다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const secondsLeft = Math.ceil(remainingMs / 1000);
  const progress = 1 - remainingMs / AD_DURATION_MS;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('title')}
    >
      <div className="w-full max-w-sm rounded-2xl border border-neon-amber/40 bg-surface-light p-6 text-center shadow-2xl">
        <PlayCircle className="mx-auto mb-3 h-10 w-10 animate-pulseGlow text-neon-amber" />
        <h2 className="mb-1 text-lg font-bold text-white">{t('title')}</h2>
        <p className="mb-5 text-sm text-slate-400">{t('subtitle')}</p>

        {/* 시뮬레이션 진행 바 */}
        <div className="mb-2 h-2 w-full overflow-hidden rounded-full bg-surface">
          <div
            className="h-full bg-neon-amber transition-[width] duration-100 ease-linear"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <p className="mb-6 font-mono text-sm font-bold tabular-nums text-neon-amber">
          {t('playing', { sec: secondsLeft })}
        </p>

        <p className="mb-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <Gift className="h-3.5 w-3.5" />
          {t('placeholderNote')}
        </p>

        <button
          onClick={onCancel}
          className="text-xs text-slate-500 underline decoration-dotted hover:text-slate-300"
        >
          {t('cancel')}
        </button>
      </div>
    </div>
  );
}
