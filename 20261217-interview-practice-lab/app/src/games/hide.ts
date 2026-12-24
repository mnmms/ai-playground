// 위치 기억하기의 문제 만들기와 채점.
// 화면과 떼어 둔 이유: 정답 · 점수 계산만 따로 테스트한다. [JS]

export const SIZE = 6 // 격자 한 줄의 칸 수 (칸 번호는 0 ~ 35, 왼쪽 위부터)
export const TRIALS = 20

export type Trial = {
  hidden: number[] // 별이 숨은 칸
  seekers: number[] // 탐지기가 놓인 칸 (물어보는 두 칸 포함)
  asked: [number, number] // 물어보는 두 칸: [주황, 파랑]
}

// 문항 번호(0부터)에 따라 숨는 수와 찾는 수를 늘린다: 4 → 12, 4 → 19
export const countsAt = (i: number) => ({
  hidden: 4 + Math.round((i * 8) / (TRIALS - 1)),
  seekers: 4 + Math.round((i * 15) / (TRIALS - 1)),
})

// 그 칸의 탐지기가 별을 찾았는지 = 별이 숨었던 칸인지
export const found = (t: Trial, cell: number) => t.hidden.includes(cell)

// rng를 받는 이유: 테스트에서 같은 문제를 다시 만들 수 있게. [JS]
export function makeTrial(i: number, rng: () => number = Math.random): Trial {
  const n = countsAt(i)
  const shuffled = (list: number[]) => {
    const a = [...list]
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1))
      ;[a[k], a[j]] = [a[j], a[k]]
    }
    return a
  }
  const cells = shuffled(Array.from({ length: SIZE * SIZE }, (_, c) => c))
  const hidden = cells.slice(0, n.hidden)
  const empty = cells.slice(n.hidden)
  // 물어보는 두 칸은 각각 반반으로 "찾음 / 놓침"이 되게 고른다 (늘 찾음이면 외울 필요가 없으므로)
  const takeAsked = () => (rng() < 0.5 ? hidden : empty)
  const pools = [takeAsked(), takeAsked()]
  const a = pools[0][Math.floor(rng() * pools[0].length)]
  const restB = pools[1].filter((c) => c !== a)
  const b = restB[Math.floor(rng() * restB.length)]
  const others = shuffled(cells.filter((c) => c !== a && c !== b)).slice(0, n.seekers - 2)
  return { hidden, seekers: [a, b, ...others], asked: [a, b] }
}

// 응답 8칸: 0 ~ 3 = 놓쳤다(매우 확실 → 불확실), 4 ~ 7 = 찾았다(불확실 → 매우 확실)
export const saidFound = (v: number) => v >= 4
// 확신도 1(불확실) ~ 4(매우 확실)
export const confidence = (v: number) => (v >= 4 ? v - 3 : 4 - v)
// 점수: 맞으면 +확신도, 틀리면 -확신도 (확신하고 틀리면 가장 크게 깎인다). 무응답은 0점
export const pointsOf = (v: number | null, truth: boolean) => (v === null ? 0 : saidFound(v) === truth ? confidence(v) : -confidence(v))
