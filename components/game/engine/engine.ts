// ===== TetraStack 코어 게임 엔진 =====
// 렌더링/입력과 완전히 분리된 순수 TypeScript 게임 로직.
// 7-bag, SRS 회전, 홀드, 고스트, 락 딜레이, 모드별 규칙을 모두 담당한다.
import { SevenBag } from './bag';
import { SHAPES } from './pieces';
import { getKicks } from './srs';
import type {
  ActivePiece,
  Cell,
  GameMode,
  GameResult,
  GameStatus,
  PieceType,
  Rotation
} from './types';

// 보드 크기: 가로 10칸, 세로 22칸 (위 2줄은 화면에 보이지 않는 스폰 영역)
export const COLS = 10;
export const HIDDEN_ROWS = 2;
export const VISIBLE_ROWS = 20;
export const TOTAL_ROWS = VISIBLE_ROWS + HIDDEN_ROWS;

// 락 딜레이(바닥에 닿은 뒤 고정까지의 유예)와 최대 리셋 횟수 (가이드라인 표준)
const LOCK_DELAY_MS = 500;
const MAX_LOCK_RESETS = 15;

// Blitz 모드 제한 시간 (2분)
const BLITZ_TIME_MS = 120_000;

// 라인 클리어 기본 점수 [0줄, 1줄, 2줄, 3줄, 4줄]
const LINE_SCORES = [0, 100, 300, 500, 800];

// 레벨별 중력(한 칸 낙하에 걸리는 초) — 모던 가이드라인 공식
function gravitySeconds(level: number): number {
  return Math.pow(0.8 - (level - 1) * 0.007, level - 1);
}

export class GameEngine {
  // ----- 공개 상태 (렌더러가 읽는다) -----
  board: Cell[][] = [];
  active: ActivePiece | null = null;
  holdPiece: PieceType | null = null;
  canHold = true; // 블록당 홀드는 1회만 허용
  status: GameStatus = 'playing';
  mode: GameMode;

  score = 0;
  lines = 0;
  level = 1;
  combo = -1; // 연속 클리어 콤보 (-1 = 콤보 없음)
  backToBack = false; // 쿼드(4줄) 연속 보너스 상태

  elapsedMs = 0; // 경과 시간
  timeLeftMs = 0; // Blitz 남은 시간

  // 게임 종료 시 1회 호출되는 콜백
  onGameOver: ((result: GameResult) => void) | null = null;

  // ----- 내부 상태 -----
  private bag = new SevenBag();
  private gravityAcc = 0; // 중력 누적 시간
  private lockTimer = 0; // 락 딜레이 누적 시간
  private lockResets = 0; // 락 딜레이 리셋 횟수
  private softDropping = false;
  private overFired = false; // onGameOver 중복 호출 방지

  constructor(mode: GameMode) {
    this.mode = mode;
    if (mode === 'blitz') this.timeLeftMs = BLITZ_TIME_MS;
    this.board = Array.from({ length: TOTAL_ROWS }, () =>
      Array<Cell>(COLS).fill(null)
    );
    this.spawn();
  }

  // ===== 메인 업데이트 루프 (매 프레임 dt 밀리초씩 진행) =====
  update(dt: number) {
    if (this.status !== 'playing' || !this.active) return;

    this.elapsedMs += dt;

    // Blitz: 시간이 다 되면 게임 종료 (목표 달성으로 처리)
    if (this.mode === 'blitz') {
      this.timeLeftMs -= dt;
      if (this.timeLeftMs <= 0) {
        this.timeLeftMs = 0;
        this.finish(true);
        return;
      }
    }

    // 소프트드롭 중에는 중력을 20배 가속한다
    const baseGravity = gravitySeconds(this.effectiveLevel()) * 1000;
    const interval = this.softDropping
      ? Math.min(baseGravity / 20, 50)
      : baseGravity;

    if (this.isGrounded()) {
      // 바닥에 닿아 있으면 락 딜레이를 진행한다
      this.lockTimer += dt;
      if (this.lockTimer >= LOCK_DELAY_MS) this.lockPiece();
    } else {
      // 공중에 있으면 중력에 따라 한 칸씩 낙하한다
      this.gravityAcc += dt;
      while (this.gravityAcc >= interval && !this.isGrounded()) {
        this.gravityAcc -= interval;
        this.active.y += 1;
        if (this.softDropping) this.score += 1; // 소프트드롭 보너스
      }
      if (this.isGrounded()) this.gravityAcc = 0;
    }
  }

  // ===== 입력 처리 메서드 =====

  moveLeft() {
    this.tryMove(-1, 0);
  }

  moveRight() {
    this.tryMove(1, 0);
  }

  setSoftDrop(on: boolean) {
    this.softDropping = on;
  }

