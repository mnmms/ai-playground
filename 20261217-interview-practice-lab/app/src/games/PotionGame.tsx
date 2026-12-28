import { useEffect, useRef, useState } from 'react'
import { type Color, INGREDIENTS, TRIALS, type Trial, makeTrial, makeWeights } from './potion'
import { saveAttempt } from './history'

const LIMIT_MS = 8000 // 문제 하나의 제한 시간
const SHOW_MS = 1300 // 만들어진 약을 보여 주는 시간
const FACE = ['🍄', '🌿', '🍋', '🌰', '🌸', '🧊'] // 재료 여섯 가지. 어느 재료가 어느 약 쪽인지는 판마다 바뀐다
const NAME: Record<Color, string> = { red: '빨간 약', blue: '파란 약' }
type Asked = { t: Trial; mine: Color | null; ms: number | null }
type Done = { weights: number[]; asked: Asked[] }

// 시작 창 → 설명 → 플레이 → 완료 창 → 결과. 버튼을 눌러야 시작한다
export function Potion({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<'start' | 'intro' | 'play' | 'done' | 'result'>('start')
  const [done, setDone] = useState<Done | null>(null)

  if (step === 'start') {
    return (
      <section className="panel modal">
        <div className="icon" />
        <h2>약 만들기<br />실전을 시작할게요.</h2>
        <p>총 {TRIALS}문제입니다.<br />문제 당 제한시간은 8초입니다.</p>
        <button className="btn" onClick={() => setStep('intro')}>실전 시작하기</button>
      </section>
    )
  }
  if (step === 'intro') {
    return (
      <section className="panel intro">
        <header>약 만들기</header>
        <div className="body">
          {/* 예시: 카드 네 장 → 고르기 → 실제로 만들어진 약. 결과가 내 답과 다를 수도 있다는 것까지 보여 준다 */}
          <div className="ex">
            <div className="cards small">{[0, 0, 2, 4].map((c, i) => <i key={i}>{FACE[c]}</i>)}</div>
            <div><span>내가 고른 약</span><b className="red">빨간 약</b></div>
            <div className="sum"><span>만들어진 약</span><b className="blue">파란 약</b></div>
          </div>
          <ol>
            <li>재료 카드 네 장이 나옵니다. 이 재료로 만들면 빨간 약과 파란 약 중 어느 쪽이 나올 가능성이 높은지 고릅니다.</li>
            <li>고르면 실제로 만들어진 약이 나옵니다. 이것을 보고 재료마다 어느 약 쪽인지 배워 갑니다.</li>
            <li>결과는 확률로 정해집니다. 같은 카드라도 다른 약이 나올 수 있으니, 한 번의 결과보다 여러 번의 경향을 봅니다.</li>
            <li>채점은 "가능성이 더 높은 약"을 골랐는지로 합니다.</li>
          </ol>
        </div>
        <footer><button className="btn" onClick={() => setStep('play')}>시작하기</button></footer>
      </section>
    )
  }
  if (step === 'play') {
    return (
      <Play
        onDone={(d) => {
          setDone(d)
          setStep('done')
          // 앞 절반 · 뒤 절반으로 나눠 남겨, 기록 화면에서 배우면서 나아졌는지 볼 수 있게 한다
          const items = d.asked.map((a, i) => ({ kind: i < TRIALS / 2 ? 'first' : 'second', ok: a.mine === a.t.likely, ms: a.ms }))
          saveAttempt({ game: 'potion', at: new Date().toISOString(), correct: items.filter((x) => x.ok).length, total: items.length, items })
        }}
      />
    )
  }
  if (step === 'done') {
    return (
      <section className="panel modal center">
        <div className="icon" />
        <h2>수고하셨어요!</h2>
        <p>약 만들기 과제를<br />완료했어요.</p>
        <button className="btn ok" aria-label="결과 보기" onClick={() => setStep('result')}>✓</button>
      </section>
    )
  }
  return <Result done={done!} onExit={onExit} onRetry={() => setStep('intro')} />
}

function Play({ onDone }: { onDone: (d: Done) => void }) {
  const [weights] = useState(makeWeights)
  const [asked] = useState<Asked[]>(() => Array.from({ length: TRIALS }, () => ({ t: makeTrial(weights), mine: null, ms: null })))
  const [n, setN] = useState(0)
  const [shown, setShown] = useState(false) // 만들어진 약을 보여 주는 중인지
  const [left, setLeft] = useState(LIMIT_MS / 1000)
  const timer = useRef(0)
  const shownAt = useRef(0)
  const { t } = asked[n]
  const next = () => (n + 1 < asked.length ? setN(n + 1) : onDone({ weights, asked }))
  // 답했든 시간이 끝났든 만들어진 약을 잠깐 보여 준 뒤 넘어간다 (무응답이어도 결과는 보고 배울 수 있게)
  const reveal = () => (setShown(true), (timer.current = window.setTimeout(next, SHOW_MS)))

  useEffect(() => {
    setShown(false)
    setLeft(LIMIT_MS / 1000)
    shownAt.current = performance.now()
    const tick = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    timer.current = window.setTimeout(reveal, LIMIT_MS)
    return () => (clearInterval(tick), clearTimeout(timer.current))
    // reveal · next는 매번 새로 만들어지지만 시간표를 다시 시작하면 안 되므로 의존성에서 뺀다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])

  const pick = (color: Color) => {
    if (shown || asked[n].mine !== null) return
    asked[n].mine = color
    asked[n].ms = Math.round(performance.now() - shownAt.current)
    clearTimeout(timer.current)
    reveal()
  }

  return (
    <section className="panel play">
      <header>
        <span className="num">{n + 1}</span>
        <span className="say">이 재료로 만들면 어느 약이 나올 가능성이 높을지 골라 주세요.</span>
        <span className="left">남은 문제 {asked.length - n}</span>
        <span className={`timer ${left === 0 ? 'zero' : left <= 2 ? 'low' : ''}`}>{left}</span>
      </header>
      <div className={`bar ${left <= 2 ? 'low' : ''}`}><i key={n} className={shown ? '' : 'run'} style={{ animationDuration: `${LIMIT_MS}ms` }} /></div>
      <div className="potion">
        <div className="cards">{t.cards.map((c, i) => <i key={i}>{FACE[c]}</i>)}</div>
        <h2>{shown ? <>만들어진 약: <b className={t.outcome}>{NAME[t.outcome]}</b></> : '어느 약이 나올까요?'}</h2>
        <div className="choice">
          {(['red', 'blue'] as Color[]).map((color) => (
            <button key={color} className={`${color} ${asked[n].mine === color ? 'on' : ''} ${shown && t.outcome === color ? 'made' : ''}`} disabled={shown} onClick={() => pick(color)}>{NAME[color]}</button>
          ))}
        </div>
      </div>
    </section>
  )
}

function Result({ done, onRetry, onExit }: { done: Done; onRetry: () => void; onExit: () => void }) {
  const { weights, asked } = done
  const right = (list: Asked[]) => list.filter((a) => a.mine === a.t.likely).length
  const order = Array.from({ length: INGREDIENTS }, (_, c) => c).sort((a, b) => weights[b] - weights[a])
  return (
    <section className="panel result">
      <h2>결과</h2>
      <h3>맞힘 {right(asked)} / {asked.length} · 앞 절반 {right(asked.slice(0, TRIALS / 2))} → 뒤 절반 {right(asked.slice(TRIALS / 2))}</h3>
      {/* 이번 판에 숨어 있던 재료의 성질. 빨간 약 쪽으로 기우는 정도가 큰 것부터 */}
      <div className="lean">
        {order.map((c) => <div key={c}><i>{FACE[c]}</i><span><u style={{ width: `${weights[c] * 100}%` }} /></span><b>빨강 {Math.round(weights[c] * 100)}%</b></div>)}
      </div>
      <h3>문제별</h3>
      <div className="cells">
        {asked.map((a, i) => (
          <div key={i} className={`cell wide ${a.mine === a.t.likely ? 'ok' : 'bad'}`}>
            <small>{i + 1} · {a.t.cards.map((c) => FACE[c]).join(' ')}</small>
            <b>정답 {NAME[a.t.likely]} (빨강 {Math.round(a.t.pRed * 100)}%)</b>
            <em>{a.mine ? `내 답 ${NAME[a.mine]}` : '무응답'} · 나온 약 {NAME[a.t.outcome]}</em>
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
