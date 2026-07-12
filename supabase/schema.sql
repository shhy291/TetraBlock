-- ============================================================
-- TetraStack Supabase 데이터베이스 스키마
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 실행하세요.
-- ============================================================

-- ========== 1. 프로필 테이블 ==========
-- auth.users 와 1:1로 연결되는 공개 프로필 (리더보드에 표시할 사용자명)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique not null
    check (char_length(username) between 3 and 20),
  created_at timestamptz not null default now()
);

-- RLS(행 수준 보안) 활성화 — 정책에 명시된 접근만 허용된다
alter table public.profiles enable row level security;

-- 프로필은 누구나 조회 가능 (리더보드에 사용자명을 표시해야 하므로)
create policy "profiles_select_all"
  on public.profiles for select
  using (true);

-- 본인 프로필만 생성 가능
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

-- 본인 프로필만 수정 가능
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ========== 2. 점수 테이블 ==========
create table public.scores (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null
    check (mode in ('lines40', 'blitz', 'marathon', 'zen')),
  score integer not null check (score >= 0),
  lines integer not null default 0 check (lines >= 0),
  time_ms integer check (time_ms >= 0),
  created_at timestamptz not null default now()
);

alter table public.scores enable row level security;

-- 점수는 누구나 조회 가능 (글로벌 리더보드는 게스트도 볼 수 있다)
create policy "scores_select_all"
  on public.scores for select
  using (true);

-- [핵심 정책] 로그인한 사용자가 "자신의" 점수만 등록할 수 있다.
-- 게스트(anon)는 auth.uid()가 null이므로 이 정책을 통과할 수 없다 → 저장 불가
create policy "scores_insert_own"
  on public.scores for insert
  with check (auth.uid() = user_id);

-- UPDATE / DELETE 정책은 의도적으로 만들지 않는다 → 등록된 기록은 불변

-- ========== 3. 리더보드용 인덱스 ==========
-- 점수 내림차순 조회 (Blitz / Marathon / Zen)
create index scores_mode_score_idx
  on public.scores (mode, score desc);

-- 시간 오름차순 조회 (40 Lines — 빠른 완주 순)
create index scores_mode_time_idx
  on public.scores (mode, time_ms asc)
  where time_ms is not null;

-- ========== 4. 가입 시 프로필 자동 생성 트리거 ==========
-- 회원가입 시 user_metadata.username 으로 프로필 행을 자동 생성한다.
-- username이 없거나 중복이면 이메일 앞부분 + 랜덤 접미사로 대체한다.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  desired text;
begin
  desired := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    split_part(new.email, '@', 1)
  );
  -- 길이 제약(3~20자)에 맞게 자른다
  desired := left(desired, 20);
  if char_length(desired) < 3 then
    desired := desired || substr(md5(random()::text), 1, 4);
  end if;

  -- 중복이면 랜덤 접미사를 붙여 재시도한다
  begin
    insert into public.profiles (id, username) values (new.id, desired);
  exception when unique_violation then
    insert into public.profiles (id, username)
    values (new.id, left(desired, 15) || '_' || substr(md5(random()::text), 1, 4));
  end;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