  // 하드드롭: 즉시 바닥까지 떨어뜨리고 고정한다
  hardDrop() {
    if (this.status !== 'playing' || !this.active) return;
    let dropped = 0;
    while (!this.collides(this.active.type, this.active.x, this.active.y + 1, this.active.rot)) {
      this.active.y += 1;
      dropped += 1;
    }
    this.score += dropped * 2; // 하드드롭 보너스 (+2/칸)
    this.lockPiece();
  }

  // 회전: dir = 1(시계), -1(반시계), 2(180도)
  rotate(dir: 1 | -1 | 2) {
    if (this.status !== 'playing' || !this.active) return;
    // O 블록은 회전해도 모양이 같으므로 아무것도 하지 않는다
    if (this.active.type === 'O') return;

    const from = this.active.rot;
    const to = (((from + dir) % 4) + 4) % 4 as Rotation;

    // SRS 킥 테이블을 순서대로 시도한다 (y는 위가 양수라 보드 좌표로는 빼준다)
    const kicks = getKicks(this.active.type === 'I', from, to);
    for (const [dx, dy] of kicks) {
      const nx = this.active.x + dx;
      const ny = this.active.y - dy;
      if (!this.collides(this.active.type, nx, ny, to)) {
        this.active.x = nx;
        this.active.y = ny;
        this.active.rot = to;
        this.resetLockDelay();
        return;
      }
    }
  }

  // 홀드: 현재 블록을 보관하고 보관된 블록(없으면 다음 블록)을 꺼낸다
  hold() {
    if (this.status !== 'playing' || !this.active || !this.canHold) return;
    const current = this.active.type;
    const swapped = this.holdPiece;
    this.holdPiece = current;
    this.canHold = false; // 다음 블록이 고정될 때까지 재홀드 금지
    if (swapped) this.spawn(swapped);
    else this.spawn();
  }

  pause() {
    if (this.status === 'playing') this.status = 'paused';
  }

  resume() {
    if (this.status === 'paused') this.status = 'playing';
  }

  // 리워드 광고 시청 보상: 탑아웃으로 끝난 게임을 이어서 계속한다.
  // 점수/라인/레벨/경과 시간은 그대로 유지하고 보드만 비워 다시 쌓을 공간을 준다.
  // 호출 횟수 제한(게임당 1회)은 UI 쪽(GameApp)에서 관리한다.
  revive() {
    if (this.status !== 'over') return;
    this.board = Array.from({ length: TOTAL_ROWS }, () => Array<Cell>(COLS).fill(null));
    this.combo = -1;
    this.backToBack = false;
    this.overFired = false; // 다시 탑아웃하면 onGameOver가 재발동되도록 잠금 해제
    this.status = 'playing';
    this.spawn();
  }

  // 사용자가 직접 종료(메뉴로 나가기 등)할 때 호출.
  // Zen은 게임 오버가 없는 모드이므로 종료 시점의 기록을 "완료된 세션"으로 취급한다
  // (그래야 Zen 기록도 리더보드에 저장될 수 있다)
  forfeit() {
    if (this.status !== 'over') this.finish(this.mode === 'zen');
  }

  // ===== 조회 헬퍼 (렌더러용) =====

  // 다음에 나올 5개 블록 미리보기
  nextQueue(): PieceType[] {
    return this.bag.peek(5);
  }

  // HUD에 표시할 레벨 — Blitz처럼 내부 속도가 올라가는 모드도 실제 속도 레벨을 보여준다
  get displayLevel(): number {
    return this.effectiveLevel();
  }

  // 고스트 피스(낙하 예상 위치)의 y 좌표
  ghostY(): number {
    if (!this.active) return 0;
    let y = this.active.y;
    while (!this.collides(this.active.type, this.active.x, y + 1, this.active.rot)) y += 1;
    return y;
  }

  // ===== 내부 로직 =====

  // 모드에 따른 실효 레벨 (중력 계산용)
  private effectiveLevel(): number {
    switch (this.mode) {
      case 'marathon':
        return this.level;
      case 'blitz':
        // Blitz는 라인 수에 따라 점점 빨라진다
        return Math.min(1 + Math.floor(this.lines / 8), 15);
      case 'zen':
        return 1; // Zen은 항상 느긋한 속도
      case 'lines40':
        return 3; // 40 Lines는 적당히 빠른 고정 속도
    }
  }

  // 새 블록을 스폰한다 (type 지정 시 홀드 교체용)
  private spawn(type?: PieceType) {
    const t = type ?? this.bag.next();
    const size = SHAPES[t][0].length;
    const piece: ActivePiece = {
      type: t,
      x: Math.floor((COLS - size) / 2),
      y: t === 'I' ? HIDDEN_ROWS - 2 : HIDDEN_ROWS - 1, // 숨김 영역 상단에서 시작
      rot: 0
    };

    // 스폰 위치가 막혀 있으면 탑아웃
    if (this.collides(t, piece.x, piece.y, 0)) {
      if (this.mode === 'zen') {
        // Zen 모드는 게임 오버 없이 보드만 비운다
        this.board = Array.from({ length: TOTAL_ROWS }, () =>
          Array<Cell>(COLS).fill(null)
        );
      } else {
        this.active = piece;
        this.finish(false);
        return;
      }
    }

    this.active = piece;
    this.gravityAcc = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
  }

