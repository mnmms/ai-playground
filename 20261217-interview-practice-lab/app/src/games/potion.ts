// 약 만들기의 계산: 재료마다 숨은 성질(빨간 약 쪽으로 기우는 정도)이 있고, 카드 네 장의 평균이 빨간 약이 나올 확률이다.
// 결과는 그 확률로 뽑으므로 같은 카드라도 다른 약이 나올 수 있다. [JS]

export const INGREDIENTS = 6
export const CARDS = 4
export const TRIALS = 30
export type Color = 'red' | 'blue'
export type Trial = { cards: number[]; pRed: number; likely: Color; outcome: Color } // cards = 재료 번호 네 개
const LEAN = [0.9, 0.75, 0.6, 0.4, 0.25, 0.1] // 어느 재료가 어느 값을 받는지는 판마다 섞는다

// 판 하나의 숨은 성질: weights[재료 번호] = 빨간 약 쪽으로 기우는 정도
export function makeWeights(rng: () => number = Math.random): number[] {
  const a = [...LEAN]
  for (let k = a.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1))
    ;[a[k], a[j]] = [a[j], a[k]]
  }
  return a
}
export const pRedOf = (cards: number[], weights: number[]) => cards.reduce((s, c) => s + weights[c], 0) / cards.length

// 확률이 반반에 가까운 조합은 어느 쪽이 정답이라 하기 어려워 내지 않는다 (0.45 ~ 0.55 제외)
export function makeTrial(weights: number[], rng: () => number = Math.random): Trial {
  for (;;) {
    const cards = Array.from({ length: CARDS }, () => Math.floor(rng() * INGREDIENTS))
    const pRed = pRedOf(cards, weights)
    if (Math.abs(pRed - 0.5) < 0.05) continue
    return { cards, pRed, likely: pRed > 0.5 ? 'red' : 'blue', outcome: rng() < pRed ? 'red' : 'blue' }
  }
}
