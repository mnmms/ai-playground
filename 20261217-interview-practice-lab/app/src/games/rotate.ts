// 도형 돌리기의 계산: 모양의 놓인 상태, 조작 네 가지, 가장 짧은 방법 찾기.
// 화면과 떼어 둔 이유: 정답 판정과 풀이만 따로 테스트한다. [JS]

// 놓인 상태: 먼저 좌우로 뒤집었는지(f), 그다음 시계 방향으로 45도씩 몇 번 돌렸는지(r, 0 ~ 7). 모두 16가지
export type Pose = { r: number; f: boolean }
export const START: Pose = { r: 0, f: false }
export const OPS = ['left', 'right', 'flipH', 'flipV'] as const
export type Op = (typeof OPS)[number]
export const MAX_MOVES = 8

const mod8 = (n: number) => ((n % 8) + 8) % 8
// 지금 보이는 모양에 조작 하나를 더한다. 뒤집으면 돌린 방향이 반대로 바뀐다 (거울에 비친 회전)
export function apply(p: Pose, op: Op): Pose {
  if (op === 'left') return { r: mod8(p.r - 1), f: p.f }
  if (op === 'right') return { r: mod8(p.r + 1), f: p.f }
  if (op === 'flipH') return { r: mod8(-p.r), f: !p.f }
  return { r: mod8(4 - p.r), f: !p.f } // 위아래 뒤집기 = 좌우 뒤집기 + 반 바퀴
}
export const run = (ops: Op[]) => ops.reduce(apply, START)
export const same = (a: Pose, b: Pose) => a.r === b.r && a.f === b.f
// 화면에 그릴 때 쓰는 값. CSS transform은 오른쪽 것부터 적용된다 (뒤집고 → 돌림) [CSS: transform]
export const cssOf = (p: Pose) => `rotate(${p.r * 45}deg) scaleX(${p.f ? -1 : 1})`

// 목표까지 가장 짧은 조작 순서. 상태가 16가지뿐이라 가까운 것부터 모두 훑는다 (너비 우선 탐색)
export function shortest(target: Pose): Op[] {
  const queue: { p: Pose; ops: Op[] }[] = [{ p: START, ops: [] }]
  const seen = new Set(['0false'])
  for (const { p, ops } of queue) {
    if (same(p, target)) return ops
    for (const op of OPS) {
      const next = apply(p, op)
      const key = `${next.r}${next.f}`
      if (!seen.has(key)) (seen.add(key), queue.push({ p: next, ops: [...ops, op] }))
    }
  }
  return [] // 16가지 모두 닿으므로 여기까지 오지 않는다
}

// 목표 상태: 처음 상태를 뺀 15가지 중 하나
export function makeTarget(rng: () => number = Math.random): Pose {
  const n = 1 + Math.floor(rng() * 15)
  return { r: n % 8, f: n >= 8 }
}

// 4×4 무늬(칠한 칸 true). 돌리거나 뒤집어도 같아 보이는 무늬는 답이 여럿이 되므로 버리고 다시 만든다
export const GRID = 4
export function makePattern(rng: () => number = Math.random): boolean[] {
  for (;;) {
    const cells = Array.from({ length: GRID * GRID }, () => rng() < 0.45)
    if (new Set(looksOf(cells)).size === 8) return cells
  }
}
// 무늬를 90도씩 돌린 것 4가지 × 뒤집은 것 2가지 = 8가지 모습
function looksOf(cells: boolean[]): string[] {
  const at = (c: boolean[], x: number, y: number) => c[y * GRID + x]
  const turn = (c: boolean[]) => c.map((_, i) => at(c, Math.floor(i / GRID), GRID - 1 - (i % GRID)))
  const flip = (c: boolean[]) => c.map((_, i) => at(c, GRID - 1 - (i % GRID), Math.floor(i / GRID)))
  const out: boolean[][] = [cells]
  for (let k = 0; k < 3; k++) out.push(turn(out[k]))
  return [...out, ...out.map(flip)].map((c) => c.map(Number).join(''))
}
