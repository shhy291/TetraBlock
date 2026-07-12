// ===== 로케일별 루트 레이아웃 =====
// html/body, 폰트, next-intl Provider, AdSense 스크립트(주석)를 설정한다.
import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { locales, type Locale } from '@/i18n/routing';
import '../globals.css';

// 정적 생성할 로케일 목록
export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

// 로케일별 메타데이터 (SEO)
export async function generateMetadata({
  params: { locale }
}: {
  params: { locale: string };
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'app' });
  return {
    title: t('title'),
    description: t('tagline')
  };
}

// 모바일 최적화 뷰포트: 더블탭 확대 방지 + 노치(안전 영역) 대응
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover'
};

export default async function LocaleLayout({
  children,
  params: { locale }
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  // 지원하지 않는 로케일은 404 처리
  if (!locales.includes(locale as Locale)) notFound();
  setRequestLocale(locale);

  // 현재 로케일의 번역 메시지를 클라이언트에 전달한다
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body>
        {/*
          ===== Google AdSense 스크립트 =====
          배포 시 아래 주석을 해제하고 YOUR_PUBLISHER_ID를 실제 게시자 ID로 교체하세요.
          (.env.local 의 NEXT_PUBLIC_ADSENSE_CLIENT 도 함께 설정하고,
           파일 상단에 `import Script from 'next/script';` 를 추가하세요)

          <Script
            async
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-YOUR_PUBLISHER_ID"
            crossOrigin="anonymous"
            strategy="afterInteractive"
          />
        */}
        <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
