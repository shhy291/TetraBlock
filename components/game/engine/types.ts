// ===== 게임 전반에서 사용하는 공통 타입 정의 =====

// 7종 블록 식별자 (표준 명명 규칙의 알파벳만 사용 — 상표와 무관)
export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

// 보드의 한 칸: 채워져 있으면 블록 타입, 비어 있으면 null
export type Cell = PieceType | null;

// 회전 상태 (0=스폰, 1=시계 90°, 2=180°, 3=반시계 90°)
export type Rotation = 0 | 1 | 2 | 3;

// 지원하는 게임 모드
export type GameMode = 'lines40' | 'blitz' | 'marathon' | 'zen';

// 현재 조작 중인 블록
export interface ActivePiece {
  type: PieceType;
  x: number; // 블록 행렬의 좌측 상단이 위치한 보드 x 좌표
  y: number; // 블록 행렬의 좌측 상단이 위치한 보드 y 좌표
  rot: Rotation;
}

// 게임 종료 시 산출되는 결과
export interface GameResult {
  mode: GameMode;
  score: number;
  lines: number;
  timeMs: number; // 플레이 경과 시간 (밀리초)
  finished: boolean; // 목표 달성 여부 (true=클리어, false=탑아웃/중도 종료)
}

// 엔진의 진행 상태
export type GameStatus = 'playing' | 'paused' | 'over';
