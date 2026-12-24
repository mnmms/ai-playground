import { useEffect, useRef, useState } from 'react'
import { SIZE, TRIALS, type Trial, confidence, found, makeTrial, pointsOf, saidFound } from './hide'
import { saveAttempt } from './history'

// 한 문항의 네 단계: 별 보기 → 탐지기 보기 → 주황 질문 → 파랑 질문. 단계마다 최대 3초
const STEP_MS = 3000
const PICK_MS = 250 // 답한 뒤 고른 칸이 보이는 시간. 그다음 바로 넘어간다
const WHO = ['주황', '파랑']
const SURE = ['', '불확실', '조금 확실', '확실', '매우 확실']
type Answers = (number | null)[][] // 문항마다 [주황 답, 파랑 답], 답은 응답 칸 번호 0 ~ 7
type Done = { trials: Trial[]; answers: Answers; times: (number | null)[][] } // times = 질문마다 답하는 데 걸린 시간(ms)

// 시작 창 → 설명 → 플레이 → 완료 창 → 결과. 도형 순서 기억하기와 같은 흐름이고 버튼을 눌러야 시작한다
export function Hide({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<'start' | 'intro' | 'play' | 'done' | 'result'>('start')
  const [done, setDone] = useState<Done | null>(null)

  if (step === 'start') {
    return (
      <section className="panel modal">
        <div className="icon" />
        <h2>위치 기억하기<br />실전을 시작할게요.</h2>
        <p>총 {TRIALS}문항이고, 문항마다 질문이 두 번 나옵니다.<br />질문 당 제한시간은 3초입니다.</p>
        <button className="btn" onClick={() => setStep('intro')}>실전 시작하기</button>
      </section>
    )
  }
  if (step === 'intro') {
    return (
      <section className="panel intro">
        <header>위치 기억하기</header>
        <div className="body" style={{ gridTemplateColumns: '1fr' }}>
          <ol>
            <li>별이 숨은 칸이 먼저 나옵니다. 자리를 기억합니다.</li>
            <li>이어서 탐지기가 놓인 칸이 나옵니다. 주황과 파랑 탐지기의 자리를 기억합니다.</li>
            <li>주황 탐지기, 파랑 탐지기 순서로 별이 숨은 칸에 놓였는지(찾았다 · 놓쳤다) 답합니다.</li>
            <li>확신하는 만큼 바깥쪽 칸을 고릅니다. 맞으면 확신한 만큼 점수를 얻고, 틀리면 그만큼 잃습니다.</li>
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
          // 질문마다 종류(찾음 · 놓침) · 맞았는지 · 걸린 시간 · 확신도를 남긴다
          const items = d.trials.flatMap((t, i) =>
            t.asked.map((c, k) => {
              const mine = d.answers[i][k]
              return { kind: found(t, c) ? 'found' : 'missed', ok: mine !== null && saidFound(mine) === found(t, c), ms: d.times[i][k], ...(mine !== null && { sure: confidence(mine) }) }
            }),
          )
          saveAttempt({ game: 'hide', at: new Date().toISOString(), correct: items.filter((x) => x.ok).length, total: items.length, items })
        }}
      />
    )
  }
  if (step === 'done') {
    return (
      <section className="panel modal center">
        <div className="icon" />
        <h2>수고하셨어요!</h2>
        <p>위치 기억하기 과제를<br />완료했어요.</p>
        <button className="btn ok" aria-label="결과 보기" onClick={() => setStep('result')}>✓</button>
      </section>
    )
  }
  return <Result done={done!} onExit={onExit} onRetry={() => setStep('intro')} />
}

// 6×6 격자. 칸마다 무엇을 그릴지는 cls가 정한다 (별 · 탐지기 · 주황 · 파랑) [CSS: grid]
function Grid({ cls, small }: { cls: (cell: number) => string; small?: boolean }) {
  return <div className={`grid ${small ? 'small' : ''}`}>{Array.from({ length: SIZE * SIZE }, (_, c) => <i key={c} className={cls(c)} />)}</div>
}

