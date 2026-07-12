'use client';

// ===== 글로벌 리더보드 모달 =====
// 모드별 탭으로 상위 10개 기록을 표시한다.
// 40 Lines 모드는 시간 오름차순, 나머지 모드는 점수 내림차순으로 정렬한다.
import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Trophy } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { getSupabase } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import type { GameMode } from '@/components/game/engine/types';

interface ScoreRow {
  id: number;
  score: number;
  lines: number;
  time_ms: number | null;
  profiles: { username: string } | null;
}

const MODES: GameMode[] = ['lines40', 'blitz', 'marathon', 'zen'];

// 밀리초를 mm:ss.d로 표시
function fmtTime(ms: number | null): string {
  if (ms == null) return '—';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const d = Math.floor((ms % 1000) / 100);
  return `${m}:${s.toString().padStart(2, '0')}.${d}`;
}

export function Leaderboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('leaderboard');
  const tm = useTranslations('menu.modes');
  const [mode, setMode] = useState<GameMode>('lines40');
  const [rows, setRows] = useState<ScoreRow[]>([]);
  const [loading, setLoading] = useState(false);

  const supabase = getSupabase();

  // 선택된 모드의 상위 10개 기록을 불러온다
  const fetchScores = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    let query = supabase
      .from('scores')
      .select('id, score, lines, time_ms, profiles(username)')
      .eq('mode', mode)
      .limit(10);

    // 40 Lines는 완주 기록만, 빠른 시간 순으로 정렬
    if (mode === 'lines40') {
      query = query.gte('lines', 40).order('time_ms', { ascending: true });
    } else {
      query = query.order('score', { ascending: false });
    }

    const { data, error } = await query;
    if (!error && data) setRows(data as unknown as ScoreRow[]);
    setLoading(false);
  }, [supabase, mode]);

  useEffect(() => {
    if (open) fetchScores();
  }, [open, fetchScores]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-neon-amber" />
          {t('title')}
        </span>
      }
      className="max-w-lg"
    >
      {/* 모드 탭 */}
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-lg bg-surface p-1">
        {MODES.map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={cn(
              'rounded-md px-1 py-1.5 text-[11px] font-medium transition-colors sm:text-xs',
              mode === m
                ? 'bg-surface-lighter text-neon-cyan'
                : 'text-slate-400 hover:text-slate-200'
            )}
          >
            {tm(`${m}.name`)}
          </button>
        ))}
      </div>

      {/* Supabase 미설정 안내 */}
      {!supabase ? (
        <p className="py-8 text-center text-sm text-slate-400">{t('notConfigured')}</p>
      ) : loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-neon-cyan" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">{t('empty')}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-surface-lighter text-left text-xs uppercase tracking-wider text-slate-500">
              <th className="py-2 pr-2">{t('rank')}</th>
              <th className="py-2 pr-2">{t('player')}</th>
              {/* 40 Lines는 시간이 주 지표, 나머지는 점수 */}
              {mode === 'lines40' ? (
                <th className="py-2 text-right">{t('time')}</th>
              ) : (
                <th className="py-2 text-right">{t('score')}</th>
              )}
              <th className="py-2 text-right">{t('lines')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.id} className="border-b border-surface-lighter/40">
                <td
                  className={cn(
                    'py-2 pr-2 font-bold',
                    i === 0 && 'text-neon-amber',
                    i === 1 && 'text-slate-300',
                    i === 2 && 'text-neon-magenta'
                  )}
                >
                  {i + 1}
                </td>
                <td className="max-w-[140px] truncate py-2 pr-2">
                  {row.profiles?.username ?? '???'}
                </td>
                <td className="py-2 text-right font-mono text-neon-cyan">
                  {mode === 'lines40' ? fmtTime(row.time_ms) : row.score.toLocaleString()}
                </td>
                <td className="py-2 text-right text-slate-400">{row.lines}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Dialog>
  );
}
