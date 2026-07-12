'use client';

// ===== shadcn/ui 스타일의 버튼 컴포넌트 =====
// variant와 size를 조합해 프로젝트 전체에서 일관된 버튼 스타일을 제공한다.
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type Variant = 'default' | 'outline' | 'ghost' | 'neon' | 'magenta';
type Size = 'default' | 'sm' | 'lg' | 'icon';

// variant별 스타일 정의
const variants: Record<Variant, string> = {
  default:
    'bg-surface-lighter text-slate-100 hover:bg-surface-lighter/70 border border-transparent',
  outline:
    'border border-surface-lighter bg-transparent text-slate-200 hover:border-neon-cyan hover:text-neon-cyan',
  ghost: 'bg-transparent text-slate-300 hover:bg-surface-lighter/60 hover:text-white',
  // 주요 CTA용 네온 버튼
  neon: 'bg-neon-cyan/15 text-neon-cyan border border-neon-cyan/60 shadow-neon-cyan hover:bg-neon-cyan/25',
  magenta:
    'bg-neon-magenta/15 text-neon-magenta border border-neon-magenta/60 shadow-neon-magenta hover:bg-neon-magenta/25'
};

const sizes: Record<Size, string> = {
  default: 'h-10 px-4 py-2 text-sm',
  sm: 'h-8 px-3 text-xs',
  lg: 'h-12 px-6 text-base',
  icon: 'h-10 w-10'
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'default', ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        // 공통 베이스 스타일
        'inline-flex items-center justify-center whitespace-nowrap rounded-lg font-medium',
        'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-cyan/60',
        'disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  )
);
Button.displayName = 'Button';
