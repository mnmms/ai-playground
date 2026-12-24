// 도형 카드에 들어가는 도형 3가지. 녹화 화면처럼 네모 칸을 쌓은 납작한 도형이다.
// SVG 대신 CSS 격자 칸으로 그린다 (사용자: "SVG는 너무 별로다", 2026-12-24). [CSS: grid]
// 쐐기 두 개(id 2)는 녹화에서 칸이 아닌 매끈한 삼각형이라 clip-path로 자른다. [CSS: clip-path]
// '#'은 칠한 칸, '.'은 빈 칸. 도형을 바꾸려면 이 글자 그림만 고친다.
const MASKS = [
  ['...#...', '..###..', '..###..', '.#####.', '#######'], // 계단 탑
  ['###....', '###....', '###....', '....###', '....###', '....###'], // 대각선 두 네모
]

export function Shape({ id, size = 110 }: { id: number; size?: number }) {
  if (id === 2) return <div className="shape wedge" aria-hidden style={{ width: size * 0.9, height: size }}><i /><i /></div>
  const rows = MASKS[id]
  const cols = rows[0].length
  return (
    <div
      className="shape"
      aria-hidden
      // 칸 크기는 도형 전체 너비(size)를 칸 수로 나눠 정한다. 결과 화면에서는 작게 쓴다. [CSS: 사용자 정의 속성]
      style={{ gridTemplateColumns: `repeat(${cols}, ${size / cols}px)`, gridAutoRows: `${size / cols}px` }}
    >
      {rows.join('').split('').map((c, i) => <i key={i} className={c === '#' ? 'on' : ''} />)}
    </div>
  )
}
