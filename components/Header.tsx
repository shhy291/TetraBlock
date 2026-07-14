'use client';

// ===== 상단 헤더 =====
// 로고, 리더보드/설정 버튼, 언어 스위처(우측 상단), 로그인/로그아웃 버튼을 담는다.
import { useTranslations } from 'next-intl';
import { Trophy, Settings, LogOut, UserRound } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

interface HeaderProps {
  user: User | null;
  username: string | null;
  guestName: string | null; // 로그인하지 않은 경우의 임시 닉네임
  onOpenLeaderboard: () => void;
  onOpenSettings: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
}

export function Header({
  user,
  username,
  guestName,
  onOpenLeaderboard,
  onOpenSettings,
  onOpenAuth,
  onLogout
}: HeaderProps) {
  const t = useTranslations('header');

  return (
    <header className="flex w-full items-center justify-between gap-1.5 border-b border-surface-lighter/60 px-2 py-2.5 sm:px-5">
      {/* 로고 */}
      <span className="text-base font-black tracking-tight text-white sm:text-lg">
        Tetra<span className="text-neon-cyan">Stack</span>
      </span>

      <div className="flex items-center gap-1 sm:gap-2">
        {/* 리더보드 / 설정 */}
        <Button variant="ghost" size="sm" onClick={onOpenLeaderboard} aria-label={t('leaderboard')}>
          <Trophy className="h-4 w-4" />
          <span className="ml-1.5 hidden md:inline">{t('leaderboard')}</span>
        </Button>
        <Button variant="ghost" size="sm" onClick={onOpenSettings} aria-label={t('settings')}>
          <Settings className="h-4 w-4" />
        </Button>

        {/* 언어 스위처 (요구사항: 우측 상단 Globe 아이콘) */}
        <LanguageSwitcher />

        {/* 인증 상태에 따른 버튼 */}
        {user ? (
          <div className="flex items-center gap-1.5">
            <span className="hidden max-w-[120px] items-center gap-1 truncate text-xs text-slate-300 sm:flex">
              <UserRound className="h-3.5 w-3.5 text-neon-cyan" />
              {username ?? user.email}
            </span>
            <Button variant="ghost" size="sm" onClick={onLogout} aria-label={t('logout')}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1 sm:gap-1.5">
            {guestName && (
              <span className="hidden max-w-[100px] items-center gap-1 truncate text-xs text-slate-400 sm:flex">
                <UserRound className="h-3.5 w-3.5 text-slate-500" />
                {guestName}
              </span>
            )}
            <Button variant="ghost" size="sm" className="px-2 sm:px-3" onClick={() => onOpenAuth('login')}>
              {t('login')}
            </Button>
            <Button variant="neon" size="sm" className="px-2 sm:px-3" onClick={() => onOpenAuth('register')}>
              {t('register')}
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
