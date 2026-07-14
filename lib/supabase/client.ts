// Supabase 브라우저 클라이언트 — env가 없으면 null을 반환하여
// Supabase 미설정 상태에서도 게스트 플레이가 항상 동작하도록 한다
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cached: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  // 이미 생성했다면 캐시된 인스턴스를 재사용한다
  if (cached !== undefined) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // 환경 변수가 설정되지 않았으면 인증/저장 기능을 비활성화한다
  if (!url || !anonKey || url.includes('YOUR_PROJECT')) {
    cached = null;
    return cached;
  }

  cached = createClient(url, anonKey);
  return cached;
}
