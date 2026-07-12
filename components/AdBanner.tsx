'use client';

// ===== Google AdSense 광고 배너 컴포넌트 =====
// 3가지 배치를 지원한다:
//   top    — 상단 가로 배너 (모든 화면)
//   sidebar — 데스크톱 전용 우측 사이드바 (lg 이상에서만 표시)
//   bottom — 모바일 전용 하단 고정 배너 (lg 미만에서만 표시)
//
// [배포 시 활성화 방법]
// 1. .env.local 의 NEXT_PUBLIC_ADSENSE_CLIENT 를 실제 게시자 ID(ca-pub-...)로 교체
// 2. app/[locale]/layout.tsx 의 AdSense <Script> 주석을 해제
// 3. 아래 data-ad-slot 값을 AdSense 대시보드에서 발급받은 슬롯 ID로 교체
import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

// 게시자 ID — 미설정 시 플레이스홀더 박스만 표시한다
const ADSENSE_CLIENT =
  process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? 'ca-pub-YOUR_PUBLISHER_ID';

interface AdBannerProps {
  placement: 'top' | 'sidebar' | 'bottom';
  className?: string;
}

export function AdBanner({ placement, className }: AdBannerProps) {
  const t = useTranslations('ads');
  const ref = useRef<HTMLModElement>(null);

  // 실제 게시자 ID가 설정된 경우에만 광고를 요청한다
  const isLive = !ADSENSE_CLIENT.includes('YOUR_PUBLISHER_ID');

  useEffect(() => {
    if (!isLive || !ref.current) return;
    try {
      // AdSense 스크립트가 로드된 뒤 광고 슬롯을 채운다
      ((window as unknown as { adsbygoogle: unknown[] }).adsbygoogle ||= []).push({});
    } catch {
      // 광고 차단기 등으로 실패해도 게임에는 영향 없음
    }
  }, [isLive]);

  // 배치별 컨테이너 크기 — 게임 캔버스를 절대 가리지 않는 위치에만 배치된다
  const placementClass = {
    top: 'h-[60px] w-full max-w-[728px] mx-auto', // 상단 리더보드형 배너
    sidebar: 'hidden lg:flex h-[600px] w-[160px] shrink-0', // 데스크톱 스카이스크래퍼
    bottom:
      'lg:hidden fixed bottom-0 inset-x-0 z-40 h-[50px] w-full bg-surface-light/95 backdrop-blur' // 모바일 고정 하단
  }[placement];

  return (
    <div
      className={cn(
        'flex items-center justify-center overflow-hidden',
        placementClass,
        className
      )}
    >
      {isLive ? (
        /* 실제 AdSense 광고 유닛 */
        <ins
          ref={ref}
          className="adsbygoogle block h-full w-full"
          data-ad-client={ADSENSE_CLIENT}
          data-ad-slot="YOUR_AD_SLOT_ID" /* TODO: AdSense 대시보드의 슬롯 ID로 교체 */
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      ) : (
        /* 개발용 플레이스홀더 — 광고 위치를 시각적으로 확인 */
        <div className="flex h-full w-full items-center justify-center rounded border border-dashed border-surface-lighter text-[10px] uppercase tracking-widest text-slate-600">
          {t('placeholder')}
        </div>
      )}
    </div>
  );
}
