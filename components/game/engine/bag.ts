// ===== 7-bag 랜더마이저 =====
// 7종 블록을 한 가방에 담아 섞은 뒤 순서대로 꺼낸다.
// 가방이 비면 새로 섞는다 → 같은 블록이 극단적으로 몰리는 것을 방지 (모던 가이드라인 표준)
import type { PieceType } from './types';

const ALL_PIECES: PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

export class SevenBag {
  private bag: PieceType[] = [];

  // Fisher-Yates 셔플로 새 가방을 만든다
  private refill() {
    const next = [...ALL_PIECES];
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    this.bag.push(...next);
  }

  // 다음 블록 하나를 꺼낸다
  next(): PieceType {
    if (this.bag.length === 0) this.refill();
    return this.bag.shift()!;
  }

  // 미리보기용: 앞으로 나올 n개를 소비하지 않고 확인한다
  peek(n: number): PieceType[] {
    while (this.bag.length < n) this.refill();
    return this.bag.slice(0, n);
  }
}
