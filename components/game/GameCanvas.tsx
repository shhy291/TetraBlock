'use client';

// ===== 게임 캔버스 컴포넌트 =====
// 엔진 구동(requestAnimationFrame), 캔버스 렌더링, 키보드(DAS/ARR)·터치 입력을 담당한다.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { Pause, Play, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GameEngine, COLS, VISIBLE_ROWS, HIDDEN_ROWS } from './engine/engine';
import { SHAPES, PIECE_COLORS, PIECE_GLOW } from './engine/pieces';
import type { GameMode, GameResult, PieceType } from './engine/types';
import { TouchControls } from './TouchControls';

// DAS/ARR 사용자 설정 (밀리초)
export interface HandlingSettings {
  das: number; // 좌우 키를 누르고 자동 반복이 시작되기까지의 지연
  arr: number; // 자동 반복 간격 (0 = 즉시 벽까지 이동)
}

interface GameCanvasProps {
  mode: GameMode;
  settings: HandlingSettings;
  onGameOver: (result: GameResult) => void;
  onQuit: () => void;
}

// GameApp이 리워드 광고 보상(부활)을 트리거할 수 있도록 외부에 노출하는 핸들
export interface GameCanvasHandle {
  revive: () => void;
}

// 시간을 mm:ss.d 형식으로 포맷한다
function formatTime(ms: number): string {
  const totalSec = ms / 1000;
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  const d = Math.floor((ms % 1000) / 100);
  return `${m}:${s.toString().padStart(2, '0')}.${d}`;
}

