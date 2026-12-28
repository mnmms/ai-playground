import { useEffect, useRef, useState } from 'react'
import { type Board, expectedOf, makeBoard } from './tap'
import { saveAttempt } from './history'

type Round = 1 | 2
const ROUND_S: Record<Round, number> = { 1: 60, 2: 120 } // 라운드 제한 시간(초)
const WAIT_MS = [1000, 3000] // 라운드 1: 숫자가 켜지기까지 기다리는 시간의 범위 (예측하지 못하게 매번 다름)
const READY_MS = 1000 // 라운드 2: 숫자판이 섞여 나오기 전 준비 시간
const SHOW_MS = 700 // 성공 · 실패를 보여 주는 시간
const ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 9]
type Done = { round: Round; ok: boolean; ms: number | null; board?: Board; note: string }

// 시작 창 → (라운드 설명 → 플레이) × 2 → 완료 창 → 결과. 버튼을 눌러야 시작한다
export function Tap({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<'start' | 'intro' | 'play' | 'done' | 'result'>('start')
  const [round, setRound] = useState<Round>(1)
  const [done, setDone] = useState<Done[]>([])

  if (step === 'start') {
    return (
      <section className="panel modal">
        <div className="icon" />
        <h2>숫자 누르기<br />실전을 시작할게요.</h2>
        <p>총 2개의 라운드입니다. 라운드 1은 1분, 라운드 2는 2분이고<br />시간 안에 풀 수 있는 만큼 풉니다.</p>
        <button className="btn" onClick={() => setStep('intro')}>실전 시작하기</button>
      </section>
    )
  }
  if (step === 'intro') {
    return (
      <section className="panel intro">
        <header>숫자 누르기<b>라운드 {round}</b></header>
        <div className="body">
          {/* 예시 숫자판. 라운드 1은 켜진 숫자 하나, 라운드 2는 규칙과 눌러야 할 순서를 같이 보여 준다 */}
          <div className="ex tap-ex">
            {round === 1 ? <Pad layout={ORDER} active={6} small /> : (
              <>
                <Rules board={EXAMPLE} />
                <Pad layout={EXAMPLE.layout} small />
                <div className="sum"><span>누르는 순서</span><b>{expectedOf(EXAMPLE).join(' ')}</b></div>
              </>
            )}
          </div>
          {round === 1 ? (
            <ol>
              <li>"준비"가 보이는 동안 기다립니다. 기다리는 시간은 매번 다릅니다.</li>
              <li>숫자 하나가 진하게 켜지면 그 숫자를 최대한 빨리 누릅니다.</li>
              <li>켜지기 전에 누르거나 다른 숫자를 누르면 실패입니다.</li>
            </ol>
          ) : (
            <ol>
              <li>숫자판이 섞여 나오면 1부터 9까지 순서대로 누릅니다.</li>
              <li>"두 번 누르기"에 적힌 숫자는 차례가 왔을 때 두 번 누릅니다.</li>
              <li>"건너뛰기"에 적힌 숫자는 누르지 않고 다음 숫자로 넘어갑니다.</li>
              <li>순서가 틀리면 그 문제는 실패이고 다음 문제로 넘어갑니다.</li>
            </ol>
          )}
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
          const all = [...done, ...list]
          setDone(all)
          if (round === 1) return (setRound(2), setStep('intro'))
          setStep('done')
          const items = all.map((d) => ({ kind: `r${d.round}`, ok: d.ok, ms: d.ms }))
          saveAttempt({ game: 'tap', at: new Date().toISOString(), correct: items.filter((x) => x.ok).length, total: items.length, items })
        }}
      />
    )
  }
  if (step === 'done') {
    return (
      <section className="panel modal center">
        <div className="icon" />
        <h2>수고하셨어요!</h2>
        <p>숫자 누르기 과제를<br />완료했어요.</p>
        <button className="btn ok" aria-label="결과 보기" onClick={() => setStep('result')}>✓</button>
      </section>
    )
  }
  return <Result done={done} onExit={onExit} onRetry={() => (setDone([]), setRound(1), setStep('intro'))} />
}

const EXAMPLE: Board = { layout: [3, 9, 7, 8, 6, 2, 5, 1, 4], twice: [4], skip: [6] }

// 3×3 숫자판. active = 켜진 숫자, faded = 준비 중이라 흐리게 [CSS: grid]
function Pad({ layout, active, faded, small, onPress }: { layout: number[]; active?: number | null; faded?: boolean; small?: boolean; onPress?: (n: number) => void }) {
  return (
    <div className={`pad ${small ? 'small' : ''} ${faded ? 'faded' : ''}`}>
      {layout.map((n) => <button key={n} className={active === n ? 'on' : ''} disabled={!onPress} onClick={() => onPress?.(n)}>{n}</button>)}
    </div>
  )
}
function Rules({ board }: { board: Board }) {
  return (
    <div className="rules">
      <span>두 번 누르기 {board.twice.map((n) => <b key={n}>{n}</b>)}</span>
      <span>건너뛰기 {board.skip.map((n) => <b key={n}>{n}</b>)}</span>
    </div>
  )
}

