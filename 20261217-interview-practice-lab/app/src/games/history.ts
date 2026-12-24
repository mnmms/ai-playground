// 연습 기록을 브라우저에 저장한다. 서버 없이 같은 브라우저에서만 남는다. [Web API: localStorage]
export type Attempt = { game: string; at: string; correct: number; total: number }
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
