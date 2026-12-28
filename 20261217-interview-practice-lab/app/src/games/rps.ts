// 가위바위보의 계산: 보이는 손을 이기는 손 찾기. 화면과 떼어 정답 판정만 테스트한다. [JS]

export const HANDS = ['scissors', 'rock', 'paper'] as const
export type Hand = (typeof HANDS)[number]
export type Side = 'me' | 'them' // 누구의 손을 내가 넣는지 (그쪽이 이겨야 한다)
export type Trial = { side: Side; shown: Hand } // shown = 반대쪽이 낸 손

// a가 b를 이기는지: 가위 > 보, 바위 > 가위, 보 > 바위
export const beats = (a: Hand, b: Hand) => (HANDS.indexOf(a) - HANDS.indexOf(b) + 3) % 3 === 1
// 보이는 손을 이기는 손 = 정답
export const answerOf = (t: Trial) => HANDS.find((h) => beats(h, t.shown))!

// 라운드 1은 늘 '나', 라운드 2는 늘 '상대', 라운드 3은 섞어서
export function makeTrial(round: 1 | 2 | 3, rng: () => number = Math.random): Trial {
  const side: Side = round === 1 ? 'me' : round === 2 ? 'them' : rng() < 0.5 ? 'me' : 'them'
  return { side, shown: HANDS[Math.floor(rng() * 3)] }
}
