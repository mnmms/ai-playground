import { expect, test } from 'vitest'
import { expectedOf, makeBoard } from './tap'

test('눌러야 할 순서: 건너뛸 숫자는 빼고, 두 번 누를 숫자는 두 번', () => {
  expect(expectedOf({ layout: [], twice: [4, 8], skip: [6] })).toEqual([1, 2, 3, 4, 4, 5, 7, 8, 8, 9])
  expect(expectedOf({ layout: [], twice: [], skip: [] })).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
})

test('만든 숫자판: 1 ~ 9가 하나씩, 두 규칙의 숫자는 겹치지 않고 1 ~ 2개씩', () => {
  let x = 21
  const rng = () => ((x = (x * 1103515245 + 12345) % 2147483648), x / 2147483648)
  for (let n = 0; n < 200; n++) {
    const b = makeBoard(rng)
    expect([...b.layout].sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(b.twice.filter((v) => b.skip.includes(v))).toEqual([])
    for (const rule of [b.twice, b.skip]) expect([1, 2]).toContain(rule.length)
  }
})
