'use client';

// ===== 로그인 / 회원가입 모달 =====
// Supabase 이메일+비밀번호 인증을 사용한다.
// 회원가입 시 username을 user_metadata로 전달하면 DB 트리거가 프로필을 자동 생성한다.
import { useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getSupabase } from '@/lib/supabase/client';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  // 게임 오버 화면의 CTA에서 "회원가입" 탭으로 바로 열 수 있게 한다
  initialMode?: 'login' | 'register';
}

export function AuthModal({ open, onClose, initialMode = 'login' }: AuthModalProps) {
  const t = useTranslations('auth');
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'error' | 'info'; text: string } | null>(null);

  const supabase = getSupabase();

  // 인풋 공통 스타일
  const inputClass =
    'w-full rounded-lg border border-surface-lighter bg-surface px-3 py-2.5 text-sm ' +
    'text-slate-100 placeholder:text-slate-500 focus:border-neon-cyan focus:outline-none';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);

    // Supabase 미설정 시 안내만 표시한다
    if (!supabase) {
      setMessage({ type: 'error', text: t('notConfigured') });
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        // 회원가입: username은 raw_user_meta_data로 전달 → DB 트리거가 프로필 생성
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { username } }
        });
        if (error) throw error;
        if (data.session) {
          // 이메일 확인이 꺼진 프로젝트: 즉시 로그인되므로 모달을 닫는다
          onClose();
        } else {
          // 이메일 확인이 켜진 프로젝트: 받은 편지함 확인 안내
          setMessage({ type: 'info', text: t('checkEmail') });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onClose(); // 로그인 성공 시 모달 닫기
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : t('error')
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={mode === 'login' ? t('loginTitle') : t('registerTitle')}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {/* 회원가입일 때만 사용자명 입력 표시 */}
        {mode === 'register' && (
          <input
            className={inputClass}
            placeholder={t('username')}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            minLength={3}
            maxLength={20}
            required
          />
        )}
        <input
          className={inputClass}
          type="email"
          placeholder={t('email')}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          className={inputClass}
          type="password"
          placeholder={t('password')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={6}
          required
        />

        {/* 오류/안내 메시지 */}
        {message && (
          <p
            className={
              message.type === 'error' ? 'text-sm text-neon-magenta' : 'text-sm text-neon-lime'
            }
          >
            {message.text}
          </p>
        )}

        <Button type="submit" variant="neon" className="w-full" disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {mode === 'login' ? t('loginBtn') : t('registerBtn')}
        </Button>

        {/* 로그인 ↔ 회원가입 전환 */}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login');
            setMessage(null);
          }}
          className="w-full text-center text-xs text-slate-400 hover:text-neon-cyan"
        >
          {mode === 'login' ? t('switchToRegister') : t('switchToLogin')}
        </button>
      </form>
    </Dialog>
  );
}
