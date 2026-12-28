// 약속 맞추기의 문제 만들기. 사람마다 고른 것을 차례로 보고, 모두가 고른 것(라운드 4는 아무도 타지 않은 버스)을 답한다.
// 화면과 떼어 둔 이유: 답이 하나뿐인지 따로 테스트한다. [JS]

export type Round = 1 | 2 | 3 | 4
export type Question = { round: Round; people: { name: string; items: string[] }[]; options: string[]; answer: string }
export const ROUNDS: Round[] = [1, 2, 3, 4]
export const PER_ROUND = 3 // 라운드마다 문제 수. 뒤로 갈수록 사람이 한 명씩 는다

export const TOPIC: Record<Round, string> = { 1: '요일', 2: '장소', 3: '메뉴', 4: '버스' }
const NAMES = ['가람', '나래', '다온', '라온', '마루', '보람']
const POOL: Record<1 | 2 | 3, string[]> = {
  1: ['월', '화', '수', '목', '금', '토', '일'],
  2: ['도서관', '공원', '서점', '영화관', '체육관', '미술관', '시장', '놀이터'],
  3: ['김밥', '국수', '카레', '만두', '비빔밥', '떡볶이', '샌드위치', '피자'],
}

// rng를 받는 이유: 테스트에서 같은 문제를 다시 만들 수 있게. level = 그 라운드의 몇 번째 문제인지(0부터)
export function makeQuestion(round: Round, level: number, rng: () => number = Math.random): Question {
  const shuffled = <T,>(list: T[]) => {
    const a = [...list]
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1))
      ;[a[k], a[j]] = [a[j], a[k]]
    }
    return a
  }
  const names = shuffled(NAMES)

  if (round === 4) {
    // 사람마다 탄 버스 번호 하나. 보기에는 탄 번호 전부 + 아무도 타지 않은 번호 하나
    const numbers = new Set<string>()
    while (numbers.size < 4 + level + 1) numbers.add(String(2 + Math.floor(rng() * 498)))
    const [answer, ...taken] = [...numbers]
    return { round, people: taken.map((n, i) => ({ name: names[i % names.length], items: [n] })), options: shuffled([...numbers]), answer }
  }

  const [answer, ...others] = shuffled(POOL[round])
  const count = 2 + level // 사람 수
  const per = level === 0 ? 3 : 4 // 한 사람이 고른 개수
  // 답이 아닌 것은 번갈아 한 사람씩에게서 빼서, 모두가 고른 것이 답 하나뿐이게 한다
  const people = Array.from({ length: count }, (_, who) => ({
    name: names[who],
    items: shuffled([answer, ...shuffled(others.filter((_, j) => j % count !== who)).slice(0, per - 1)]),
  }))
  return { round, people, options: shuffled([answer, ...others.slice(0, 5)]), answer }
}
