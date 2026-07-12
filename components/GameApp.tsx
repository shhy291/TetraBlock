'use client';

// ===== 최상위 클라이언트 컴포넌트 =====
// 화면 상태(메뉴/게임), Supabase 인증 상태, 모달들을 총괄 관리한다.
import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Header } from '@/components/Header';
import { ModeSelect } from '@/components/ModeSelect';
import { GameCanvas, type HandlingSettings } from '@/components/game/GameCanvas';
import { GameOverModal } from '@/components/GameOverModal';
import { AuthModal } from '@/components/AuthModal';
import { Leaderboard } from '@/components/Leaderboard';
import { SettingsModal, loadHandling } from '@/components/SettingsModal';
import { AdBanner } from '@/components/AdBanner';
import { getSupabase } from '@/lib/supabase/client';
import type { GameMode, GameResult } from '@/components/game/engine/types';

export function GameApp() {
  // 화면 상태: 메뉴 ↔ 게임
  const [view, setView] = useState<'menu' | 'game'>('menu');
  const [mode, setMode] = useState<GameMode>('marathon');
  const [result, setResult] = useState<GameResult | null>(null);
  // 게임 세션 키 — 바꾸면 GameCanvas가 리마운트되어 새 게임 시작
  const [sessionKey, setSessionKey] = useState(0);

  // 인증 상태 (null = 게스트)
  const [user, setUser] = useState<User | null>(null);
  const [username, setUsername] = useState<string | null>(null);

  // 모달 상태
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // DAS/ARR 조작 설정 (localStorage에서 복원)
  const [handling, setHandling] = useState<HandlingSettings>({ das: 160, arr: 40 });
  useEffect(() => setHandling(loadHandling()), []);

  // Supabase 인증 상태 구독 — 로그인/로그아웃 시 자동 반영
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;

    supabase.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // 로그인 사용자의 프로필(username)을 불러온다
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !user) {
      setUsername(null);
      return;
    }
    supabase
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .single()
      .then(({ data }) => setUsername(data?.username ?? null));
  }, [user]);

  // ----- 액션 핸들러 -----

  const startGame = useCallback((selected: GameMode) => {
    setMode(selected);
    setResult(null);
    setSessionKey((k) => k + 1);
    setView('game');
  }, []);

  const handleGameOver = useCallback((r: GameResult) => {
    setResult(r);
  }, []);

  const handlePlayAgain = useCallback(() => {
    setResult(null);
    setSessionKey((k) => k + 1); // 캔버스 리마운트로 새 게임
  }, []);

  const backToMenu = useCallback(() => {
    setResult(null);
    setView('menu');
  }, []);

  const openAuth = useCallback((m: 'login' | 'register') => {
    setAuthMode(m);
    setAuthOpen(true);
  }, []);

  const logout = useCallback(async () => {
    await getSupabase()?.auth.signOut();
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <Header
        user={user}
        username={username}
        onOpenLeaderboard={() => setLeaderboardOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAuth={openAuth}
        onLogout={logout}
      />

      {/* 상단 가로 광고 배너 */}
      <div className="px-3 pt-2">
        <AdBanner placement="top" />
      </div>

      {/* 메인 영역: 콘텐츠 + 데스크톱 우측 사이드바 광고 */}
      <main className="flex min-h-0 flex-1 items-stretch justify-center gap-4 px-3 py-3 pb-[62px] lg:pb-3">
        <div className="flex min-h-[70vh] w-full max-w-3xl flex-col lg:min-h-0">
          {view === 'menu' ? (
            <ModeSelect isGuest={!user} onSelect={startGame} />
          ) : (
            <GameCanvas
              key={sessionKey}
              mode={mode}
              settings={handling}
              onGameOver={handleGameOver}
              onQuit={backToMenu}
            />
          )}
        </div>
        {/* 데스크톱 전용 사이드바 광고 — 게임 영역과 절대 겹치지 않음 */}
        <AdBanner placement="sidebar" />
      </main>

      {/* 모바일 전용 하단 고정 광고 */}
      <AdBanner placement="bottom" />

      {/* ----- 모달들 ----- */}
      {result && (
        <GameOverModal
          result={result}
          user={user}
          onPlayAgain={handlePlayAgain}
          onBackToMenu={backToMenu}
          onRequestAuth={openAuth}
        />
      )}
      <AuthModal
        key={`${authMode}-${authOpen}`}
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        initialMode={authMode}
      />
      <Leaderboard open={leaderboardOpen} onClose={() => setLeaderboardOpen(false)} />
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={handling}
        onChange={setHandling}
      />
    </div>
  );
}
