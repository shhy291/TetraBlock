// ===== 메인 페이지 (서버 컴포넌트) =====
// 게임 전체는 클라이언트 컴포넌트(GameApp)에서 동작한다.
import { setRequestLocale } from 'next-intl/server';
import { GameApp } from '@/components/GameApp';

export default function HomePage({ params: { locale } }: { params: { locale: string } }) {
  // 정적 렌더링을 위해 요청 로케일을 고정한다
  setRequestLocale(locale);

  return <GameApp />;
}
