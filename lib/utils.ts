// Tailwind 클래스를 조건부로 병합하는 shadcn/ui 스타일 유틸리티
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
