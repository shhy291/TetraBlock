# 🟦 TetraStack (테트라스택)

네온 사이버펑크 테마의 **모던 블록 스태킹 웹 게임**입니다.
Next.js 14 (App Router) + TypeScript + Tailwind CSS + Supabase 로 제작되었으며,
5개 언어를 지원하고 모바일 터치 조작에 완전히 최적화되어 있습니다.

> ⚠️ 본 프로젝트는 특정 퍼즐 게임 브랜드의 상표와 무관한 완전 오리지널 디자인/명칭을 사용합니다.

---

## ✨ 주요 기능

| 기능 | 설명 |
|---|---|
| 🎮 게임 모드 4종 | 40 Lines(스피드런) · Blitz(2분 점수전) · Marathon(15레벨 생존) · Zen(무한 힐링) |
| 🧩 모던 가이드라인 메커니즘 | 7-bag 랜더마이저, SRS 회전(킥 포함), 홀드, 고스트 피스, 넥스트 5개 미리보기 |
| ⌨️ 정밀 조작 | DAS / ARR 밀리초 단위 커스터마이즈 (설정 모달) |
| 📱 모바일 최적화 | 스와이프 이동·소프트드롭, 더블 탭 하드드롭, 대형 홀드/회전 터치 버튼, 반응형 캔버스 |
| 🌍 다국어 (next-intl) | English · 中文 · 日本語 · Español · Deutsch — 우측 상단 지구본 아이콘으로 전환 |
| 👤 환영 화면 (게스트 닉네임) | 첫 방문 시 tetr.io 스타일 입력창 — 이름을 적으면 그 이름으로, 비워두면 `Guest_1234` 랜덤 닉네임으로 즉시 입장 |
| 🎬 리워드 광고 부활 | 탑아웃(패배) 후 광고 시청 플레이스홀더로 게임당 1회 한정 이어하기 |
| 🏆 글로벌 리더보드 | Supabase + RLS. 로그인 사용자만 점수 저장, 게스트는 열람만 가능 |
| 💰 AdSense 수익화 | 상단 배너 / 데스크톱 사이드바 / 모바일 하단 고정 배너 (플레이스홀더 포함) |

### 게스트 vs 로그인 사용자 정책

- **게스트**: 환영 화면에서 정한 임시 닉네임(계정 아님)으로 모든 모드를 즉시 플레이할 수 있지만,
  점수는 **어디에도 저장되지 않습니다** (localStorage 포함). 닉네임은 `sessionStorage`에만 보관되어
  탭을 닫으면 사라집니다. 게임 오버 시 회원가입/로그인 유도 배너가 표시됩니다.
- **로그인 사용자**: 게임 종료 시 점수가 Supabase에 자동 저장되고 글로벌 리더보드에 등록됩니다.
  이 정책은 프런트엔드뿐 아니라 **DB의 RLS 정책으로도 강제**됩니다 (`auth.uid() = user_id`).

### 리워드 광고 부활 연동 가이드

`components/RewardedAdModal.tsx`는 실제 광고 SDK 없이 30초 카운트다운으로 리워드 광고 시청을
시뮬레이션하는 플레이스홀더입니다. 실제 배포 시 `onComplete()` 호출 부분을 Google AdMob/IMA,
AppLovin MAX 등 리워드 광고 SDK의 콜백으로 교체하세요. 보상(부활)은 `GameEngine.revive()`
(`components/game/engine/engine.ts`)가 처리하며, 점수/라인/레벨은 유지한 채 보드만 비웁니다.
게임당 1회 제한은 `GameApp.tsx`의 `reviveUsed` 상태로 관리됩니다.

---

## 🚀 빠른 시작

```bash
# 1. 의존성 설치
npm install

# 2. 환경 변수 설정
cp .env.example .env.local
#    → NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY 입력
#    (설정하지 않아도 게스트 플레이는 정상 동작합니다)

# 3. 개발 서버 실행
npm run dev
# http://localhost:3000 → 자동으로 /en 으로 리다이렉트됩니다
```

---

## 🗄️ Supabase 설정 가이드

