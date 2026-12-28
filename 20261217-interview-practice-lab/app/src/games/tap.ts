// 숫자 누르기 라운드 2의 계산: 섞인 숫자판과 규칙(두 번 누르기 · 건너뛰기)에서 눌러야 할 순서. [JS]

export type Board = { layout: number[]; twice: number[]; skip: number[] } // layout = 칸 순서대로 놓인 숫자 1 ~ 9

// 눌러야 할 순서: 1부터 9까지, 건너뛸 숫자는 빼고 두 번 누를 숫자는 두 번
export const expectedOf = (b: Board) =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => (b.skip.includes(n) ? [] : b.twice.includes(n) ? [n, n] : [n]))

// rng를 받는 이유: 테스트에서 같은 문제를 다시 만들 수 있게
export function makeBoard(rng: () => number = Math.random): Board {
  const shuffled = (list: number[]) => {
    const a = [...list]
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1))
      ;[a[k], a[j]] = [a[j], a[k]]
    }
    return a
  }
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  const picked = shuffled(numbers)
  const twiceCount = 1 + Math.floor(rng() * 2) // 규칙마다 숫자 1 ~ 2개, 서로 겹치지 않게
  const skipCount = 1 + Math.floor(rng() * 2)
  const byOrder = (a: number, b: number) => a - b
  return { layout: shuffled(numbers), twice: picked.slice(0, twiceCount).sort(byOrder), skip: picked.slice(twiceCount, twiceCount + skipCount).sort(byOrder) }
}
