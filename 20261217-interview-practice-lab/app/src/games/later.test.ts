import { expect, test } from 'vitest'
import { makeTrial as makeCount, TRIALS as COUNT_TRIALS } from './count'
import { CARDS, INGREDIENTS, makeTrial as makePotion, makeWeights, pRedOf } from './potion'
import { type Fence, countOf, fewest, makePuzzle, solved, trace } from './road'

const seeded = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed / 2147483648)

test('개수 비교: 두 쪽의 개수가 다르고 답은 많은 쪽, 뒤로 갈수록 많아진다', () => {
  const rng = seeded(4)
  for (let i = 0; i < COUNT_TRIALS; i++) {
    const t = makeCount(i, rng)
    expect(t.left.length).not.toBe(t.right.length)
    expect(t.answer).toBe(t.left.length > t.right.length ? 'left' : 'right')
    expect(Math.abs(t.left.length - t.right.length)).toBeLessThanOrEqual(2)
    expect(Math.min(t.left.length, t.right.length)).toBe(3 + Math.floor(i / 3))
  }
})

test('약 만들기: 확률은 카드 네 장의 평균, 반반에 가까운 조합은 나오지 않는다', () => {
  const rng = seeded(8)
  const weights = makeWeights(rng)
  expect([...weights].sort()).toEqual([0.1, 0.25, 0.4, 0.6, 0.75, 0.9])
  expect(pRedOf([0, 0, 1, 1], [1, 0, 0, 0, 0, 0])).toBe(0.5)
  for (let n = 0; n < 300; n++) {
    const t = makePotion(weights, rng)
    expect(t.cards).toHaveLength(CARDS)
    expect(t.cards.every((c) => c >= 0 && c < INGREDIENTS)).toBe(true)
    expect(Math.abs(t.pRed - 0.5)).toBeGreaterThanOrEqual(0.05)
    expect(t.likely).toBe(t.pRed > 0.5 ? 'red' : 'blue')
  }
})

test('길 따라가기: 울타리가 없으면 곧게, ╱ 는 오른쪽 → 위, ╲ 는 오른쪽 → 아래', () => {
  const none: Fence[] = Array(9).fill(0)
  expect(trace(3, none, { x: 0, y: 1, d: 0 })).toEqual({ x: 2, y: 1, d: 0 })
  const slash = [...none]; slash[4] = 1
  expect(trace(3, slash, { x: 0, y: 1, d: 0 })).toEqual({ x: 1, y: 0, d: 3 })
  const back = [...none]; back[4] = 2
  expect(trace(3, back, { x: 0, y: 1, d: 0 })).toEqual({ x: 1, y: 2, d: 1 })
})

test('만든 길 문제: 울타리 없이는 안 풀리고, 가장 적은 배치로는 풀리며 그보다 적게는 안 풀린다', () => {
  const rng = seeded(15)
  for (let i = 0; i < 12; i++) {
    const p = makePuzzle(i % 4, rng)
    expect(solved(p, Array(p.size * p.size).fill(0))).toBe(false)
    expect(solved(p, p.best)).toBe(true)
    expect(fewest(p, countOf(p.best) - 1)).toBeNull()
  }
})
