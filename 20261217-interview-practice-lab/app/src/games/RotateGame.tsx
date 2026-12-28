import { useEffect, useRef, useState } from 'react'
import { GRID, MAX_MOVES, OPS, type Op, type Pose, START, apply, cssOf, makePattern, makeTarget, run, same, shortest } from './rotate'
import { saveAttempt } from './history'

const ROUND_S = 180 // 라운드 하나의 제한 시간(초). 그 안에 풀 수 있는 만큼 푼다
const CLICKS = 20 // 문제 하나에서 누를 수 있는 횟수 (조작 · 지우기 모두 한 번으로 센다)
const LETTERS = ['F', 'G', 'J', 'P', 'R', 'Q', '7', 'e', 'a', 'h'] // 돌리거나 뒤집으면 다르게 보이는 글자만
const OP: Record<Op, [string, string]> = { left: ['↺', '왼쪽 45° 돌리기'], right: ['↻', '오른쪽 45° 돌리기'], flipH: ['⇆', '좌우 뒤집기'], flipV: ['⇅', '위아래 뒤집기'] }

type Subject = string | boolean[] // 라운드 1은 글자, 라운드 2는 4×4 무늬
type Solved = { round: 1 | 2; subject: Subject; target: Pose; moves: Op[]; ok: boolean; ms: number }

