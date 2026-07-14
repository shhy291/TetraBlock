'use client';

// ===== 게임 오버 모달 =====
// [핵심 정책]
//  - 게스트: 점수를 어디에도 저장하지 않는다 (localStorage 포함 절대 금지).
//    대신 눈에 잘 띄는 회원가입/로그인 CTA를 표시해 전환을 유도한다.
//  - 로그인 사용자: Supabase scores 테이블에 자동 저장하고 저장 상태를 표시한다.
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle2, Clapperboard, Loader2, Sparkles, TriangleAlert } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getSupabase } from '@/lib/supabase/client';
import type { GameResult } from '@/components/game/engine/types';

interface GameOverModalProps {
  result: GameResult;
  user: User | null; // null = 게스트
  guestName: string | null; // 게스트 임시 닉네임 (로그인 사용자는 무시)
  reviveAvailable: boolean; // 이번 게임에서 아직 리워드 광고 부활을 쓰지 않았는지
  onPlayAgain: () => void;
  onBackToMenu: () => void;
  onRequestAuth: (mode: 'login' | 'register') => void;
  onWatchAdRevive: () => void;
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

function fmtTime(ms: number): string {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const d = Math.floor((ms % 1000) / 100);
  return `${m}:${s.toString().padStart(2, '0')}.${d}`;
}

export function GameOverModal({
  result,
  user,
  guestName,
  reviveAvailable,
  onPlayAgain,
  onBackToMenu,
  onRequestAuth,
  onWatchAdRevive
}: GameOverModalProps) {
  const t = useTranslations('gameOver');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const savedRef = useRef(false); // React StrictMode 중복 저장 방지

  // 로그인 사용자의 점수를 Supabase에 자동 저장한다.
  // 게스트가 이 모달의 CTA로 가입/로그인하면 user prop이 갱신되어
  // 방금 플레이한 점수도 그 시점에 저장된다 (CTA 문구의 약속 이행).
  useEffect(() => {
    const supabase = getSupabase();
    // 게스트이거나 Supabase 미설정이면 저장하지 않는다 (정책)
    if (!user || !supabase || savedRef.current) return;
    // 중복 insert 방지 (React StrictMode의 이중 실행 포함)
    savedRef.current = true;

    (async () => {
      setSaveState('saving');
      const { error } = await supabase.from('scores').insert({
        user_id: user.id,
        mode: result.mode,
        score: result.score,
        lines: result.lines,
        time_ms: result.timeMs
      });
      if (error) {
        // 실패 시 잠금을 풀어 이후 재시도(재로그인 등)가 가능하게 한다
        savedRef.current = false;
        setSaveState('error');
      } else {
        setSaveState('saved');
      }
    })();
  }, [user, result]);

  return (
    <Dialog open onClose={onBackToMenu} title={result.finished ? t('cleared') : t('title')}>
      {/* 결과 요약 */}
      <div className="mb-5 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-surface p-3">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">{t('score')}</p>
          <p className="text-lg font-bold text-neon-cyan">{result.score.toLocaleString()}</p>
        </div>
        <div className="rounded-xl bg-surface p-3">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">{t('lines')}</p>
          <p className="text-lg font-bold">{result.lines}</p>
        </div>
        <div className="rounded-xl bg-surface p-3">
          <p className="text-[10px] uppercase tracking-wider text-slate-500">{t('time')}</p>
          <p className="text-lg font-bold text-neon-magenta">{fmtTime(result.timeMs)}</p>
        </div>
      </div>

      {/* 리워드 광고 부활 — 탑아웃으로 끝난 게임에서, 게임당 1회만 제공된다 */}
      {!result.finished && reviveAvailable && (
        <button
          onClick={onWatchAdRevive}
          className="mb-5 flex w-full items-center justify-center gap-2 rounded-xl border border-neon-amber/50
            bg-neon-amber/10 py-3 text-sm font-bold text-neon-amber transition-colors hover:bg-neon-amber/20"
        >
          <Clapperboard className="h-4 w-4" />
          {t('watchAdRevive')}
        </button>
      )}

      {user ? (
        /* ===== 로그인 사용자: 저장 상태 표시 ===== */
        <div className="mb-5 flex items-center justify-center gap-2 rounded-xl border border-surface-lighter bg-surface p-3 text-sm">
          {saveState === 'saving' && (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-neon-cyan" />
              <span className="text-slate-300">{t('saving')}</span>
            </>
          )}
          {saveState === 'saved' && (
            <>
              <CheckCircle2 className="h-4 w-4 text-neon-lime" />
              <span className="text-neon-lime">{t('saved')}</span>
            </>
          )}
          {saveState === 'error' && (
            <>
              <TriangleAlert className="h-4 w-4 text-neon-magenta" />
              <span className="text-neon-magenta">{t('saveError')}</span>
            </>
          )}
        </div>
      ) : (
        /* ===== 게스트: 고전환 회원가입 유도 CTA ===== */
        <div className="mb-5 rounded-xl border border-neon-cyan/40 bg-neon-cyan/5 p-4 text-center">
          <Sparkles className="mx-auto mb-2 h-6 w-6 animate-pulseGlow text-neon-cyan" />
          {guestName && (
            <p className="mb-1 text-xs text-slate-500">{t('playingAs', { name: guestName })}</p>
          )}
          <p className="mb-3 text-sm font-medium leading-relaxed text-slate-200">
            {t('guestPrompt')}
          </p>
          <div className="flex gap-2">
            <Button variant="neon" size="lg" className="flex-1" onClick={() => onRequestAuth('register')}>
              {t('register')}
            </Button>
            <Button variant="outline" size="lg" className="flex-1" onClick={() => onRequestAuth('login')}>
              {t('login')}
            </Button>
          </div>
        </div>
      )}

      {/* 하단 액션 */}
      <div className="flex gap-2">
        <Button variant="default" className="flex-1" onClick={onPlayAgain}>
          {t('playAgain')}
        </Button>
        <Button variant="ghost" className="flex-1" onClick={onBackToMenu}>
          {t('backToMenu')}
        </Button>
      </div>
    </Dialog>
  );
}
