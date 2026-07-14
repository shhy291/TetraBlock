// next-intl 플러그인을 연결하는 Next.js 설정 파일
import createNextIntlPlugin from 'next-intl/plugin';

// i18n 요청 설정 파일 경로를 지정한다
const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true
};

export default withNextIntl(nextConfig);