// 시작 창 → 라운드 설명 → 플레이 → (라운드 2도 같음) → 완료 창 → 결과. 버튼을 눌러야 시작한다
export function Rotate({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<'start' | 'intro' | 'play' | 'done' | 'result'>('start')
  const [round, setRound] = useState<1 | 2>(1)
  const [solved, setSolved] = useState<Solved[]>([])

  if (step === 'start') {
    return (
      <section className="panel modal">
        <div className="icon" />
        <h2>도형 돌리기<br />실전을 시작할게요.</h2>
        <p>총 2개의 라운드이고, 라운드마다 제한시간은 3분입니다.<br />시간 안에 풀 수 있는 만큼 풉니다.</p>
        <button className="btn" onClick={() => setStep('intro')}>실전 시작하기</button>
      </section>
    )
  }
  if (step === 'intro') {
    return (
      <section className="panel intro">
        <header>도형 돌리기<b>라운드 {round}</b></header>
        <div className="body">
          {/* 조작 네 가지가 모양을 어떻게 바꾸는지 같은 글자로 보여 준다. 실제 화면과 같은 Figure · apply를 써서 어긋나지 않는다 */}
          <div className="ex">
            {OPS.map((op) => (
              <div key={op}>
                <Figure small subject="F" pose={START} /><em>{OP[op][0]}</em><Figure small subject="F" pose={apply(START, op)} /><span>{OP[op][1]}</span>
              </div>
            ))}
            <div className="sum"><Figure small subject="F" pose={START} /><em>↻ ↻ ⇆</em><Figure small subject="F" pose={run(['right', 'right', 'flipH'])} /><span>세 번 쌓은 예</span></div>
          </div>
          <ol>
            <li>왼쪽 {round === 1 ? '글자' : '무늬'}를 오른쪽 목표 모양과 같게 만듭니다.</li>
            <li>돌리기 두 가지와 뒤집기 두 가지를 눌러 순서대로 쌓습니다. 한 문제에 최대 {MAX_MOVES}번까지 쌓을 수 있습니다.</li>
            <li>누를 수 있는 횟수는 문제마다 {CLICKS}번이고, 지우기도 한 번으로 셉니다.</li>
            <li>적은 횟수로 만들수록 좋습니다. 다 쌓았으면 답안 제출을 누릅니다.</li>
          </ol>
        </div>
        <footer><button className="btn" onClick={() => setStep('play')}>라운드 {round} 시작하기</button></footer>
      </section>
    )
  }
  if (step === 'play') {
    return (
      <Play
        key={round}
        round={round}
        onDone={(list) => {
          const all = [...solved, ...list]
          setSolved(all)
          if (round === 1) return (setRound(2), setStep('intro'))
          setStep('done')
          const items = all.map((s) => ({ kind: `r${s.round}`, ok: s.ok, ms: s.ms }))
          saveAttempt({ game: 'rotate', at: new Date().toISOString(), correct: items.filter((x) => x.ok).length, total: items.length, items })
        }}
      />
    )
  }
  if (step === 'done') {
    return (
      <section className="panel modal center">
        <div className="icon" />
        <h2>수고하셨어요!</h2>
        <p>도형 돌리기 과제를<br />완료했어요.</p>
        <button className="btn ok" aria-label="결과 보기" onClick={() => setStep('result')}>✓</button>
      </section>
    )
  }
  return <Result solved={solved} onExit={onExit} onRetry={() => (setSolved([]), setRound(1), setStep('intro'))} />
}

// 글자나 무늬를 놓인 상태대로 그린다. 돌리고 뒤집는 것은 CSS에 맡긴다 [CSS: transform]
function Figure({ subject, pose, small }: { subject: Subject; pose: Pose; small?: boolean }) {
  return (
    <div className={`figure ${small ? 'small' : ''}`}>
      <div style={{ transform: cssOf(pose) }}>
        {typeof subject === 'string' ? <b>{subject}</b> : <div className="pattern" style={{ gridTemplateColumns: `repeat(${GRID}, 1fr)` }}>{subject.map((on, i) => <i key={i} className={on ? 'on' : ''} />)}</div>}
      </div>
    </div>
  )
}

const makeProblem = (round: 1 | 2) => ({ subject: (round === 1 ? LETTERS[Math.floor(Math.random() * LETTERS.length)] : makePattern()) as Subject, target: makeTarget() })

function Play({ round, onDone }: { round: 1 | 2; onDone: (list: Solved[]) => void }) {
  const [left, setLeft] = useState(ROUND_S)
  const [problem, setProblem] = useState(() => makeProblem(round))
  const [moves, setMoves] = useState<Op[]>([])
  const [clicks, setClicks] = useState(CLICKS)
  const log = useRef<Solved[]>([])
  const startedAt = useRef(performance.now())

  // 라운드 시계. 1초마다 줄이고 0이 되면 지금까지 제출한 문제만 넘긴다 [React: useEffect, Web API: setInterval]
  useEffect(() => {
    const tick = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(tick)
  }, [])
  useEffect(() => {
    if (left <= 0) onDone(log.current)
    // onDone은 부모가 매번 새로 만들지만 0초가 된 순간 한 번만 부르면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  // 누를 때마다 남은 횟수를 하나 쓴다. 다 쓰면 제출만 할 수 있다
  const press = (change: (m: Op[]) => Op[]) => {
    if (clicks === 0) return
    setClicks(clicks - 1)
    setMoves(change)
  }
  const submit = () => {
    log.current.push({ round, ...problem, moves, ok: same(run(moves), problem.target), ms: Math.round(performance.now() - startedAt.current) })
    setProblem(makeProblem(round))
    setMoves([])
    setClicks(CLICKS)
    startedAt.current = performance.now()
  }

  const time = `${String(Math.floor(Math.max(0, left) / 60)).padStart(2, '0')}:${String(Math.max(0, left) % 60).padStart(2, '0')}`
  return (
    <section className="panel play">
      <header>
        <span className="num">{log.current.length + 1}</span>
        <span className="say">왼쪽 모양을 목표 모양과 같게 만들어 주세요.</span>
        <span className={`timer ${left <= 10 ? 'low' : ''}`}>{time}</span>
      </header>
      <div className="bar"><i style={{ width: `${(1 - left / ROUND_S) * 100}%` }} /></div>
      <div className="rotate">
        <div className="pair">
          <div><Figure subject={problem.subject} pose={START} /><span>처음</span></div>
          <em>→</em>
          <div className="goal"><Figure subject={problem.subject} pose={problem.target} /><span>목표</span></div>
        </div>
        <div className="side">
          <div className="ops">
            {OPS.map((op) => (
              <button key={op} disabled={clicks === 0 || moves.length >= MAX_MOVES} onClick={() => press((m) => [...m, op])}><b>{OP[op][0]}</b>{OP[op][1]}</button>
            ))}
          </div>
          <div className="tray">
            {/* 쌓은 조작을 순서대로. 빈 칸은 번호로 남겨 몇 번까지 되는지 보이게 한다 */}
            <div className="slots">{Array.from({ length: MAX_MOVES }, (_, i) => <i key={i} className={moves[i] ? 'on' : ''}>{moves[i] ? OP[moves[i]][0] : i + 1}</i>)}</div>
            <div className="tools">
              <small>남은 횟수</small><b>{clicks}</b>
              <button disabled={clicks === 0 || moves.length === 0} onClick={() => press((m) => m.slice(0, -1))}>하나 지움</button>
              <button disabled={clicks === 0 || moves.length === 0} onClick={() => press(() => [])}>모두 지움</button>
            </div>
          </div>
        </div>
      </div>
      <footer className="submit"><button className="btn" onClick={submit}>답안 제출</button></footer>
    </section>
  )
}

const glyphs = (ops: Op[]) => (ops.length ? ops.map((o) => OP[o][0]).join(' ') : '없음')

function Result({ solved, onRetry, onExit }: { solved: Solved[]; onRetry: () => void; onExit: () => void }) {
  return (
    <section className="panel result">
      <h2>결과</h2>
      <h3>맞힘 {solved.filter((s) => s.ok).length} / {solved.length}</h3>
      {solved.length === 0 && <p className="none">제출한 문제가 없어요.</p>}
      {/* 문제마다 처음 → 목표 → 내가 만든 모양을 나란히 놓고, 가장 짧은 방법을 같이 보여 준다 */}
      <div className="trials rot">
        {solved.map((s, i) => {
          const best = shortest(s.target)
          return (
            <div key={i} className="trial">
              <figure><Figure small subject={s.subject} pose={START} /><figcaption>처음</figcaption></figure>
              <figure><Figure small subject={s.subject} pose={s.target} /><figcaption>목표</figcaption></figure>
              <figure><Figure small subject={s.subject} pose={run(s.moves)} /><figcaption>내 모양</figcaption></figure>
              <div>
                <small>{i + 1} · 라운드 {s.round}</small>
                <p className={s.ok ? 'ok' : 'bad'}><b>내 답</b><em>{glyphs(s.moves)} · {s.ok ? `${s.moves.length}번` : '목표와 다름'}</em></p>
                <p><b>가장 짧게</b><em>{glyphs(best)} · {best.length}번</em></p>
              </div>
            </div>
          )
        })}
      </div>
      <div className="row">
        <button className="btn ghost" onClick={onExit}>목록</button>
        <button className="btn" onClick={onRetry}>다시 하기</button>
      </div>
    </section>
  )
}
