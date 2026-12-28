import { expect, test } from 'vitest'
import { avgMsOf, changeOf, groupBy, noAnswerOf, rateOf, summarize } from './stats'

const items = [
  { kind: 'a', ok: true, ms: 400 },
  { kind: 'a', ok: false, ms: 600 },
  { kind: 'a', ok: false, ms: null },
  { kind: 'b', ok: true, ms: 1000, sure: 4 },
]

test('종류별로 묶기: 맞힌 수 · 전체 · 평균 시간은 답한 것만 · 무응답', () => {
  const g = groupBy(items, (it) => it.kind)
  expect(g.a).toMatchObject({ ok: 1, total: 3, avgMs: 500, noAnswer: 1 })
  expect(g.b).toMatchObject({ ok: 1, total: 1, avgMs: 1000, noAnswer: 0 })
  // key가 없는 문항(확신도 없는 것)은 뺀다
  expect(Object.keys(groupBy(items, (it) => (it.sure ? String(it.sure) : undefined)))).toEqual(['4'])
})

test('요약: 판 수 · 날 수 · 최근 7일 · 정답률, 문항 기록 없는 예전 판은 평균 시간 없음', () => {
  const now = new Date('2026-12-25T12:00:00')
  const list = [
    { game: 'x', at: new Date('2026-12-10T10:00:00').toISOString(), correct: 10, total: 40 },
    { game: 'x', at: new Date('2026-12-24T10:00:00').toISOString(), correct: 20, total: 40 },
    { game: 'x', at: new Date('2026-12-24T22:00:00').toISOString(), correct: 30, total: 40, items },
  ]
  expect(summarize(list, now)).toEqual({ count: 3, days: 2, last7: 2, rate: 50 })
  expect(summarize([], now).rate).toBeNull()
  expect(list.map(avgMsOf)).toEqual([null, null, 667])
})

test('판 하나: 정답률(%) 반올림, 무응답 수는 문항 기록이 있을 때만', () => {
  const a = { game: 'x', at: '', correct: 2, total: 3, items }
  expect(rateOf(a)).toBe(67)
  expect(rateOf({ ...a, total: 0 })).toBe(0)
  expect(noAnswerOf(a)).toBe(1)
  expect(noAnswerOf({ ...a, items: undefined })).toBeNull()
})

test('처음과 최근: 앞 · 뒤 판을 겹치지 않게 견주고, 2판보다 적으면 없음', () => {
  const at = (d: number, correct: number, ms: number) => ({ game: 'g', at: `2026-12-0${d}T00:00:00Z`, correct, total: 10, items: [{ kind: 'k', ok: true, ms }] })
  expect(changeOf([at(1, 5, 900)])).toBeNull()
  // 순서가 섞여 들어와도 시간순으로 본다. 5판이면 앞 2판 · 뒤 2판
  expect(changeOf([at(5, 9, 500), at(1, 4, 1000), at(2, 6, 800), at(3, 7, 700), at(4, 9, 500)])).toEqual({ n: 2, first: { rate: 50, ms: 900 }, last: { rate: 90, ms: 500 } })
})
