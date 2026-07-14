'use client';

// ===== 경량 모달(다이얼로그) 컴포넌트 =====
// shadcn/ui의 Dialog와 동일한 사용감을 외부 의존성 없이 구현했다.
// ESC 키 / 백드롭 클릭으로 닫히며, 열려 있는 동안 body 스크롤을 잠근다.
import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Dialog({ open, onClose, title, children, className }: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  // ESC 키로 닫기 + 배경 스크롤 잠금 + 열릴 때 모달로 포커스 이동
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // 키보드 사용자를 위해 포커스를 모달 안으로 옮긴다
    panelRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      {/* 백드롭 — 클릭 시 닫기 */}
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      {/* 모달 본문 */}
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          'relative z-10 w-full max-w-md rounded-2xl border border-surface-lighter',
          'bg-surface-light p-6 shadow-2xl shadow-neon-cyan/10',
          'max-h-[85vh] overflow-y-auto',
          className
        )}
      >
        <div className="mb-4 flex items-center justify-between">
          {title ? <h2 className="text-lg font-bold text-white">{title}</h2> : <span />}
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-surface-lighter hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
