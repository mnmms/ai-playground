import { useEffect, useRef, useState } from 'react'
import { type Hand, type Trial, answerOf, makeTrial } from './rps'
import { saveAttempt } from './history'

type Round = 1 | 2 | 3
const ROUND_S: Record<Round, number> = { 1: 40, 2: 40, 3: 100 } // 라운드 제한 시간(초). 그 안에 풀 수 있는 만큼
const CALL_MS = 700 // "가위 바위 보!" 구호가 보이는 시간. 그 뒤에 손이 나온다
const PICK_MS = 250 // 답한 뒤 고른 손이 보이는 시간
const FACE: Record<Hand, string> = { scissors: '✌️', rock: '✊', paper: '✋' }
const NAME: Record<Hand, string> = { scissors: '가위', rock: '바위', paper: '보' }
// 키 → 손. 화면의 버튼 순서와 같다 [Web API: keydown]
const KEYS: [string, string, Hand][] = [['ArrowLeft', '←', 'scissors'], ['ArrowDown', '↓', 'rock'], ['ArrowRight', '→', 'paper']]
const WHO = { me: '나', them: '상대' }
type Played = Trial & { round: Round; mine: Hand; ok: boolean; ms: number }

// 시작 창 → (라운드 설명 → 플레이) × 3 → 완료 창 → 결과. 버튼을 눌러야 시작한다
export function Rps({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<'start' | 'intro' | 'play' | 'done' | 'result'>('start')
  const [round, setRound] = useState<Round>(1)
  const [played, setPlayed] = useState<Played[]>([])

  if (step === 'start') {
    return (
      <section className="panel modal">
        <div className="icon" />
        <h2>가위바위보<br />실전을 시작할게요.</h2>
        <p>총 3개의 라운드입니다. 라운드 1 · 2는 40초, 라운드 3은 100초이고<br />시간 안에 풀 수 있는 만큼 풉니다.</p>
        <button className="btn" onClick={() => setStep('intro')}>실전 시작하기</button>
      </section>
    )
  }
  if (step === 'intro') {
    const sides = round === 1 ? (['me'] as const) : round === 2 ? (['them'] as const) : (['me', 'them'] as const)
    return (
      <section className="panel intro">
        <header>가위바위보<b>라운드 {round}</b></header>
        <div className="body">
          {/* 예시: 색이 들어온 쪽이 이겨야 한다. 물음표 자리에 넣을 손과 누를 키를 같이 보여 준다 */}
          <div className="ex">
            {sides.map((side) => (
              <div key={side} className="rps-ex">
                <Table trial={{ side, shown: 'paper' }} small />
                <span>{WHO[side]}가 이기려면 <b>가위 ←</b></span>
              </div>
            ))}
          </div>
          <ol>
            <li>색이 들어온 쪽({sides.map((s) => WHO[s]).join(' 또는 ')})의 입장에서 가위바위보를 합니다.</li>
            <li>반대쪽이 낸 손을 보고, 색이 들어온 쪽이 <b>이기는</b> 손을 넣습니다.</li>
            <li>키보드 ← 가위, ↓ 바위, → 보로 답합니다. 화면의 버튼을 눌러도 됩니다.</li>
            <li>제한 시간 {ROUND_S[round]}초 안에 최대한 많이 풉니다.</li>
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
          const all = [...played, ...list]
          setPlayed(all)
          if (round < 3) return (setRound((round + 1) as Round), setStep('intro'))
          setStep('done')
          const items = all.map((t) => ({ kind: `r${t.round}-${t.side}`, ok: t.ok, ms: t.ms }))
          saveAttempt({ game: 'rps', at: new Date().toISOString(), correct: items.filter((x) => x.ok).length, total: items.length, items })
        }}
      />
    )
  }
  if (step === 'done') {
    return (
      <section className="panel modal center">
        <div className="icon" />
        <h2>수고하셨어요!</h2>
        <p>가위바위보 과제를<br />완료했어요.</p>
        <button className="btn ok" aria-label="결과 보기" onClick={() => setStep('result')}>✓</button>
      </section>
    )
  }
  return <Result played={played} onExit={onExit} onRetry={() => (setPlayed([]), setRound(1), setStep('intro'))} />
}

// 나 · 두 손 · 상대를 한 줄로. 색이 들어온 쪽의 손은 물음표(또는 내가 넣은 손)로 보인다
function Table({ trial, mine, hidden, small }: { trial: Trial; mine?: Hand | null; hidden?: boolean; small?: boolean }) {
  const card = (side: 'me' | 'them') => (
    <i className={side === trial.side ? 'ask' : ''}>{hidden ? '' : side === trial.side ? (mine ? FACE[mine] : '?') : FACE[trial.shown]}</i>
  )
  return (
    <div className={`table ${small ? 'small' : ''}`}>
      <b className={!hidden && trial.side === 'me' ? 'on' : ''}>나</b>{card('me')}{card('them')}<b className={!hidden && trial.side === 'them' ? 'on' : ''}>상대</b>
    </div>
  )
}

