'use client';

// ===== 최상위 클라이언트 컴포넌트 =====
// 화면 상태(메뉴/게임), Supabase 인증 상태, 모달들을 총괄 관리한다.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Header } from '@/components/Header';
import { ModeSelect } from '@/components/ModeSelect';
import { GameCanvas, type GameCanvasHandle, type HandlingSettings } from '@/components/game/GameCanvas';
import { GameOverModal } from '@/components/GameOverModal';
import { AuthModal } from '@/components/AuthModal';
import { Leaderboard } from '@/components/Leaderboard';
import { SettingsModal, loadHandling } from '@/components/SettingsModal';
import { AdBanner } from '@/components/AdBanner';
import { WelcomeModal } from '@/components/WelcomeModal';
import { RewardedAdModal } from '@/components/RewardedAdModal';
import { getSupabase } from '@/lib/supabase/client';
import { loadGuestName, saveGuestName } from '@/lib/guestName';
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

  // 게스트 임시 닉네임 (환영 화면에서 입력) — 계정과 무관하게 이번 탭 세션에만 유효
  const [guestName, setGuestName] = useState<string | null>(null);
  // 인증 확인과 게스트 닉네임 복원이 모두 끝나기 전에는 환영 화면을 띄우지 않는다 (깜빡임 방지)
  const [authChecked, setAuthChecked] = useState(false);
  const [guestNameChecked, setGuestNameChecked] = useState(false);

  // 모달 상태
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // 리워드 광고 부활 (게임당 1회) 관련 상태
  const [reviveUsed, setReviveUsed] = useState(false);
  const [watchingAd, setWatchingAd] = useState(false);
  const canvasRef = useRef<GameCanvasHandle>(null);

  // DAS/ARR 조작 설정 (localStorage에서 복원)
  const [handling, setHandling] = useState<HandlingSettings>({ das: 160, arr: 40 });
  useEffect(() => setHandling(loadHandling()), []);

  // Supabase 인증 상태 구독 — 로그인/로그아웃 시 자동 반영
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setAuthChecked(true); // Supabase 미설정 시에도 즉시 게스트 흐름을 진행한다
      return;
    }

    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
      setAuthChecked(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // 이번 탭 세션에 이미 저장된 게스트 닉네임이 있으면 복원한다
  useEffect(() => {
    setGuestName(loadGuestName());
    setGuestNameChecked(true);
  }, []);

  // 환영 화면에서 JOIN을 눌렀을 때: 이름을 정하고(빈 값이면 랜덤) 세션에 저장한다
  const handleJoin = useCallback((input: string) => {
    setGuestName(saveGuestName(input));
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
    setReviveUsed(false); // 새 게임이므로 리워드 광고 부활 기회를 다시 채운다
    setSessionKey((k) => k + 1);
    setView('game');
  }, []);

  const handleGameOver = useCallback((r: GameResult) => {
    setResult(r);
  }, []);

  const handlePlayAgain = useCallback(() => {
    setResult(null);
    setReviveUsed(false);
    setSessionKey((k) => k + 1); // 캔버스 리마운트로 새 게임
  }, []);

  // "광고 시청하고 이어하기" 버튼 → 리워드 광고 모달을 띄운다
  const handleWatchAdRevive = useCallback(() => {
    setWatchingAd(true);
  }, []);

  // 광고 시청 완료: 보상으로 게임을 이어서 계속한다 (게임당 1회)
  const handleAdComplete = useCallback(() => {
    setWatchingAd(false);
    setReviveUsed(true);
    setResult(null); // 게임 오버 모달을 닫고
    canvasRef.current?.revive(); // 같은 엔진 인스턴스를 이어서 계속한다
  }, []);

  // 광고를 중간에 취소: 보상 없이 게임 오버 모달로 돌아간다
  const handleAdCancel = useCallback(() => {
    setWatchingAd(false);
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
        guestName={guestName}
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
              ref={canvasRef}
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
      {/* 환영 화면: 인증/게스트 닉네임 확인이 끝났고, 로그인도 게스트 닉네임도 없을 때만 표시 */}
      {authChecked && guestNameChecked && !user && !guestName && <WelcomeModal onJoin={handleJoin} />}

      {result && !watchingAd && (
        <GameOverModal
          result={result}
          user={user}
          guestName={guestName}
          reviveAvailable={!reviveUsed}
          onPlayAgain={handlePlayAgain}
          onBackToMenu={backToMenu}
          onRequestAuth={openAuth}
          onWatchAdRevive={handleWatchAdRevive}
        />
      )}
      {watchingAd && <RewardedAdModal onComplete={handleAdComplete} onCancel={handleAdCancel} />}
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