  // 블록이 (x, y, rot) 위치에서 보드/벽과 충돌하는지 검사한다
  private collides(type: PieceType, x: number, y: number, rot: Rotation): boolean {
    const shape = SHAPES[type][rot];
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const bx = x + c;
        const by = y + r;
        // 벽/바닥 밖이면 충돌
        if (bx < 0 || bx >= COLS || by >= TOTAL_ROWS) return true;
        // 보드 위쪽 밖(음수 y)은 허용
        if (by >= 0 && this.board[by][bx]) return true;
      }
    }
    return false;
  }

  // 현재 블록이 바닥(또는 다른 블록) 바로 위에 있는지
  private isGrounded(): boolean {
    if (!this.active) return false;
    return this.collides(this.active.type, this.active.x, this.active.y + 1, this.active.rot);
  }

  // 이동 시도 — 성공하면 락 딜레이를 리셋한다 (move reset, 최대 15회)
  private tryMove(dx: number, dy: number): boolean {
    if (this.status !== 'playing' || !this.active) return false;
    const { type, x, y, rot } = this.active;
    if (this.collides(type, x + dx, y + dy, rot)) return false;
    this.active.x += dx;
    this.active.y += dy;
    this.resetLockDelay();
    return true;
  }

  // 바닥에 닿은 상태에서 이동/회전 시 락 딜레이를 리셋 (무한 스톨 방지 상한 있음)
  private resetLockDelay() {
    if (this.isGrounded() && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0;
      this.lockResets += 1;
    }
  }

  // 현재 블록을 보드에 고정하고 라인 클리어/점수 계산 후 다음 블록을 스폰한다
  private lockPiece() {
    if (!this.active) return;
    const { type, x, y, rot } = this.active;
    const shape = SHAPES[type][rot];

    // 보드에 블록을 기록한다
    let lockedAboveVisible = true;
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const by = y + r;
        const bx = x + c;
        if (by >= 0) this.board[by][bx] = type;
        if (by >= HIDDEN_ROWS) lockedAboveVisible = false;
      }
    }

    // 전체가 숨김 영역 위에서 고정되면 탑아웃 (lock out)
    if (lockedAboveVisible && this.mode !== 'zen') {
      this.finish(false);
      return;
    }

    // 가득 찬 줄을 찾아 제거한다
    let cleared = 0;
    for (let r = TOTAL_ROWS - 1; r >= 0; r--) {
      if (this.board[r].every((cell) => cell !== null)) {
        this.board.splice(r, 1);
        this.board.unshift(Array<Cell>(COLS).fill(null));
        cleared += 1;
        r += 1; // 같은 행 인덱스를 다시 검사
      }
    }

    if (cleared > 0) {
      this.applyLineScore(cleared);
    } else {
      this.combo = -1; // 콤보 끊김
    }

    this.lines += cleared;

    // Marathon: 10줄마다 레벨업, 15레벨(150줄) 도달 시 클리어
    if (this.mode === 'marathon') {
      this.level = Math.min(Math.floor(this.lines / 10) + 1, 15);
      if (this.lines >= 150) {
        this.finish(true);
        return;
      }
    }

    // 40 Lines: 40줄 달성 시 클리어
    if (this.mode === 'lines40' && this.lines >= 40) {
      this.finish(true);
      return;
    }

    this.canHold = true;
    this.spawn();
  }

  // 라인 클리어 점수 계산 (콤보, Back-to-Back 포함)
  private applyLineScore(cleared: number) {
    const lv = this.effectiveLevel();
    let base = LINE_SCORES[cleared] * lv;

    // 쿼드(4줄) 연속 클리어 시 Back-to-Back 1.5배 보너스
    if (cleared === 4) {
      if (this.backToBack) base = Math.floor(base * 1.5);
      this.backToBack = true;
    } else {
      this.backToBack = false;
    }

    // 연속 클리어 콤보 보너스
    this.combo += 1;
    if (this.combo > 0) base += 50 * this.combo * lv;

    this.score += base;
  }

  // 게임을 종료하고 결과 콜백을 1회 호출한다
  private finish(finished: boolean) {
    if (this.overFired) return;
    this.overFired = true;
    this.status = 'over';
    this.onGameOver?.({
      mode: this.mode,
      score: this.score,
      lines: this.lines,
      timeMs: Math.round(this.elapsedMs),
      finished
    });
  }
}
