import { expect, test } from 'vitest'
import { answerOf, beats, makeTrial } from './rps'

test('이기는 손: 가위 > 보, 바위 > 가위, 보 > 바위, 같은 손은 이기지 못함', () => {
  expect(beats('scissors', 'paper')).toBe(true)
  expect(beats('rock', 'scissors')).toBe(true)
  expect(beats('paper', 'rock')).toBe(true)
  expect(beats('paper', 'scissors')).toBe(false)
  expect(beats('rock', 'rock')).toBe(false)
  expect(answerOf({ side: 'me', shown: 'rock' })).toBe('paper')
  expect(answerOf({ side: 'them', shown: 'paper' })).toBe('scissors')
})

test('라운드 1은 나, 라운드 2는 상대, 라운드 3은 둘 다 나옴', () => {
  let x = 9
  const rng = () => ((x = (x * 1103515245 + 12345) % 2147483648), x / 2147483648)
  const sides = (round: 1 | 2 | 3) => new Set(Array.from({ length: 50 }, () => makeTrial(round, rng).side))
  expect([...sides(1)]).toEqual(['me'])
  expect([...sides(2)]).toEqual(['them'])
  expect(sides(3).size).toBe(2)
})
