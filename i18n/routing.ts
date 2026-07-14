// next-intl 라우팅 설정 — 지원 로케일과 기본 로케일을 정의한다
import { defineRouting } from 'next-intl/routing';

// 지원하는 5개 언어 목록
export const locales = ['en', 'zh', 'ja', 'es', 'de'] as const;
export type Locale = (typeof locales)[number];

// 언어 전환 드롭다운에 표시할 이름과 국기 이모지
export const localeMeta: Record<Locale, { name: string; flag: string }> = {
  en: { name: 'English', flag: '🇺🇸' },
  zh: { name: '中文', flag: '🇨🇳' },
  ja: { name: '日本語', flag: '🇯🇵' },
  es: { name: 'Español', flag: '🇪🇸' },
  de: { name: 'Deutsch', flag: '🇩🇪' }
};

export const routing = defineRouting({
  locales,
  // 영어를 기본 언어로 사용한다
  defaultLocale: 'en'
});