export const GameCanvas = forwardRef<GameCanvasHandle, GameCanvasProps>(function GameCanvas(
  { mode, settings, onGameOver, onQuit },
  ref
) {
  const t = useTranslations('game');

  // 캔버스와 HUD DOM 참조 (리렌더 없이 매 프레임 직접 갱신)
  const boardRef = useRef<HTMLCanvasElement>(null);
  const holdRef = useRef<HTMLCanvasElement>(null);
  const nextRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const linesRef = useRef<HTMLSpanElement>(null);
  const levelRef = useRef<HTMLSpanElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const pauseOverlayRef = useRef<HTMLDivElement>(null);

  const engineRef = useRef<GameEngine | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // 키보드 좌우 입력의 DAS/ARR 상태
  const inputRef = useRef({
    left: false,
    right: false,
    dir: 0 as -1 | 0 | 1, // 마지막으로 누른 방향이 우선
    dasTimer: 0,
    arrTimer: 0
  });

  // 엔진 재시작 (초기 시작 포함)
  const startGame = useCallback(() => {
    const engine = new GameEngine(mode);
    engine.onGameOver = (result) => onGameOver(result);
    engineRef.current = engine;
    // 이전 게임의 입력 상태가 새 게임으로 이어지지 않도록 완전히 초기화한다
    const input = inputRef.current;
    input.left = false;
    input.right = false;
    input.dir = 0;
    input.dasTimer = 0;
    input.arrTimer = 0;
  }, [mode, onGameOver]);

  // 나가기: Zen 모드는 게임 오버가 없으므로, 진행 기록이 있으면
  // 종료 대신 세션 결과 모달을 띄워 기록을 저장할 기회를 준다
  const handleQuit = useCallback(() => {
    const engine = engineRef.current;
    if (
      engine &&
      engine.mode === 'zen' &&
      engine.status !== 'over' &&
      (engine.score > 0 || engine.lines > 0)
    ) {
      engine.forfeit(); // onGameOver 콜백을 통해 결과 모달이 열린다
      return;
    }
    onQuit();
  }, [onQuit]);

  // 일시정지 토글 (오버레이 표시는 rAF 루프에서 처리)
  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.status === 'playing') engine.pause();
    else if (engine.status === 'paused') engine.resume();
  }, []);

  // 리워드 광고 시청 완료 시 GameApp이 호출하는 부활 트리거를 외부에 노출한다
  useImperativeHandle(ref, () => ({
    revive: () => engineRef.current?.revive()
  }), []);

  // ===== 메인 게임 루프 & 렌더링 =====
  useEffect(() => {
    startGame();

    const board = boardRef.current!;
    const holdCv = holdRef.current!;
    const nextCv = nextRef.current!;
    const wrap = wrapRef.current!;
    const ctx = board.getContext('2d')!;
    const holdCtx = holdCv.getContext('2d')!;
    const nextCtx = nextCv.getContext('2d')!;

    let cell = 24; // 셀 한 변의 CSS 픽셀 크기
    let dpr = 1;

    // 뷰포트에 맞춰 캔버스 크기를 동적으로 조정한다 (모바일 최우선)
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = wrap.getBoundingClientRect();
      // 가로/세로 중 작은 쪽에 맞춰 셀 크기를 정한다 → 가로 스크롤 발생 없음
      cell = Math.max(12, Math.floor(Math.min(rect.width / COLS, rect.height / VISIBLE_ROWS)));
      const w = cell * COLS;
      const h = cell * VISIBLE_ROWS;
      board.style.width = `${w}px`;
      board.style.height = `${h}px`;
      board.width = w * dpr;
      board.height = h * dpr;

      // 홀드/넥스트 미니 캔버스도 셀 크기에 비례해 조정
      const mini = Math.max(10, Math.floor(cell * 0.55));
      const setMini = (cv: HTMLCanvasElement, cols: number, rows: number) => {
        cv.style.width = `${mini * cols}px`;
        cv.style.height = `${mini * rows}px`;
        cv.width = mini * cols * dpr;
        cv.height = mini * rows * dpr;
      };
      setMini(holdCv, 4, 4);
      setMini(nextCv, 4, 15); // 5개 × 3행
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // 단일 셀을 네온 스타일로 그린다
    const drawCell = (
      c: CanvasRenderingContext2D,
      type: PieceType,
      px: number,
      py: number,
      size: number,
      ghost = false
    ) => {
      const color = PIECE_COLORS[type];
      if (ghost) {
        // 고스트 피스는 외곽선만 그린다
        c.strokeStyle = color;
        c.globalAlpha = 0.35;
        c.lineWidth = 2;
        c.strokeRect(px + 2, py + 2, size - 4, size - 4);
        c.globalAlpha = 1;
        return;
      }
      c.save();
      c.shadowColor = PIECE_GLOW[type];
      c.shadowBlur = size * 0.4;
      c.fillStyle = color;
      c.fillRect(px + 1, py + 1, size - 2, size - 2);
      // 상단 하이라이트로 입체감을 준다
      c.shadowBlur = 0;
      c.fillStyle = 'rgba(255,255,255,0.25)';
      c.fillRect(px + 1, py + 1, size - 2, Math.max(2, size * 0.18));
      c.restore();
    };

    // 미니 캔버스에 블록 하나를 중앙 정렬로 그린다
    const drawMini = (
      c: CanvasRenderingContext2D,
      type: PieceType,
      originY: number,
      size: number,
      dim = false
    ) => {
      const shape = SHAPES[type][0];
      // 실제 채워진 영역의 경계를 구해 중앙 배치한다
      let minC = 4, maxC = -1, minR = 4, maxR = -1;
      shape.forEach((row, r) =>
        row.forEach((v, cIdx) => {
          if (v) {
            minC = Math.min(minC, cIdx);
            maxC = Math.max(maxC, cIdx);
            minR = Math.min(minR, r);
            maxR = Math.max(maxR, r);
          }
        })
      );
      const w = maxC - minC + 1;
      const offX = ((4 - w) * size) / 2;
      if (dim) c.globalAlpha = 0.4;
      shape.forEach((row, r) =>
        row.forEach((v, cIdx) => {
          if (v) drawCell(c, type, offX + (cIdx - minC) * size, originY + (r - minR) * size, size);
        })
      );
      c.globalAlpha = 1;
    };

    // ===== 렌더링 함수 =====
    const render = () => {
      const engine = engineRef.current;
      if (!engine) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = cell * COLS;
      const H = cell * VISIBLE_ROWS;

      // 배경
      ctx.fillStyle = '#0c0c18';
      ctx.fillRect(0, 0, W, H);

      // 그리드 라인 (은은하게)
      ctx.strokeStyle = 'rgba(120, 130, 200, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 1; x < COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * cell, 0);
        ctx.lineTo(x * cell, H);
        ctx.stroke();
      }
      for (let y = 1; y < VISIBLE_ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * cell);
        ctx.lineTo(W, y * cell);
        ctx.stroke();
      }

      // 고정된 블록 (숨김 영역 2줄은 제외하고 그린다)
      for (let r = HIDDEN_ROWS; r < engine.board.length; r++) {
        for (let c = 0; c < COLS; c++) {
          const v = engine.board[r][c];
          if (v) drawCell(ctx, v, c * cell, (r - HIDDEN_ROWS) * cell, cell);
        }
      }

      // 고스트 피스 + 현재 블록
      const active = engine.active;
      if (active && engine.status !== 'over') {
        const shape = SHAPES[active.type][active.rot];
        const gy = engine.ghostY();
        shape.forEach((row, r) =>
          row.forEach((v, c) => {
            if (!v) return;
            const gx = (active.x + c) * cell;
            const gpy = (gy + r - HIDDEN_ROWS) * cell;
            if (gy + r >= HIDDEN_ROWS) drawCell(ctx, active.type, gx, gpy, cell, true);
          })
        );
        shape.forEach((row, r) =>
          row.forEach((v, c) => {
            if (!v) return;
            const px = (active.x + c) * cell;
            const py = (active.y + r - HIDDEN_ROWS) * cell;
            if (active.y + r >= HIDDEN_ROWS) drawCell(ctx, active.type, px, py, cell);
          })
        );
      }

      // 홀드 캔버스
      holdCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const miniSize = parseFloat(holdCv.style.width) / 4;
      holdCtx.clearRect(0, 0, holdCv.width, holdCv.height);
      if (engine.holdPiece) drawMini(holdCtx, engine.holdPiece, miniSize, miniSize, !engine.canHold);

      // 넥스트 캔버스 (5개)
      nextCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      nextCtx.clearRect(0, 0, nextCv.width, nextCv.height);
      engine.nextQueue().forEach((p, i) => {
        drawMini(nextCtx, p, i * miniSize * 3 + miniSize * 0.5, miniSize);
      });

      // HUD 텍스트 갱신 (React 리렌더 없이 DOM 직접 조작)
      if (scoreRef.current) scoreRef.current.textContent = engine.score.toLocaleString();
      if (linesRef.current)
        linesRef.current.textContent =
          engine.mode === 'lines40' ? `${engine.lines} / 40` : String(engine.lines);
      if (levelRef.current) levelRef.current.textContent = String(engine.displayLevel);
      if (timeRef.current)
        timeRef.current.textContent = formatTime(
          engine.mode === 'blitz' ? engine.timeLeftMs : engine.elapsedMs
        );

      // 일시정지 오버레이 표시/숨김
      if (pauseOverlayRef.current) {
        pauseOverlayRef.current.style.display = engine.status === 'paused' ? 'flex' : 'none';
      }
    };

    // ===== DAS/ARR 처리 =====
    const handleAutoShift = (dt: number) => {
      const engine = engineRef.current;
      const input = inputRef.current;
      if (!engine || engine.status !== 'playing' || input.dir === 0) return;

      const { das, arr } = settingsRef.current;
      input.dasTimer += dt;
      if (input.dasTimer < das) return;

      if (arr <= 0) {
        // ARR 0 = 벽까지 즉시 이동
        for (let i = 0; i < COLS; i++) {
          if (input.dir === -1) engine.moveLeft();
          else engine.moveRight();
        }
        return;
      }

      input.arrTimer += dt;
      while (input.arrTimer >= arr) {
        input.arrTimer -= arr;
        if (input.dir === -1) engine.moveLeft();
        else engine.moveRight();
      }
    };

    // ===== rAF 루프 =====
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(now - last, 100); // 백그라운드 복귀 시 폭주 방지
      last = now;
      const engine = engineRef.current;
      if (engine) {
        handleAutoShift(dt);
        engine.update(dt);
      }
      render();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    // ===== 키보드 입력 =====
    const pressDir = (dir: -1 | 1) => {
      const engine = engineRef.current;
      const input = inputRef.current;
      if (dir === -1) input.left = true;
      else input.right = true;
      input.dir = dir;
      input.dasTimer = 0;
      input.arrTimer = 0;
      // 첫 입력은 즉시 1칸 이동
      if (engine) (dir === -1 ? engine.moveLeft() : engine.moveRight());
    };

    const releaseDir = (dir: -1 | 1) => {
      const input = inputRef.current;
      if (dir === -1) input.left = false;
      else input.right = false;
      // 반대 키가 눌려 있으면 그 방향으로 전환
      input.dir = input.left ? -1 : input.right ? 1 : 0;
      input.dasTimer = 0;
      input.arrTimer = 0;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (e.repeat) return; // OS 키 반복은 무시 (자체 DAS/ARR 사용)
      // 게임 오버 상태(결과 모달 표시 중)에는 게임 조작 키를 모두 무시한다
      if (engine.status === 'over') return;

      switch (e.code) {
        case 'ArrowLeft':
          e.preventDefault();
          pressDir(-1);
          break;
        case 'ArrowRight':
          e.preventDefault();
          pressDir(1);
          break;
        case 'ArrowDown':
          e.preventDefault();
          engine.setSoftDrop(true);
          break;
        case 'Space':
          e.preventDefault();
          engine.hardDrop();
          break;
        case 'ArrowUp':
        case 'KeyX':
          e.preventDefault();
          engine.rotate(1);
          break;
        case 'KeyZ':
          e.preventDefault();
          engine.rotate(-1);
          break;
        case 'KeyA':
          e.preventDefault();
          engine.rotate(2);
          break;
        case 'KeyC':
        case 'ShiftLeft':
        case 'ShiftRight':
          e.preventDefault();
          engine.hold();
          break;
        case 'KeyP':
        case 'Escape':
          e.preventDefault();
          togglePause();
          break;
        case 'KeyR':
          e.preventDefault();
          startGame();
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      switch (e.code) {
        case 'ArrowLeft':
          releaseDir(-1);
          break;
        case 'ArrowRight':
          releaseDir(1);
          break;
        case 'ArrowDown':
          engine?.setSoftDrop(false);
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // ===== 터치 입력 =====
    // 드래그: 좌우 셀 단위 이동 / 아래로 드래그: 소프트드롭 / 더블 탭: 하드드롭
    const touch = {
      active: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      moved: false,
      softDrop: false,
      lastTapTime: 0
    };

    const onTouchStart = (e: TouchEvent) => {
      const engine = engineRef.current;
      if (!engine || engine.status !== 'playing') return;
      e.preventDefault();
      const t0 = e.touches[0];
      touch.active = true;
      touch.startX = touch.lastX = t0.clientX;
      touch.startY = touch.lastY = t0.clientY;
      touch.moved = false;
      // 이전 제스처의 소프트드롭 상태가 남아 있으면 정리한다
      if (touch.softDrop) {
        touch.softDrop = false;
        engine.setSoftDrop(false);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const engine = engineRef.current;
      if (!engine || !touch.active) return;
      e.preventDefault();
      const t0 = e.touches[0];

      // 가로 드래그: 셀 크기만큼 움직일 때마다 한 칸씩 이동
      const dx = t0.clientX - touch.lastX;
      const steps = Math.trunc(dx / cell);
      if (steps !== 0) {
        touch.moved = true;
        for (let i = 0; i < Math.abs(steps); i++) {
          if (steps > 0) engine.moveRight();
          else engine.moveLeft();
        }
        touch.lastX += steps * cell;
      }

      // 세로 드래그(아래): 일정 거리 이상이면 소프트드롭 활성화
      const dyTotal = t0.clientY - touch.startY;
      if (dyTotal > cell * 1.2 && !touch.softDrop) {
        touch.moved = true;
        touch.softDrop = true;
        engine.setSoftDrop(true);
      } else if (dyTotal <= cell * 0.5 && touch.softDrop) {
        touch.softDrop = false;
        engine.setSoftDrop(false);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      e.preventDefault();
      touch.active = false;
      if (touch.softDrop) {
        touch.softDrop = false;
        engine.setSoftDrop(false);
      }

      // 이동 없이 짧게 두 번 탭하면 하드드롭
      if (!touch.moved) {
        const now = performance.now();
        if (now - touch.lastTapTime < 300) {
          engine.hardDrop();
          touch.lastTapTime = 0;
        } else {
          touch.lastTapTime = now;
        }
      }
    };

    // 터치가 시스템에 의해 취소될 때(전화 수신 등)도 소프트드롭을 해제한다
    const onTouchCancel = () => {
      touch.active = false;
      if (touch.softDrop) {
        touch.softDrop = false;
        engineRef.current?.setSoftDrop(false);
      }
    };

    board.addEventListener('touchstart', onTouchStart, { passive: false });
    board.addEventListener('touchmove', onTouchMove, { passive: false });
    board.addEventListener('touchend', onTouchEnd, { passive: false });
    board.addEventListener('touchcancel', onTouchCancel);

    // 탭 전환 시 자동 일시정지
    const onVisibility = () => {
      if (document.hidden) engineRef.current?.pause();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      board.removeEventListener('touchstart', onTouchStart);
      board.removeEventListener('touchmove', onTouchMove);
      board.removeEventListener('touchend', onTouchEnd);
      board.removeEventListener('touchcancel', onTouchCancel);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [startGame, togglePause]);

  // 터치 컨트롤 버튼 콜백
  const engineAction = useCallback((action: 'rotateCw' | 'rotateCcw' | 'hold') => {
    const engine = engineRef.current;
    if (!engine) return;
    if (action === 'rotateCw') engine.rotate(1);
    else if (action === 'rotateCcw') engine.rotate(-1);
    else engine.hold();
  }, []);

  return (
    <div className="flex h-full w-full flex-col items-center gap-2">
      {/* 상단 컨트롤 바 */}
      <div className="flex w-full max-w-lg items-center justify-between px-1">
        <Button variant="ghost" size="sm" onClick={handleQuit} aria-label={t('quit')}>
          <X className="h-4 w-4" />
          <span className="ml-1 hidden sm:inline">{t('quit')}</span>
        </Button>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={startGame} aria-label={t('restart')}>
            <RotateCcw className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={togglePause} aria-label={t('pause')}>
            <Pause className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* 게임 영역: 홀드 | 보드 | 넥스트 */}
      <div className="relative flex min-h-0 w-full flex-1 items-start justify-center gap-2 sm:gap-3">
        {/* 왼쪽: 홀드 + 스탯 */}
        <div className="flex w-16 flex-col items-center gap-3 sm:w-24">
          <div className="w-full rounded-lg border border-surface-lighter bg-surface-light p-1.5 sm:p-2">
            <p className="mb-1 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:text-xs">
              {t('hold')}
            </p>
            <canvas ref={holdRef} className="mx-auto block" />
          </div>
          <div className="w-full space-y-2 text-center">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500 sm:text-xs">{t('score')}</p>
              <span ref={scoreRef} className="text-sm font-bold text-neon-cyan sm:text-lg">0</span>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500 sm:text-xs">{t('lines')}</p>
              <span ref={linesRef} className="text-sm font-bold sm:text-lg">0</span>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500 sm:text-xs">{t('level')}</p>
              <span ref={levelRef} className="text-sm font-bold sm:text-lg">1</span>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500 sm:text-xs">{t('time')}</p>
              <span ref={timeRef} className="text-sm font-bold text-neon-magenta sm:text-lg">0:00.0</span>
            </div>
          </div>
        </div>

        {/* 중앙: 메인 보드 (터치 영역) */}
        <div ref={wrapRef} className="touch-game-area relative h-full min-h-0 flex-1" style={{ maxWidth: '50vh' }}>
          <canvas
            ref={boardRef}
            className="mx-auto block rounded-lg border border-surface-lighter shadow-[0_0_30px_rgba(0,229,255,0.15)]"
          />
          {/* 일시정지 오버레이 */}
          <div
            ref={pauseOverlayRef}
            className="absolute inset-0 z-10 hidden flex-col items-center justify-center gap-4 rounded-lg bg-surface/85 backdrop-blur-sm"
            style={{ display: 'none' }}
          >
            <p className="neon-text text-2xl font-bold">{t('paused')}</p>
            <Button onClick={togglePause}>
              <Play className="mr-2 h-4 w-4" />
              {t('resume')}
            </Button>
          </div>
        </div>

        {/* 오른쪽: 넥스트 5개 */}
        <div className="w-16 sm:w-24">
          <div className="w-full rounded-lg border border-surface-lighter bg-surface-light p-1.5 sm:p-2">
            <p className="mb-1 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400 sm:text-xs">
              {t('next')}
            </p>
            <canvas ref={nextRef} className="mx-auto block" />
          </div>
        </div>
      </div>

      {/* 모바일 전용 대형 터치 버튼 (Hold / Rotate) */}
      <TouchControls onAction={engineAction} />
    </div>
  );
});
