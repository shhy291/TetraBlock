'use client';

// ===== 설정 모달 (DAS / ARR) =====
// 키보드 좌우 이동의 반응 속도를 조절한다.
// 설정값은 localStorage에 저장한다 (점수가 아니므로 게스트 정책과 무관).
import { useTranslations } from 'next-intl';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { HandlingSettings } from '@/components/game/GameCanvas';

const STORAGE_KEY = 'tetrastack-handling';

// 저장된 설정을 불러온다 (없으면 표준 기본값)
export function loadHandling(): HandlingSettings {
  if (typeof window === 'undefined') return { das: 160, arr: 40 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HandlingSettings>;
      // NaN 방어: 숫자가 아니면 기본값을 사용한다
      const das = Number(parsed.das);
      const arr = Number(parsed.arr);
      return {
        das: Math.min(400, Math.max(30, Number.isFinite(das) ? das : 160)),
        arr: Math.min(100, Math.max(0, Number.isFinite(arr) ? arr : 40))
      };
    }
  } catch {
    /* 파싱 실패 시 기본값 사용 */
  }
  return { das: 160, arr: 40 };
}

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: HandlingSettings;
  onChange: (next: HandlingSettings) => void;
}

export function SettingsModal({ open, onClose, settings, onChange }: SettingsModalProps) {
  const t = useTranslations('settings');
  const tc = useTranslations('controls');

  // 변경 즉시 localStorage에 저장한다
  const update = (patch: Partial<HandlingSettings>) => {
    const next = { ...settings, ...patch };
    onChange(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* 저장 실패는 무시 (시크릿 모드 등) */
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={t('title')}>
      <div className="space-y-5">
        {/* DAS 슬라이더 */}
        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label className="text-slate-300">{t('das')}</label>
            <span className="font-mono text-neon-cyan">
              {settings.das} {t('ms')}
            </span>
          </div>
          <input
            type="range"
            min={30}
            max={400}
            step={10}
            value={settings.das}
            onChange={(e) => update({ das: Number(e.target.value) })}
          />
        </div>

        {/* ARR 슬라이더 */}
        <div>
          <div className="mb-2 flex justify-between text-sm">
            <label className="text-slate-300">{t('arr')}</label>
            <span className="font-mono text-neon-cyan">
              {settings.arr} {t('ms')}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.arr}
            onChange={(e) => update({ arr: Number(e.target.value) })}
          />
        </div>

        {/* 조작법 안내 */}
        <div className="rounded-xl border border-surface-lighter bg-surface p-3 text-xs text-slate-400">
          <p className="mb-2 font-bold uppercase tracking-wider text-slate-300">{tc('title')}</p>
          <ul className="space-y-1">
            <li>← → : {tc('move')}</li>
            <li>↓ : {tc('softDrop')} / Space : {tc('hardDrop')}</li>
            <li>↑ / X / Z / A : {tc('rotate')}</li>
            <li>C / Shift : {tc('hold')} / P : {tc('pause')}</li>
          </ul>
          <p className="mb-1 mt-3 font-bold uppercase tracking-wider text-slate-300">
            {tc('touchTitle')}
          </p>
          <ul className="space-y-1">
            <li>{tc('touchMove')}</li>
            <li>{tc('touchSoft')}</li>
            <li>{tc('touchHard')}</li>
          </ul>
        </div>

        <Button className="w-full" onClick={onClose}>
          {t('close')}
        </Button>
      </div>
    </Dialog>
  );
}
