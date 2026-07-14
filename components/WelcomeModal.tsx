'use client';

// ===== 환영 화면 (게스트 임시 닉네임 입력) =====
// tetr.io 스타일: 첫 방문 시 화면 중앙에 닉네임 입력 박스를 띄운다.
// 입력하면 그 이름으로, 비워두면 랜덤 닉네임(Guest_1234)으로 즉시 플레이를 시작할 수 있다.
// ESC/배경 클릭으로 닫히지 않는다 — 반드시 JOIN을 눌러야 다음으로 진행된다.
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Gamepad2 } from 'lucide-react';
import { randomGuestName } from '@/lib/guestName';

interface WelcomeModalProps {
  onJoin: (name: string) => void;
}

export function WelcomeModal({ onJoin }: WelcomeModalProps) {
  const t = useTranslations('welcome');
  const [value, setValue] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onJoin(value); // 빈 문자열이면 GameApp 쪽에서 랜덤 닉네임으로 대체된다
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-surface/95 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('title')}
    >
      <div className="w-full max-w-sm rounded-2xl border border-neon-cyan/30 bg-surface-light p-7 text-center shadow-2xl shadow-neon-cyan/10">
        <Gamepad2 className="mx-auto mb-3 h-9 w-9 text-neon-cyan" />
        <h1 className="neon-text mb-1 text-2xl font-black tracking-tight text-white">
          Tetra<span className="text-neon-cyan">Stack</span>
        </h1>
        <p className="mb-6 text-xs text-slate-400">{t('title')}</p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block text-left text-[11px] font-medium uppercase tracking-wide text-slate-400">
            {t('instructions')}
          </label>
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t('placeholder')}
            maxLength={20}
            className="w-full rounded-lg border border-surface-lighter bg-surface px-3 py-2.5 text-center text-sm
              text-slate-100 placeholder:text-slate-500 focus:border-neon-cyan focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-lg border border-neon-cyan/60 bg-neon-cyan/15 py-2.5 text-sm font-bold
              tracking-wide text-neon-cyan shadow-neon-cyan transition-colors hover:bg-neon-cyan/25"
          >
            {t('join')}
          </button>
        </form>

        <p className="mt-4 text-[11px] text-slate-500">
          {t('randomHint', { name: randomGuestName() })}
        </p>
      </div>
    </div>
  );
}
