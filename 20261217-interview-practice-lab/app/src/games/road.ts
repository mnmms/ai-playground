// 길 만들기의 계산: 탈것은 곧게 가다가 울타리를 만나면 90도로 꺾인다. 모든 탈것이 같은 색 손님에게 닿게 울타리를 놓는다.
// 화면과 떼어 둔 이유: 길 따라가기 · 정답 판정 · 가장 적은 울타리 찾기를 따로 테스트한다. [JS]

export type Fence = 0 | 1 | 2 // 0 없음, 1 = ╱, 2 = ╲
export type Port = { x: number; y: number; d: number } // 칸 (x, y)와 방향 d (0 오른쪽, 1 아래, 2 왼쪽, 3 위)
export type Puzzle = { size: number; cars: { start: Port; goal: Port }[]; best: Fence[] } // start = 들어오는 칸과 방향, goal = 나가는 칸과 방향
const DX = [1, 0, -1, 0]
const DY = [0, 1, 0, -1]
// 울타리에 부딪혔을 때 바뀌는 방향. ╱: 오른쪽 ↔ 위, 아래 ↔ 왼쪽 / ╲: 오른쪽 ↔ 아래, 왼쪽 ↔ 위
const TURN: Record<1 | 2, number[]> = { 1: [3, 2, 1, 0], 2: [1, 0, 3, 2] }

// 들어온 자리에서 판 밖으로 나갈 때까지 따라가, 마지막 칸과 나가는 방향을 돌려준다
export function trace(size: number, fences: Fence[], start: Port): Port {
  let { x, y, d } = start
  for (let step = 0; step < size * size * 4; step++) {
    const f = fences[y * size + x]
    if (f) d = TURN[f][d]
    const nx = x + DX[d]
    const ny = y + DY[d]
    if (nx < 0 || ny < 0 || nx >= size || ny >= size) return { x, y, d }
    ;[x, y] = [nx, ny]
  }
  return { x: -1, y: -1, d: -1 } // 안에서 맴도는 경우 (밖에서 들어온 길에서는 생기지 않지만 멈춤 장치로 둔다)
}
const samePort = (a: Port, b: Port) => a.x === b.x && a.y === b.y && a.d === b.d
export const solved = (p: Pick<Puzzle, 'size' | 'cars'>, fences: Fence[]) => p.cars.every((c) => samePort(trace(p.size, fences, c.start), c.goal))
export const countOf = (fences: Fence[]) => fences.filter(Boolean).length
// 판 바깥 테두리에서 그 자리가 어디인지 (탈것 · 손님을 그릴 칸). 들어오는 자리는 한 칸 뒤, 나가는 자리는 한 칸 앞
export const outside = (port: Port, entering: boolean) => ({ x: port.x + (entering ? -DX[port.d] : DX[port.d]), y: port.y + (entering ? -DY[port.d] : DY[port.d]) })

// 울타리를 0개, 1개, 2개 … 순서로 모든 자리에 놓아 보며 처음 풀리는 배치를 찾는다 (가장 적은 개수)
export function fewest(p: Pick<Puzzle, 'size' | 'cars'>, max: number): Fence[] | null {
  const cells = p.size * p.size
  const fences: Fence[] = Array(cells).fill(0)
  const place = (from: number, left: number): boolean => {
    if (left === 0) return solved(p, fences)
    for (let c = from; c < cells; c++) {
      for (const f of [1, 2] as const) {
        fences[c] = f
        if (place(c + 1, left - 1)) return true
      }
      fences[c] = 0
    }
    return false
  }
  for (let k = 0; k <= max; k++) if (place(0, k)) return [...fences]
  return null
}

// 문제 번호(0부터)에 따른 크기 · 탈것 수 · 만들 때 놓는 울타리 수
export const levelOf = (i: number) => [{ size: 5, cars: 1, fences: 1 }, { size: 5, cars: 1, fences: 2 }, { size: 6, cars: 2, fences: 2 }, { size: 6, cars: 2, fences: 3 }][Math.min(i, 3)]

// 만드는 방법: 울타리를 아무렇게나 놓고 탈것을 보내 본 뒤, 나온 자리에 손님을 세운다. 그러면 답이 있는 문제가 된다
export function makePuzzle(i: number, rng: () => number = Math.random): Puzzle {
  const { size, cars: carCount, fences: fenceCount } = levelOf(i)
  const pick = (n: number) => Math.floor(rng() * n)
  for (;;) {
    const fences: Fence[] = Array(size * size).fill(0)
    while (countOf(fences) < fenceCount) fences[pick(size * size)] = (1 + pick(2)) as Fence
    const cars = Array.from({ length: carCount }, () => {
      const d = pick(4)
      const k = pick(size)
      const start: Port = d === 0 ? { x: 0, y: k, d } : d === 1 ? { x: k, y: 0, d } : d === 2 ? { x: size - 1, y: k, d } : { x: k, y: size - 1, d }
      return { start, goal: trace(size, fences, start) }
    })
    const empty: Fence[] = Array(size * size).fill(0)
    // 울타리 없이도 닿는 탈것이 있거나, 탈것 · 손님의 자리가 서로 겹치면 다시 만든다
    if (cars.some((c) => samePort(trace(size, empty, c.start), c.goal))) continue
    const spots = cars.flatMap((c) => [outside(c.start, true), outside(c.goal, false)]).map((o) => `${o.x},${o.y}`)
    if (new Set(spots).size !== spots.length) continue
    return { size, cars, best: fewest({ size, cars }, fenceCount)! }
  }
}