function Play({ onDone }: { onDone: (d: Done) => void }) {
  const [trials] = useState(() => Array.from({ length: TRIALS }, (_, i) => makeTrial(i)))
  const [at, setAt] = useState({ i: 0, p: 0 }) // i = 문항, p = 단계(0 별, 1 탐지기, 2 주황 질문, 3 파랑 질문)
  const [picked, setPicked] = useState<number | null>(null)
  const [left, setLeft] = useState(STEP_MS / 1000)
  // 답은 화면을 다시 그릴 필요가 없는 값이라 ref에 모은다 [React: useRef]
  const answers = useRef<Answers>(trials.map(() => [null, null]))
  const timer = useRef(0)
  const times = useRef<(number | null)[][]>(trials.map(() => [null, null]))
  const shownAt = useRef(0)
  const { i, p } = at
  const t = trials[i]
  const next = () => (p < 3 ? setAt({ i, p: p + 1 }) : i + 1 < TRIALS ? setAt({ i: i + 1, p: 0 }) : onDone({ trials, answers: answers.current, times: times.current }))

  // 단계 하나의 시간표: 최대 3초 뒤 다음 단계로 [React: useEffect, Web API: setTimeout]
  useEffect(() => {
    setPicked(null)
    setLeft(STEP_MS / 1000)
    shownAt.current = performance.now()
    const tick = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    timer.current = window.setTimeout(next, STEP_MS)
    return () => (clearInterval(tick), clearTimeout(timer.current))
    // next는 매번 새로 만들어지지만 시간표를 다시 시작하면 안 되므로 의존성에서 뺀다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, p])

  // 질문 단계에서 첫 응답만 받고, 3초를 기다리지 않고 바로 넘긴다
  const pick = (v: number) => {
    if (p < 2 || answers.current[i][p - 2] !== null) return
    answers.current[i][p - 2] = v
    times.current[i][p - 2] = Math.round(performance.now() - shownAt.current)
    setPicked(v)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(next, PICK_MS)
  }

  const cls = (c: number) =>
    p === 0 ? (t.hidden.includes(c) ? 'star' : '')
    : p === 1 ? (c === t.asked[0] ? 'a0' : c === t.asked[1] ? 'a1' : t.seekers.includes(c) ? 'seek' : '')
    : c === t.asked[p - 2] ? `a${p - 2}` : ''
  const say = p === 0 ? '별이 숨은 자리를 기억해 주세요.' : p === 1 ? '탐지기가 놓인 자리를 기억해 주세요.' : `${WHO[p - 2]} 탐지기는 별을 찾았을까요?`
  return (
    <section className="panel play">
      <header>
        <span className="num">{i + 1}</span>
        <span className="say">{say}</span>
        <span className="left">남은 문항 {TRIALS - i}</span>
        <span className={`timer ${left === 0 ? 'zero' : left === 1 ? 'low' : ''}`}>{left}</span>
      </header>
      <div className={`bar ${left <= 1 ? 'low' : ''}`}><i key={`${i}-${p}`} className="run" style={{ animationDuration: `${STEP_MS}ms` }} /></div>
      <h2>{say}</h2>
      <Grid cls={cls} />
      {/* 응답 8칸: 왼쪽 넷 = 놓쳤다, 오른쪽 넷 = 찾았다, 바깥쪽일수록 확신. 보기 단계에서는 자리만 남기고 숨긴다 */}
      <div className="scale" style={{ visibility: p < 2 ? 'hidden' : 'visible' }}>
        {Array.from({ length: 8 }, (_, v) => (
          <button key={v} className={picked === v ? 'on' : ''} onClick={() => pick(v)}>
            <b>{saidFound(v) ? '찾았다' : '놓쳤다'}</b>{SURE[confidence(v)]}
          </button>
        ))}
      </div>
    </section>
  )
}

function Result({ done, onRetry, onExit }: { done: Done; onRetry: () => void; onExit: () => void }) {
  const rows = done.trials.map((t, i) => t.asked.map((c, k) => ({ truth: found(t, c), mine: done.answers[i][k], points: pointsOf(done.answers[i][k], found(t, c)) })))
  const all = rows.flat()
  return (
    <section className="panel result">
      <h2>결과</h2>
      <h3>맞힘 {all.filter((r) => r.points > 0).length} / {all.length} · 점수 {all.reduce((s, r) => s + r.points, 0)} (최고 {all.length * 4})</h3>
      {/* 문항마다 별이 숨었던 자리와 물어본 두 칸을 다시 보여 준다 */}
      <div className="trials">
        {done.trials.map((t, i) => (
          <div key={i} className="trial">
            <Grid small cls={(c) => `${t.hidden.includes(c) ? 'star' : ''} ${c === t.asked[0] ? 'a0' : c === t.asked[1] ? 'a1' : ''}`} />
            <div>
              <small>{i + 1}</small>
              {rows[i].map((r, k) => (
                <p key={k} className={r.points > 0 ? 'ok' : 'bad'}>
                  <b>{WHO[k]} 정답 {r.truth ? '찾았다' : '놓쳤다'}</b>
                  <em>{r.mine === null ? '무응답' : `내 답 ${saidFound(r.mine) ? '찾았다' : '놓쳤다'} · ${SURE[confidence(r.mine)]} · ${r.points > 0 ? '+' : ''}${r.points}`}</em>
                </p>
              ))}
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
