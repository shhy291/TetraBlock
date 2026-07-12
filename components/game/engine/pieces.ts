// ===== 7종 블록의 모양(행렬)과 오리지널 네온 색상 정의 =====
import type { PieceType } from './types';

// 각 블록의 스폰(기본) 모양 — 1이 채워진 칸
// I는 4x4, O는 2x2, 나머지는 3x3 행렬을 사용한다 (SRS 규격)
const BASE: Record<PieceType, number[][]> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ],
  O: [
    [1, 1],
    [1, 1]
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0]
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0]
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0]
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0]
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0]
  ]
};

// 행렬을 시계 방향으로 90도 회전시킨다
function rotateCW(m: number[][]): number[][] {
  const n = m.length;
  return m.map((row, y) => row.map((_, x) => m[n - 1 - x][y]));
}

// 4가지 회전 상태를 모듈 로드 시점에 미리 계산해 둔다
// SHAPES[타입][회전상태] = 2차원 행렬
export const SHAPES: Record<PieceType, number[][][]> = Object.fromEntries(
  (Object.keys(BASE) as PieceType[]).map((type) => {
    const rotations = [BASE[type]];
    for (let i = 1; i < 4; i++) rotations.push(rotateCW(rotations[i - 1]));
    return [type, rotations];
  })
) as Record<PieceType, number[][][]>;

// 완전 오리지널 네온 사이버펑크 팔레트
// (공식 게임의 색상 배치와 다른 독자적인 색 조합)
export const PIECE_COLORS: Record<PieceType, string> = {
  I: '#00e5ff', // 네온 시안
  O: '#ffd93d', // 네온 옐로우
  T: '#b967ff', // 네온 퍼플
  S: '#00ff9d', // 네온 민트
  Z: '#ff2d6d', // 네온 핑크레드
  J: '#4d7cfe', // 네온 블루
  L: '#ff9f43' // 네온 오렌지
};

// 블록별 글로우(빛 번짐) 색상 — 렌더링 시 shadowColor로 사용
export const PIECE_GLOW: Record<PieceType, string> = {
  I: 'rgba(0, 229, 255, 0.6)',
  O: 'rgba(255, 217, 61, 0.6)',
  T: 'rgba(185, 103, 255, 0.6)',
  S: 'rgba(0, 255, 157, 0.6)',
  Z: 'rgba(255, 45, 109, 0.6)',
  J: 'rgba(77, 124, 254, 0.6)',
  L: 'rgba(255, 159, 67, 0.6)'
};
