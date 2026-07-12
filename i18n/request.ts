// 서버 컴포넌트 렌더링 시 로케일별 메시지를 로드하는 설정
import { getRequestConfig } from 'next-intl/server';
import { routing, type Locale } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  // 미들웨어가 협상한 로케일을 가져온다
  let locale = await requestLocale;

  // 지원하지 않는 로케일이면 기본 로케일(영어)로 대체한다
  if (!locale || !routing.locales.includes(locale as Locale)) {
    locale = routing.defaultLocale;
  }

  return {
    locale,
    // 해당 로케일의 번역 JSON 파일을 동적으로 로드한다
    messages: (await import(`../messages/${locale}.json`)).default
  };
});