function Play({ round, onDone }: { round: Round; onDone: (list: Played[]) => void }) {
  const [left, setLeft] = useState(ROUND_S[round])
  const [trial, setTrial] = useState(() => makeTrial(round))
  const [phase, setPhase] = useState<'call' | 'show'>('call')
  const [mine, setMine] = useState<Hand | null>(null)
  const log = useRef<Played[]>([])
  const shownAt = useRef(0)

  // 라운드 시계. 0이 되면 지금까지 답한 것만 넘긴다 [React: useEffect, Web API: setInterval]
  useEffect(() => {
    const tick = setInterval(() => setLeft((s) => s - 1), 1000)
    return () => clearInterval(tick)
  }, [])
  useEffect(() => {
    if (left <= 0) onDone(log.current)
    // onDone은 부모가 매번 새로 만들지만 0초가 된 순간 한 번만 부르면 된다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  // 문제 하나: 구호 → 손 보이기. 답하면 잠깐 뒤 새 문제의 구호로 돌아간다 [Web API: setTimeout]
  useEffect(() => {
    if (phase !== 'call') return
    const t = setTimeout(() => ((shownAt.current = performance.now()), setPhase('show')), CALL_MS)
    return () => clearTimeout(t)
  }, [phase, trial])

  const pick = (hand: Hand) => {
    if (phase !== 'show' || mine) return // 손이 나오기 전이나 이미 답한 뒤에는 받지 않는다
    log.current.push({ ...trial, round, mine: hand, ok: hand === answerOf(trial), ms: Math.round(performance.now() - shownAt.current) })
    setMine(hand)
    setTimeout(() => (setMine(null), setTrial(makeTrial(round)), setPhase('call')), PICK_MS)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const hit = KEYS.find(([code]) => code === e.code)
      if (!hit) return
      e.preventDefault() // 화살표로 화면이 움직이지 않게
      pick(hit[2])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // pick은 매번 새로 만들어지므로 그릴 때마다 다시 건다 (의존성 없음)
  })

  const who = round === 1 ? "'나'" : round === 2 ? "'상대'" : "'나' 혹은 '상대'"
  return (
    <section className="panel play">
      <header>
        <span className="num">{log.current.length + 1}</span>
        <span className="say">{who}의 입장에서 가위바위보를 해 주세요.</span>
        <span className={`timer ${left <= 5 ? 'low' : ''}`}>{String(Math.floor(Math.max(0, left) / 60)).padStart(2, '0')}:{String(Math.max(0, left) % 60).padStart(2, '0')}</span>
      </header>
      <div className="bar"><i style={{ width: `${(1 - left / ROUND_S[round]) * 100}%` }} /></div>
      <div className="rps">
        <h2>가위 바위 보!</h2>
        <Table trial={trial} mine={mine} hidden={phase === 'call'} />
        <div className="hands">
          {KEYS.map(([, key, hand]) => (
            <button key={hand} className={mine === hand ? 'on' : ''} onClick={() => pick(hand)}><kbd>{key}</kbd>{NAME[hand]}</button>
          ))}
        </div>
      </div>
    </section>
  )
}

function Result({ played, onRetry, onExit }: { played: Played[]; onRetry: () => void; onExit: () => void }) {
  return (
    <section className="panel result">
      <h2>결과</h2>
      {([1, 2, 3] as Round[]).map((round) => {
        const list = played.filter((t) => t.round === round)
        const avg = list.length ? Math.round(list.reduce((s, t) => s + t.ms, 0) / list.length) : 0
        return (
          <div key={round} className="result">
            <h3>라운드 {round} · {list.filter((t) => t.ok).length} / {list.length}{list.length > 0 && ` · 평균 ${(avg / 1000).toFixed(2)}초`}</h3>
            {/* 문제를 푼 순서대로. 칸마다 누구 입장이었는지 · 보인 손 · 정답 · 내 답 */}
            <div className="strip">
              {list.map((t, i) => (
                <div key={i} className={`cell ${t.ok ? 'ok' : 'bad'}`}>
                  <small>{WHO[t.side]} 입장 · 반대쪽 {FACE[t.shown]}</small>
                  <b>정답 {FACE[answerOf(t)]}</b>
                  <em>내 답 {FACE[t.mine]} · {(t.ms / 1000).toFixed(1)}초</em>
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
