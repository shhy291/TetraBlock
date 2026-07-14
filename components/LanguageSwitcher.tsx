'use client';

// ===== 언어 전환 드롭다운 =====
// 헤더 우측의 Globe 아이콘을 누르면 국기 이모지 + 언어명이 담긴
// 드롭다운이 부드럽게 열리고, 선택 시 같은 페이지의 해당 로케일로 이동한다.
import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Globe, Check, ChevronDown } from 'lucide-react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { locales, localeMeta, type Locale } from '@/i18n/routing';
import { cn } from '@/lib/utils';

export function LanguageSwitcher() {
  const t = useTranslations('header');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // 바깥 클릭 시 드롭다운 닫기
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  // 로케일 변경: 현재 경로를 유지한 채 언어만 교체한다
  const switchTo = (next: Locale) => {
    setOpen(false);
    router.replace(pathname, { locale: next });
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex items-center gap-1.5 rounded-lg border border-surface-lighter px-2.5 py-2',
          'text-sm text-slate-300 transition-colors hover:border-neon-cyan hover:text-neon-cyan'
        )}
        aria-label={t('language')}
        aria-expanded={open}
      >
        <Globe className="h-4 w-4" />
        <span className="hidden sm:inline">{localeMeta[locale].flag}</span>
        <ChevronDown className={cn('h-3 w-3 transition-transform', open && 'rotate-180')} />
      </button>

      {/* 드롭다운 메뉴 — 열릴 때 페이드+슬라이드 애니메이션 */}
      <div
        className={cn(
          'absolute right-0 top-full z-50 mt-2 w-44 origin-top-right rounded-xl border',
          'border-surface-lighter bg-surface-light p-1.5 shadow-xl shadow-black/50',
          'transition-all duration-150',
          open
            ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none -translate-y-1 scale-95 opacity-0'
        )}
        role="menu"
      >
        {locales.map((l) => (
          <button
            key={l}
            onClick={() => switchTo(l)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm',
              'transition-colors hover:bg-surface-lighter',
              l === locale ? 'text-neon-cyan' : 'text-slate-300'
            )}
            role="menuitem"
          >
            <span className="text-base">{localeMeta[l].flag}</span>
            <span className="flex-1">{localeMeta[l].name}</span>
            {l === locale && <Check className="h-4 w-4" />}
          </button>
        ))}
      </div>
    </div>
  );
}
