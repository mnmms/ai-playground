import { expect, test } from 'vitest'
import { GRID, START, makePattern, makeTarget, run, same, shortest } from './rotate'

test('조작: 되돌리면 처음 상태, 위아래 뒤집기 = 좌우 뒤집기 + 반 바퀴', () => {
  expect(run(['left', 'right'])).toEqual(START)
  expect(run(['flipH', 'flipH'])).toEqual(START)
  expect(run(['flipV', 'flipV'])).toEqual(START)
  expect(run(['flipV'])).toEqual(run(['flipH', 'right', 'right', 'right', 'right']))
  // 뒤집은 뒤 오른쪽으로 돌린 것은, 왼쪽으로 돌린 뒤 뒤집은 것과 같다
  expect(run(['flipH', 'right'])).toEqual(run(['left', 'flipH']))
  expect(run(Array(8).fill('right'))).toEqual(START)
})

test('가장 짧은 방법: 15가지 목표에 모두 닿고 4번을 넘지 않는다', () => {
  for (let n = 1; n < 16; n++) {
    const target = { r: n % 8, f: n >= 8 }
    const ops = shortest(target)
    expect(same(run(ops), target)).toBe(true)
    expect(ops.length).toBeGreaterThan(0)
    expect(ops.length).toBeLessThanOrEqual(4)
  }
  expect(shortest({ r: 4, f: true })).toEqual(['flipV'])
})

test('만든 목표는 처음 상태가 아니고, 무늬는 칸 수가 맞다', () => {
  let x = 5
  const rng = () => ((x = (x * 1103515245 + 12345) % 2147483648), x / 2147483648)
  for (let n = 0; n < 200; n++) expect(same(makeTarget(rng), START)).toBe(false)
  expect(makePattern(rng)).toHaveLength(GRID * GRID)
})
