import { useEffect, useRef, useState } from 'react'
import { type Item, TRIALS, type Trial, makeTrial } from './count'
import { saveAttempt } from './history'

const SHOW_MS = 1000 // 낱말이 보이는 시간
const LIMIT_MS = 3000 // 문제 하나의 제한 시간 (보이는 시간 포함)
const PICK_MS = 250 // 답한 뒤 고른 쪽이 보이는 시간
type Side = 'left' | 'right'
type Asked = { t: Trial; mine: Side | null; ms: number | null }
const EXAMPLE: Trial = { words: ['산', '바다'], answer: 'right', left: [{ x: 15, y: 20, size: 26 }, { x: 60, y: 55, size: 24 }], right: [{ x: 10, y: 15, size: 13 }, { x: 55, y: 25, size: 14 }, { x: 30, y: 65, size: 13 }] }

// 시작 창 → 설명 → 플레이 → 완료 창 → 결과. 버튼을 눌러야 시작한다
export function Count({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<'start' | 'intro' | 'play' | 'done' | 'result'>('start')
  const [asked, setAsked] = useState<Asked[]>([])

  if (step === 'start') {
    return (
      <section className="panel modal">
        <div className="icon" />
        <h2>개수 비교하기<br />실전을 시작할게요.</h2>
        <p>총 {TRIALS}문제입니다. 낱말은 1초만 보이고,<br />문제 당 제한시간은 3초입니다.</p>
        <button className="btn" onClick={() => setStep('intro')}>실전 시작하기</button>
      </section>
    )
  }
  if (step === 'intro') {
    return (
      <section className="panel intro">
        <header>개수 비교하기</header>
        <div className="body">
          {/* 예시: 글자가 큰 쪽이 아니라 개수가 많은 쪽이 답 */}
          <div className="ex"><div className="count-ex"><Boxes t={EXAMPLE} picked="right" small /></div><div className="sum"><span>왼쪽 2개, 오른쪽 3개 → <b>오른쪽 →</b></span></div></div>
          <ol>
            <li>왼쪽과 오른쪽에 낱말이 여러 개 흩어져 1초 동안 보입니다.</li>
            <li>낱말의 개수가 더 많은 쪽을 고릅니다. 글자 크기나 뜻은 상관없습니다.</li>
            <li>키보드 ← 왼쪽, → 오른쪽으로 답합니다. 상자를 눌러도 됩니다.</li>
            <li>뒤로 갈수록 낱말이 많아집니다.</li>
          </ol>
        </div>
        <footer><button className="btn" onClick={() => setStep('play')}>시작하기</button></footer>
      </section>
    )
  }
  if (step === 'play') {
    return (
      <Play
        onDone={(list) => {
          setAsked(list)
          setStep('done')
          const items = list.map((a) => ({ kind: `diff${Math.abs(a.t.left.length - a.t.right.length)}`, ok: a.mine === a.t.answer, ms: a.ms }))
          saveAttempt({ game: 'count', at: new Date().toISOString(), correct: items.filter((x) => x.ok).length, total: items.length, items })
        }}
      />
    )
  }
  if (step === 'done') {
    return (
      <section className="panel modal center">
        <div className="icon" />
        <h2>수고하셨어요!</h2>
        <p>개수 비교하기 과제를<br />완료했어요.</p>
        <button className="btn ok" aria-label="결과 보기" onClick={() => setStep('result')}>✓</button>
      </section>
    )
  }
  return <Result asked={asked} onExit={onExit} onRetry={() => setStep('intro')} />
}

// 왼쪽 · 오른쪽 상자. 낱말은 위치와 크기를 그대로 받아 흩어 놓는다 [CSS: position absolute]
function Boxes({ t, hidden, picked, small, onPick }: { t: Trial; hidden?: boolean; picked?: Side | null; small?: boolean; onPick?: (s: Side) => void }) {
  const box = (side: Side, word: string, items: Item[]) => (
    <button className={picked === side ? 'on' : ''} disabled={!onPick} onClick={() => onPick?.(side)}>
      {!hidden && items.map((it, i) => <span key={i} style={{ left: `${it.x}%`, top: `${it.y}%`, fontSize: small ? it.size * 0.6 : it.size }}>{word}</span>)}
    </button>
  )
  return <div className={`boxes ${small ? 'small' : ''}`}>{box('left', t.words[0], t.left)}{box('right', t.words[1], t.right)}</div>
}

function Play({ onDone }: { onDone: (list: Asked[]) => void }) {
  const [list] = useState<Asked[]>(() => Array.from({ length: TRIALS }, (_, i) => ({ t: makeTrial(i), mine: null, ms: null })))
  const [n, setN] = useState(0)
  const [hidden, setHidden] = useState(false)
  const [picked, setPicked] = useState<Side | null>(null)
  const [left, setLeft] = useState(LIMIT_MS / 1000)
  const timer = useRef(0)
  const shownAt = useRef(0)
  const next = () => (n + 1 < list.length ? setN(n + 1) : onDone(list))

  // 문제 하나의 시간표: 1초 보이고 가려짐 → 3초가 되면 다음 문제 [React: useEffect, Web API: setTimeout]
  useEffect(() => {
    setPicked(null)
    setHidden(false)
    setLeft(LIMIT_MS / 1000)
    shownAt.current = performance.now()
    const tick = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    const hide = setTimeout(() => setHidden(true), SHOW_MS)
    timer.current = window.setTimeout(next, LIMIT_MS)
    return () => (clearInterval(tick), clearTimeout(hide), clearTimeout(timer.current))
    // next는 매번 새로 만들어지지만 시간표를 다시 시작하면 안 되므로 의존성에서 뺀다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])

  const pick = (side: Side) => {
    if (list[n].mine !== null) return // 첫 응답만 받는다
    list[n].mine = side
    list[n].ms = Math.round(performance.now() - shownAt.current)
    setPicked(side)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(next, PICK_MS)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return
      e.preventDefault()
      pick(e.code === 'ArrowLeft' ? 'left' : 'right')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // pick은 매번 새로 만들어지므로 그릴 때마다 다시 건다 (의존성 없음)
  })

  return (
    <section className="panel play">
      <header>
        <span className="num">{n + 1}</span>
        <span className="say">낱말의 개수가 더 많은 쪽을 골라 주세요.</span>
        <span className="left">남은 문제 {list.length - n}</span>
        <span className={`timer ${left === 0 ? 'zero' : left === 1 ? 'low' : ''}`}>{left}</span>
      </header>
      <div className={`bar ${left <= 1 ? 'low' : ''}`}><i key={n} className="run" style={{ animationDuration: `${LIMIT_MS}ms` }} /></div>
      <div className="count">
        <Boxes t={list[n].t} hidden={hidden} picked={picked} onPick={pick} />
        <div className="hands"><span><kbd>←</kbd>왼쪽</span><span><kbd>→</kbd>오른쪽</span></div>
      </div>
    </section>
  )
}

function Result({ asked, onRetry, onExit }: { asked: Asked[]; onRetry: () => void; onExit: () => void }) {
  return (
    <section className="panel result">
      <h2>결과</h2>
      <h3>맞힘 {asked.filter((a) => a.mine === a.t.answer).length} / {asked.length}</h3>
      {/* 문제마다 두 쪽의 실제 개수와 내가 고른 쪽 */}
      <div className="cells">
        {asked.map((a, i) => (
          <div key={i} className={`cell ${a.mine === a.t.answer ? 'ok' : 'bad'}`}>
            <small>{i + 1}</small>
            <b>{a.t.left.length} 대 {a.t.right.length}</b>
            <em>{a.mine === null ? '무응답' : `내 답 ${a.mine === 'left' ? '왼쪽' : '오른쪽'} · ${((a.ms ?? 0) / 1000).toFixed(1)}초`}</em>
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
