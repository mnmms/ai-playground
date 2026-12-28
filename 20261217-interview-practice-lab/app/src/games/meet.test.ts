import { expect, test } from 'vitest'
import { PER_ROUND, ROUNDS, makeQuestion } from './meet'

test('만든 문제: 답은 보기에 하나, 라운드 1 ~ 3은 모두가 고른 것이 답뿐, 라운드 4는 아무도 타지 않은 번호가 답뿐', () => {
  let x = 3
  const rng = () => ((x = (x * 1103515245 + 12345) % 2147483648), x / 2147483648)
  for (let n = 0; n < 100; n++) {
    for (const round of ROUNDS) {
      for (let level = 0; level < PER_ROUND; level++) {
        const q = makeQuestion(round, level, rng)
        expect(new Set(q.options).size).toBe(q.options.length)
        expect(q.options).toContain(q.answer)
        const inAll = q.options.filter((o) => q.people.every((p) => p.items.includes(o)))
        const inNone = q.options.filter((o) => q.people.every((p) => !p.items.includes(o)))
        if (round === 4) expect(inNone).toEqual([q.answer])
        else expect(inAll).toEqual([q.answer])
        expect(q.people.length).toBe(round === 4 ? 4 + level : 2 + level)
        for (const p of q.people) expect(new Set(p.items).size).toBe(p.items.length)
      }
    }
  }
})
