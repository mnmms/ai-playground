// 개수 비교하기의 문제 만들기: 왼쪽 · 오른쪽에 낱말을 흩어 놓고 어느 쪽이 더 많은지 묻는다. [JS]

export type Item = { x: number; y: number; size: number } // 상자 안 위치(0 ~ 100 %)와 글자 크기(px)
export type Trial = { words: [string, string]; left: Item[]; right: Item[]; answer: 'left' | 'right' }
export const TRIALS = 30
const WORDS: [string, string][] = [['봄', '가을'], ['산', '바다'], ['해', '달'], ['종이', '연필'], ['구름', '바람'], ['나무', '돌']]
const SLOTS = 5 // 상자를 5×5 칸으로 나눠 칸마다 낱말 하나까지만 놓는다 (서로 겹치지 않게)

// 문제 번호(0부터)가 커질수록 낱말 수가 늘고(3 → 12개 안팎), 두 쪽의 차이는 1 ~ 2개
export function makeTrial(i: number, rng: () => number = Math.random): Trial {
  const base = 3 + Math.floor(i / 3)
  const more = base + 1 + Math.floor(rng() * 2)
  const answer = rng() < 0.5 ? 'left' : 'right'
  const scatter = (count: number): Item[] => {
    const slots = Array.from({ length: SLOTS * SLOTS }, (_, k) => k)
    for (let k = slots.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1))
      ;[slots[k], slots[j]] = [slots[j], slots[k]]
    }
    // 글자 크기는 개수와 상관없이 제각각 (크기에 속지 않고 개수만 세야 한다)
    return slots.slice(0, count).map((s) => ({ x: ((s % SLOTS) + 0.2 + rng() * 0.3) * (100 / SLOTS), y: (Math.floor(s / SLOTS) + 0.15 + rng() * 0.3) * (100 / SLOTS), size: 13 + Math.floor(rng() * 14) }))
  }
  return { words: WORDS[Math.floor(rng() * WORDS.length)], left: scatter(answer === 'left' ? more : base), right: scatter(answer === 'right' ? more : base), answer }
}
