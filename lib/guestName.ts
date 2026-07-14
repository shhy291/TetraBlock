// ===== 게스트 임시 닉네임 유틸 =====
// 실제 계정 가입 없이도 이번 브라우저 탭 세션 동안만 사용되는 닉네임을 관리한다.
// sessionStorage를 사용하므로 탭을 닫으면 사라지고, 계정 DB와는 전혀 연동되지 않는다.

const STORAGE_KEY = 'tetrastack-guest-name';
const MAX_LEN = 20;

// 입력값을 다듬는다: 앞뒤 공백 제거 + 길이 제한만 적용 (닉네임이므로 문자 제한은 두지 않는다)
function sanitize(raw: string): string {
  return raw.trim().slice(0, MAX_LEN);
}

// "Guest_8492" 형태의 랜덤 닉네임을 생성한다
export function randomGuestName(): string {
  const n = 1000 + Math.floor(Math.random() * 9000);
  return `Guest_${n}`;
}

// 이번 세션에 저장된 게스트 닉네임을 불러온다 (없으면 null)
export function loadGuestName(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? sanitize(raw) : null;
  } catch {
    // 시크릿 모드 등에서 sessionStorage 접근이 막힌 경우
    return null;
  }
}

// 게스트 닉네임을 세션에 저장한다. 빈 값이면 랜덤 닉네임을 생성해 저장한다.
export function saveGuestName(input: string): string {
  const name = sanitize(input) || randomGuestName();
  try {
    sessionStorage.setItem(STORAGE_KEY, name);
  } catch {
    // 저장 실패해도 반환값으로 이번 세션 동안은 계속 사용 가능
  }
  return name;
}
