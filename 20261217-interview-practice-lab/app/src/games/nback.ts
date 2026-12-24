// 도형 순서 기억하기(N-back)의 문제 만들기와 정답 계산.
// 화면과 떼어 둔 이유: 정답 계산이 틀리면 연습 자체가 의미 없어서 이 파일만 따로 테스트한다. [JS]

export type Round = 1 | 2
// none = 다름(둘 다 아님), two = 2번째 전과 같음, three = 3번째 전과 같음
export type Answer = 'none' | 'two' | 'three'

export const SHAPE_COUNT = 3
// 처음 몇 개는 비교할 앞 도형이 없어서 보기만 한다 (라운드 1은 2개, 라운드 2는 3개)
export const leadCount = (round: Round) => (round === 1 ? 2 : 3)

// i번째 도형의 정답. 앞 도형이 모자라면 답할 문항이 아니라서 null.
export function answerOf(seq: number[], i: number, round: Round): Answer | null {
  if (i < leadCount(round)) return null
  if (seq[i] === seq[i - 2]) return 'two'
  if (round === 2 && seq[i] === seq[i - 3]) return 'three'
  return 'none'
}

// 도형 순서를 만든다. rng를 받는 이유: 테스트에서 같은 순서를 다시 만들 수 있게. [JS]
export function makeSequence(round: Round, questions: number, rng: () => number = Math.random): number[] {
  const pick = <T,>(list: T[]) => list[Math.floor(rng() * list.length)]
  const seq: number[] = []
  const lead = leadCount(round)
  for (let i = 0; i < lead + questions; i++) {
    if (i < lead) {
      // 라운드 2의 보기용 도형: 2번째 전과 3번째 전이 같으면 "둘 다 같음"이 되므로 처음부터 다르게 둔다
      seq.push(pick(shapes().filter((s) => !(round === 2 && i >= 1 && s === seq[i - 1]))))
      continue
    }
    const two = seq[i - 2]
    const three = seq[i - 3]
    // 라운드 2에서 2번째 전 = 3번째 전이면 같은 도형을 낼 때 답이 둘이 된다. 그 경우는 '다름'만 낸다.
    const ambiguous = round === 2 && two === three
    const wants: Answer[] = round === 1 ? ['two', 'none', 'none'] : ambiguous ? ['none'] : ['two', 'three', 'none']
    const want = pick(wants)
    if (want === 'two') seq.push(two)
    else if (want === 'three') seq.push(three)
    else seq.push(pick(shapes().filter((s) => s !== two && !(round === 2 && s === three))))
  }
  return seq
}

const shapes = () => Array.from({ length: SHAPE_COUNT }, (_, i) => i)