1. [supabase.com](https://supabase.com) 에서 새 프로젝트를 생성합니다.
2. **SQL Editor** 를 열고 [`supabase/schema.sql`](./supabase/schema.sql) 내용 전체를 붙여넣어 실행합니다.
   - `profiles` / `scores` 테이블, RLS 정책, 리더보드 인덱스, 가입 시 프로필 자동 생성 트리거가 만들어집니다.
3. **Settings → API** 에서 `Project URL` 과 `anon public` 키를 복사해 `.env.local` 에 넣습니다:
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...
   ```
4. **Authentication → Providers → Email** 이 활성화되어 있는지 확인합니다.
   - 개발 중 이메일 확인 절차를 생략하려면 `Confirm email` 을 끌 수 있습니다.

### RLS 보안 요약

| 테이블 | SELECT | INSERT | UPDATE / DELETE |
|---|---|---|---|
| `profiles` | 전체 공개 | 본인만 | 본인만 / 불가 |
| `scores` | 전체 공개 (리더보드) | **본인 점수만** (게스트 불가) | 불가 (기록 불변) |

---

## 🌐 새 언어 추가 방법

1. `messages/` 폴더에 새 로케일 JSON을 만듭니다. 예: `messages/fr.json` (en.json 복사 후 번역)
2. `i18n/routing.ts` 의 `locales` 배열과 `localeMeta` 에 추가합니다:
   ```ts
   export const locales = ['en', 'zh', 'ja', 'es', 'de', 'fr'] as const;
   export const localeMeta = { ..., fr: { name: 'Français', flag: '🇫🇷' } };
   ```
3. `middleware.ts` 의 matcher 정규식에 로케일을 추가합니다: `/(en|zh|ja|es|de|fr)/:path*`

이것으로 끝입니다. 언어 스위처 드롭다운에 자동으로 표시됩니다.

---

## 💰 Google AdSense 활성화

1. [AdSense](https://adsense.google.com) 승인 후 게시자 ID(`ca-pub-...`)를 발급받습니다.
2. `.env.local` 에 설정합니다:
   ```bash
   NEXT_PUBLIC_ADSENSE_CLIENT=ca-pub-1234567890123456
   ```
3. `app/[locale]/layout.tsx` 에서 AdSense `<Script>` 주석을 해제하고 게시자 ID를 교체합니다.
4. `components/AdBanner.tsx` 의 `data-ad-slot="YOUR_AD_SLOT_ID"` 를 AdSense 대시보드에서 만든
   광고 단위 슬롯 ID로 교체합니다.

### 광고 배치 (게임을 가리지 않도록 설계됨)

- **상단 가로 배너** (728×60, 모든 화면)
- **우측 스카이스크래퍼** (160×600, 데스크톱 `lg` 이상 전용)
- **하단 고정 배너** (50px, 모바일 전용 — 게임 영역에 하단 패딩을 확보해 겹침 방지)

> 💡 수익화 팁: 게임류 사이트는 세션이 길어 **화면당 노출(RPM)** 이 높습니다. 광고를 게임 캔버스 위에
> 올리면 AdSense 정책 위반(우발 클릭 유도)이 될 수 있으니 현재 레이아웃을 유지하세요.

---

## ▲ Vercel 배포

1. GitHub에 저장소를 푸시합니다.
2. [vercel.com](https://vercel.com) → **Add New Project** → 저장소 선택 (Next.js 자동 감지).
3. **Environment Variables** 에 아래 3개를 등록합니다:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_ADSENSE_CLIENT`
4. **Deploy** 클릭 → 완료 후 Supabase **Authentication → URL Configuration** 에
   배포된 도메인(`https://your-app.vercel.app`)을 Site URL로 등록합니다 (이메일 확인 링크용).

---

## 🕹️ 조작법

### 키보드
| 키 | 동작 |
|---|---|
| ← → | 이동 (DAS/ARR 적용) |
| ↓ | 소프트드롭 |
| Space | 하드드롭 |
| ↑ / X | 시계 방향 회전 |
| Z | 반시계 방향 회전 |
| A | 180° 회전 |
| C / Shift | 홀드 |
| P / Esc | 일시정지 |
| R | 재시작 |

### 터치 (모바일)
- **좌우 스와이프(드래그)**: 셀 단위 이동
- **아래로 스와이프**: 소프트드롭
- **더블 탭**: 하드드롭
- **하단 대형 버튼**: 회전 ↺ / 홀드 / 회전 ↻

---

## 📁 프로젝트 구조

```
├── app/
│   ├── [locale]/            # 로케일별 라우팅 (en, zh, ja, es, de)
│   │   ├── layout.tsx       # html/body + NextIntlClientProvider + AdSense 스크립트
│   │   └── page.tsx         # 메인 페이지 → GameApp
│   └── globals.css          # 네온 테마 전역 스타일
├── components/
│   ├── game/
│   │   ├── engine/          # 순수 TS 게임 엔진 (렌더링과 분리)
│   │   │   ├── engine.ts    # 코어 로직: 중력, 락 딜레이, 점수, 모드 규칙
│   │   │   ├── pieces.ts    # 블록 모양 + 오리지널 네온 팔레트
│   │   │   ├── srs.ts       # SRS 킥 테이블
│   │   │   ├── bag.ts       # 7-bag 랜더마이저
│   │   │   └── types.ts
│   │   ├── GameCanvas.tsx   # 캔버스 렌더링 + 키보드(DAS/ARR)·터치 입력
│   │   └── TouchControls.tsx# 모바일 대형 터치 버튼
│   ├── ui/                  # shadcn 스타일 Button / Dialog
│   ├── GameApp.tsx          # 최상위 상태 관리 (뷰, 인증, 게스트 닉네임, 부활, 모달)
│   ├── WelcomeModal.tsx     # 환영 화면 (게스트 닉네임 입력/랜덤 생성)
│   ├── RewardedAdModal.tsx  # 리워드 광고 플레이스홀더 (부활 1회)
│   ├── Header.tsx / LanguageSwitcher.tsx / AdBanner.tsx
│   ├── AuthModal.tsx / Leaderboard.tsx / GameOverModal.tsx
│   └── ModeSelect.tsx / SettingsModal.tsx
├── i18n/                    # next-intl 라우팅/요청/내비게이션 설정
├── messages/                # en·zh·ja·es·de 번역 JSON
├── middleware.ts            # 로케일 협상 미들웨어
├── supabase/schema.sql      # 테이블 + RLS + 트리거
└── lib/                     # cn() 유틸, Supabase 클라이언트, 게스트 닉네임(guestName.ts)
```

---

## 📜 라이선스 및 상표 고지

이 프로젝트의 모든 그래픽, 색상 팔레트, UI 디자인, 명칭은 오리지널 창작물입니다.
특정 퍼즐 게임 브랜드의 상표·그래픽·색상 배치를 사용하지 않습니다.