function Play({ round, onDone }: { round: Round; onDone: (list: Done[]) => void }) {
  const [left, setLeft] = useState(ROUND_S[round])
  const [phase, setPhase] = useState<'ready' | 'go' | 'ok' | 'fail'>('ready')
  const [active, setActive] = useState<number | null>(null) // 라운드 1: 켜진 숫자
  const [board, setBoard] = useState(makeBoard) // 라운드 2: 지금 숫자판
  const [count, setCount] = useState(0) // 라운드 2: 지금까지 맞게 누른 횟수
  const log = useRef<Done[]>([])
  const shownAt = useRef(0)

  useEffect(() => {
    const tick = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(tick)
  }, [])
  useEffect(() => {
    if (left <= 0) onDone(log.current)
    // onDone은 부모가 매번 새로 만들지만 0초가 된 순간 한 번만 부르면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  // 단계가 바뀔 때마다 다음 단계로 가는 타이머를 건다: 준비 → 시작, 성공 · 실패 → 다음 문제의 준비 [Web API: setTimeout]
  useEffect(() => {
    if (phase === 'go') return
    const start = () => {
      if (round === 1) setActive(1 + Math.floor(Math.random() * 9))
      else (setBoard(makeBoard()), setCount(0))
      shownAt.current = performance.now()
      setPhase('go')
    }
    const wait = phase !== 'ready' ? SHOW_MS : round === 1 ? WAIT_MS[0] + Math.random() * (WAIT_MS[1] - WAIT_MS[0]) : READY_MS
    const t = setTimeout(phase === 'ready' ? start : () => (setActive(null), setPhase('ready')), wait)
    return () => clearTimeout(t)
  }, [phase, round])

  const finish = (ok: boolean, note: string) => {
    log.current.push({ round, ok, ms: ok ? Math.round(performance.now() - shownAt.current) : null, board: round === 2 ? board : undefined, note })
    setPhase(ok ? 'ok' : 'fail')
  }
  const press = (n: number) => {
    if (phase === 'ok' || phase === 'fail') return
    if (round === 1) return phase === 'ready' ? finish(false, '켜지기 전에 누름') : finish(n === active, n === active ? '' : `${active} 대신 ${n}`)
    if (phase === 'ready') return
    const expected = expectedOf(board)
    if (n !== expected[count]) return finish(false, `${count + 1}번째에 ${expected[count]} 대신 ${n}`)
    if (count + 1 === expected.length) return finish(true, '')
    setCount(count + 1)
  }

  const title = phase === 'ok' ? '성공' : phase === 'fail' ? '실패' : phase === 'ready' ? '준비' : round === 1 ? '켜진 숫자를 누르세요!' : '1부터 9까지 순서대로 누르세요!'
  const time = `${String(Math.floor(Math.max(0, left) / 60)).padStart(2, '0')}:${String(Math.max(0, left) % 60).padStart(2, '0')}`
  return (
    <section className="panel play">
      <header>
        <span className="num">{log.current.length + (phase === 'ok' || phase === 'fail' ? 0 : 1)}</span>
        <span className="say">{round === 1 ? '신호가 나오면 켜진 숫자를 최대한 빠르게 눌러 주세요.' : '신호가 나오면 규칙에 맞게 1부터 9까지 최대한 빠르게 눌러 주세요.'}</span>
        <span className={`timer ${left <= 10 ? 'low' : ''}`}>{time}</span>
      </header>
      <div className="bar"><i style={{ width: `${(1 - left / ROUND_S[round]) * 100}%` }} /></div>
      <div className="tap">
        <h2 className={phase}>{title}</h2>
        {/* 라운드 2의 규칙은 준비 단계부터 보여 주어 미리 읽게 한다. 숫자 위치는 시작할 때 섞인다 */}
        {round === 2 && <Rules board={board} />}
        <Pad layout={round === 1 || phase === 'ready' ? ORDER : board.layout} active={phase === 'ready' ? null : active} faded={phase === 'ready'} onPress={press} />
        {round === 2 && <div className="dots">{expectedOf(board).map((_, i) => <i key={i} className={phase !== 'ready' && i < (phase === 'ok' ? 99 : count) ? 'on' : ''} />)}</div>}
      </div>
    </section>
  )
}

function Result({ done, onRetry, onExit }: { done: Done[]; onRetry: () => void; onExit: () => void }) {
  return (
    <section className="panel result">
      <h2>결과</h2>
      {([1, 2] as Round[]).map((round) => {
        const list = done.filter((d) => d.round === round)
        const times = list.flatMap((d) => (d.ms === null ? [] : [d.ms]))
        const avg = times.length ? times.reduce((s, v) => s + v, 0) / times.length / 1000 : null
        return (
          <div key={round} className="result">
            <h3>라운드 {round} · {list.filter((d) => d.ok).length} / {list.length}{avg !== null && ` · 성공 평균 ${avg.toFixed(2)}초`}</h3>
            {/* 문제를 푼 순서대로. 라운드 2는 규칙과 눌러야 했던 순서를 같이 보여 준다 */}
            <div className="strip">
              {list.map((d, i) => (
                <div key={i} className={`cell wide ${d.ok ? 'ok' : 'bad'}`}>
                  <small>{i + 1}{d.board && ` · 두 번 ${d.board.twice.join(' ')} · 건너뛰기 ${d.board.skip.join(' ')}`}</small>
                  {d.board && <b>{expectedOf(d.board).join(' ')}</b>}
                  <em>{d.ok ? `${((d.ms ?? 0) / 1000).toFixed(2)}초` : d.note}</em>
                </div>
              ))}
            </div>
          </div>
        )
      })}
      <div className="row">
        <button className="btn ghost" onClick={onExit}>목록</button>
        <button className="btn" onClick={onRetry}>다시 하기</button>
      </div>
    </section>
  )
}
