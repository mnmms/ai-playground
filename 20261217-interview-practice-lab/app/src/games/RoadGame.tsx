import { useEffect, useRef, useState } from 'react'
import { type Fence, type Puzzle, countOf, makePuzzle, outside, solved } from './road'
import { saveAttempt } from './history'

const ROUND_S = 180 // 제한 시간(초). 그 안에 풀 수 있는 만큼 푼다
const COLORS = ['#f08a24', '#6b74c4'] // 탈것과 손님을 잇는 색 (첫째 · 둘째)
const ARROW = ['▶', '▼', '◀', '▲'] // 탈것이 가는 방향
const SIGN = ['', '╱', '╲']
type Solved = { puzzle: Puzzle; fences: Fence[]; clicks: number; ok: boolean; ms: number }
const EXAMPLE: Puzzle = { size: 3, cars: [{ start: { x: 0, y: 1, d: 0 }, goal: { x: 1, y: 0, d: 3 } }], best: [0, 0, 0, 0, 1, 0, 0, 0, 0] }

// 시작 창 → 설명 → 플레이 → 완료 창 → 결과. 버튼을 눌러야 시작한다
export function Road({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<'start' | 'intro' | 'play' | 'done' | 'result'>('start')
  const [list, setList] = useState<Solved[]>([])

  if (step === 'start') {
    return (
      <section className="panel modal">
        <div className="icon" />
        <h2>길 만들기<br />실전을 시작할게요.</h2>
        <p>제한시간은 3분입니다.<br />시간 안에 풀 수 있는 만큼 풉니다.</p>
        <button className="btn" onClick={() => setStep('intro')}>실전 시작하기</button>
      </section>
    )
  }
  if (step === 'intro') {
    return (
      <section className="panel intro">
        <header>길 만들기</header>
        <div className="body">
          {/* 예시: 울타리가 없을 때와 하나 놓았을 때. 같은 Board를 써서 실제 화면과 어긋나지 않는다 */}
          <div className="ex road-ex">
            <div><Board puzzle={EXAMPLE} fences={Array(9).fill(0)} small /><span>울타리가 없으면 곧게 지나가 손님에게 닿지 않음</span></div>
            <div className="sum"><Board puzzle={EXAMPLE} fences={EXAMPLE.best} small /><span>울타리에서 꺾여 손님에게 닿음</span></div>
          </div>
          <ol>
            <li>화살표(탈것)는 화살표 방향으로 곧게 갑니다. 동그라미(손님)는 같은 색 탈것을 기다립니다.</li>
            <li>칸을 누르면 울타리가 놓입니다. 한 번 누르면 ╱, 또 누르면 ╲, 또 누르면 없어집니다.</li>
            <li>탈것은 울타리를 만나면 90도로 꺾입니다. 모든 탈것이 같은 색 손님에게 닿게 만듭니다.</li>
            <li>울타리 개수와 누른 횟수가 적을수록 좋습니다. 다 놓았으면 답안 제출을 누릅니다.</li>
          </ol>
        </div>
        <footer><button className="btn" onClick={() => setStep('play')}>시작하기</button></footer>
      </section>
    )
  }
  if (step === 'play') {
    return (
      <Play
        onDone={(done) => {
          setList(done)
          setStep('done')
          const items = done.map((s) => ({ kind: `cars${s.puzzle.cars.length}`, ok: s.ok, ms: s.ms }))
          saveAttempt({ game: 'road', at: new Date().toISOString(), correct: items.filter((x) => x.ok).length, total: items.length, items })
        }}
      />
    )
  }
  if (step === 'done') {
    return (
      <section className="panel modal center">
        <div className="icon" />
        <h2>수고하셨어요!</h2>
        <p>길 만들기 과제를<br />완료했어요.</p>
        <button className="btn ok" aria-label="결과 보기" onClick={() => setStep('result')}>✓</button>
      </section>
    )
  }
  return <Result list={list} onExit={onExit} onRetry={() => setStep('intro')} />
}

// 판: 가운데가 울타리를 놓는 칸, 바깥 테두리 한 줄이 탈것 · 손님 자리 [CSS: grid]
function Board({ puzzle, fences, small, onCell }: { puzzle: Puzzle; fences: Fence[]; small?: boolean; onCell?: (cell: number) => void }) {
  const { size, cars } = puzzle
  const edge = new Map<string, { color: string; mark: string }>()
  cars.forEach((car, i) => {
    const from = outside(car.start, true)
    const to = outside(car.goal, false)
    edge.set(`${from.x},${from.y}`, { color: COLORS[i], mark: ARROW[car.start.d] })
    edge.set(`${to.x},${to.y}`, { color: COLORS[i], mark: '●' })
  })
  const cells = []
  for (let y = -1; y <= size; y++) {
    for (let x = -1; x <= size; x++) {
      const inside = x >= 0 && y >= 0 && x < size && y < size
      const e = edge.get(`${x},${y}`)
      cells.push(
        inside
          ? <button key={`${x},${y}`} disabled={!onCell} onClick={() => onCell?.(y * size + x)}>{SIGN[fences[y * size + x]]}</button>
          : <i key={`${x},${y}`} style={{ color: e?.color }}>{e?.mark}</i>,
      )
    }
  }
  return <div className={`board ${small ? 'small' : ''}`} style={{ gridTemplateColumns: `repeat(${size + 2}, auto)` }}>{cells}</div>
}

function Play({ onDone }: { onDone: (list: Solved[]) => void }) {
  const [left, setLeft] = useState(ROUND_S)
  const [puzzle, setPuzzle] = useState(() => makePuzzle(0))
  const [fences, setFences] = useState<Fence[]>(() => Array(25).fill(0))
  const [clicks, setClicks] = useState(0)
  const log = useRef<Solved[]>([])
  const startedAt = useRef(performance.now())

  // 라운드 시계. 0이 되면 제출한 문제만 넘긴다 [React: useEffect, Web API: setInterval]
  useEffect(() => {
    const tick = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(tick)
  }, [])
  useEffect(() => {
    if (left <= 0) onDone(log.current)
    // onDone은 부모가 매번 새로 만들지만 0초가 된 순간 한 번만 부르면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  // 칸을 누를 때마다 없음 → ╱ → ╲ → 없음으로 돌고, 누른 횟수를 센다
  const cycle = (cell: number) => (setClicks(clicks + 1), setFences(fences.map((f, i) => (i === cell ? (((f + 1) % 3) as Fence) : f))))
  const submit = () => {
    log.current.push({ puzzle, fences, clicks, ok: solved(puzzle, fences), ms: Math.round(performance.now() - startedAt.current) })
    const nextPuzzle = makePuzzle(log.current.length)
    setPuzzle(nextPuzzle)
    setFences(Array(nextPuzzle.size * nextPuzzle.size).fill(0))
    setClicks(0)
    startedAt.current = performance.now()
  }

  const time = `${String(Math.floor(Math.max(0, left) / 60)).padStart(2, '0')}:${String(Math.max(0, left) % 60).padStart(2, '0')}`
  return (
    <section className="panel play">
      <header>
        <span className="num">{log.current.length + 1}</span>
        <span className="say">모든 탈것이 같은 색 손님에게 닿도록 울타리를 놓아 주세요.</span>
        <span className="left">울타리 {countOf(fences)} · 누른 횟수 {clicks}</span>
        <span className={`timer ${left <= 10 ? 'low' : ''}`}>{time}</span>
      </header>
      <div className="bar"><i style={{ width: `${(1 - left / ROUND_S) * 100}%` }} /></div>
      <div className="road"><Board puzzle={puzzle} fences={fences} onCell={cycle} /></div>
      <footer className="submit"><button className="btn" onClick={submit}>답안 제출</button></footer>
    </section>
  )
}

function Result({ list, onRetry, onExit }: { list: Solved[]; onRetry: () => void; onExit: () => void }) {
  return (
    <section className="panel result">
      <h2>결과</h2>
      <h3>맞힘 {list.filter((s) => s.ok).length} / {list.length}</h3>
      {list.length === 0 && <p className="none">제출한 문제가 없어요.</p>}
      {/* 문제마다 내가 놓은 판과 가장 적게 놓는 방법을 나란히 */}
      <div className="trials rot">
        {list.map((s, i) => (
          <div key={i} className="trial">
            <figure><Board small puzzle={s.puzzle} fences={s.fences} /><figcaption>내 답</figcaption></figure>
            <figure><Board small puzzle={s.puzzle} fences={s.puzzle.best} /><figcaption>가장 적게</figcaption></figure>
            <div>
              <small>{i + 1}</small>
              <p className={s.ok ? 'ok' : 'bad'}><b>내 답</b><em>{s.ok ? `울타리 ${countOf(s.fences)}개 · 누른 횟수 ${s.clicks}` : '손님에게 닿지 않음'}</em></p>
              <p><b>가장 적게</b><em>울타리 {countOf(s.puzzle.best)}개</em></p>
            </div>
          </div>
        ))}
      </div>
      <div className="row">
        <button className="btn ghost" onClick={onExit}>목록</button>
        <button className="btn" onClick={onRetry}>다시 하기</button>
      </div>
    </section>
  )
}
