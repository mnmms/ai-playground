import { expect, test } from 'vitest'
import { answerOf, leadCount, makeSequence } from './nback'

test('라운드 1: 2번째 전과 같으면 two, 아니면 none', () => {
  const seq = [0, 1, 0, 2, 0]
  expect([0, 1, 2, 3, 4].map((i) => answerOf(seq, i, 1))).toEqual([null, null, 'two', 'none', 'two'])
})

test('라운드 2: 2번째 전 → two, 3번째 전 → three, 둘 다 아니면 none', () => {
  const seq = [0, 1, 2, 1, 1, 0]
  expect([3, 4, 5].map((i) => answerOf(seq, i, 2))).toEqual(['two', 'three', 'none'])
})

test('만든 순서에는 답이 둘인 문항이 없고, 세 가지 답이 모두 나온다', () => {
  // 고정된 난수: 실패하면 같은 순서로 다시 볼 수 있게
  let x = 7
  const rng = () => ((x = (x * 1103515245 + 12345) % 2147483648), x / 2147483648)
  for (const round of [1, 2] as const) {
    const seen = new Set<string>()
    let same = 0
    let asked = 0
    for (let n = 0; n < 200; n++) {
      const seq = makeSequence(round, 22, rng)
      expect(seq.length).toBe(leadCount(round) + 22)
      seq.forEach((s, i) => {
        if (round === 2 && i >= 3) expect(s === seq[i - 2] && s === seq[i - 3]).toBe(false)
        const a = answerOf(seq, i, round)
        if (a) seen.add(a)
        if (a) asked++
        if (a && a !== 'none') same++
      })
    }
    // 같음 비율: 라운드 1은 3분의 1쯤. 라운드 2는 답이 둘이 되는 자리를 '다름'으로 돌려서 3분의 2보다 낮다
    expect(same / asked).toBeGreaterThan(round === 1 ? 0.28 : 0.4)
    expect(same / asked).toBeLessThan(round === 1 ? 0.38 : 0.67)
    expect([...seen].sort()).toEqual(round === 1 ? ['none', 'two'] : ['none', 'three', 'two'])
  }
})
