import { expect, test } from 'vitest'
import { SIZE, TRIALS, confidence, countsAt, found, makeTrial, pointsOf, saidFound } from './hide'

test('응답 8칸: 왼쪽 넷은 놓쳤다, 오른쪽 넷은 찾았다, 확신도는 바깥쪽일수록 큼', () => {
  expect([0, 3, 4, 7].map(saidFound)).toEqual([false, false, true, true])
  expect([0, 1, 2, 3, 4, 5, 6, 7].map(confidence)).toEqual([4, 3, 2, 1, 1, 2, 3, 4])
})

test('점수: 맞으면 +확신도, 틀리면 -확신도, 무응답 0', () => {
  expect(pointsOf(7, true)).toBe(4)
  expect(pointsOf(7, false)).toBe(-4)
  expect(pointsOf(3, false)).toBe(1)
  expect(pointsOf(null, true)).toBe(0)
})

test('만든 문제: 칸 수 · 겹침 없음 · 물어보는 두 칸이 탐지기에 들어 있음 · 찾음과 놓침이 모두 나옴', () => {
  let x = 11
  const rng = () => ((x = (x * 1103515245 + 12345) % 2147483648), x / 2147483648)
  const seen = new Set<boolean>()
  for (let n = 0; n < 100; n++) {
    for (let i = 0; i < TRIALS; i++) {
      const t = makeTrial(i, rng)
      const want = countsAt(i)
      expect(new Set(t.hidden).size).toBe(want.hidden)
      expect(new Set(t.seekers).size).toBe(want.seekers)
      expect([...t.hidden, ...t.seekers].every((c) => c >= 0 && c < SIZE * SIZE)).toBe(true)
      expect(t.asked[0]).not.toBe(t.asked[1])
      expect(t.asked.every((c) => t.seekers.includes(c))).toBe(true)
      t.asked.forEach((c) => seen.add(found(t, c)))
    }
  }
  expect(seen.size).toBe(2)
  expect(countsAt(0)).toEqual({ hidden: 4, seekers: 4 })
  expect(countsAt(TRIALS - 1)).toEqual({ hidden: 12, seekers: 19 })
})
