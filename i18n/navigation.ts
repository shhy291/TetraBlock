// 로케일이 자동으로 유지되는 내비게이션 헬퍼 (Link, useRouter 등)
import { createNavigation } from 'next-intl/navigation';
import { routing } from './routing';

export const { Link, redirect, usePathname, useRouter } =
  createNavigation(routing);
