// 로케일 감지 및 /[locale] 경로 리다이렉트를 담당하는 미들웨어
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

export default createMiddleware(routing);

export const config = {
  // 정적 파일(_next, 확장자가 있는 경로)을 제외한 모든 요청에 적용한다
  matcher: ['/', '/(en|zh|ja|es|de)/:path*', '/((?!_next|_vercel|.*\\..*).*)']
};
