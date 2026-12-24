// 연습 기록을 브라우저에 저장한다. 서버 없이 같은 브라우저에서만 남는다. [Web API: localStorage]
// 문항 하나의 기록. kind = 문항 종류(정답이 무엇이었는지), ms = 답하는 데 걸린 시간(무응답은 null), sure = 확신도 1 ~ 4(있는 과제만)
export type Item = { kind: string; ok: boolean; ms: number | null; sure?: number }
// items는 2026-12-25부터 저장한다. 그 전 기록에는 없다
export type Attempt = { game: string; at: string; correct: number; total: number; items?: Item[] }
const KEY = 'practice-lab-attempts'

export function loadAttempts(game: string): Attempt[] {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as Attempt[]).filter((a) => a.game === game)
  } catch {
    return [] // 저장된 값이 깨졌으면 기록 없이 시작
  }
}

export function saveAttempt(a: Attempt) {
  const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Attempt[]
  localStorage.setItem(KEY, JSON.stringify([...all, a]))
}

// 기록 하나를 지운다. 판마다 저장 시각(at)이 달라 그것으로 고른다
export function removeAttempt(a: Attempt) {
  const all = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Attempt[]
  localStorage.setItem(KEY, JSON.stringify(all.filter((x) => !(x.game === a.game && x.at === a.at))))
}
