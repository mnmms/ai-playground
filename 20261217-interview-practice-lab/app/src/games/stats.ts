// 기록 화면에 쓸 숫자 계산. 화면과 떼어 두어 이 부분만 테스트한다. [JS]
import type { Attempt, Item } from './history'

export type Group = { ok: number; total: number; avgMs: number | null; noAnswer: number }

// 문항들을 key로 묶어 맞힌 수 · 전체 · 평균 반응 시간(답한 것만) · 무응답 수를 센다
export function groupBy(items: Item[], key: (it: Item) => string | undefined): Record<string, Group> {
  const sums: Record<string, Group & { ms: number; answered: number }> = {}
  for (const it of items) {
    const k = key(it)
    if (k === undefined) continue
    const g = (sums[k] ??= { ok: 0, total: 0, avgMs: null, noAnswer: 0, ms: 0, answered: 0 })
    g.total++
    if (it.ok) g.ok++
    if (it.ms === null) g.noAnswer++
    else (g.ms += it.ms), g.answered++
    g.avgMs = g.answered ? Math.round(g.ms / g.answered) : null
  }
  return sums
}

// 맨 위 요약: 연습한 판 수 · 연습한 날 수 · 최근 7일 판 수 · 전체 정답률(%)
export function summarize(attempts: Attempt[], now = new Date()) {
  const day = (iso: string) => new Date(iso).toLocaleDateString('sv') // 그 컴퓨터 시간대의 YYYY-MM-DD
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000
  const total = attempts.reduce((s, a) => s + a.total, 0)
  return {
    count: attempts.length,
    days: new Set(attempts.map((a) => day(a.at))).size,
    last7: attempts.filter((a) => new Date(a.at).getTime() >= weekAgo).length,
    rate: total ? Math.round((attempts.reduce((s, a) => s + a.correct, 0) / total) * 100) : null,
  }
}

// 판 하나의 평균 반응 시간(ms). 문항 기록이 없는 예전 판은 null
export const avgMsOf = (a: Attempt) => (a.items ? groupBy(a.items, () => 'all').all?.avgMs ?? null : null)

// 판 하나의 정답률(%)과 무응답 수. 무응답은 문항 기록이 없는 예전 판이면 null (기록 화면의 판 목록 · 추이 선에 씀)
export const rateOf = (a: Attempt) => (a.total ? Math.round((a.correct / a.total) * 100) : 0)
export const noAnswerOf = (a: Attempt) => (a.items ? a.items.filter((it) => it.ms === null).length : null)
