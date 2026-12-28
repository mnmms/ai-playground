import { useEffect, useRef, useState } from 'react'
import { PER_ROUND, type Question, ROUNDS, type Round, TOPIC, makeQuestion } from './meet'
import { saveAttempt } from './history'

const SHOW_MS = 3000 // 한 사람이 고른 것을 보여 주는 시간
const ANSWER_MS = 5000 // 답하는 시간
const PICK_MS = 250 // 답한 뒤 고른 보기가 보이는 시간. 그다음 바로 넘어간다
type Asked = { q: Question; mine: string | null; ms: number | null }

const ASK: Record<Round, string> = {
  1: '모두가 되는 요일은 언제일까요?',
  2: '모두가 좋다고 한 장소는 어디일까요?',
  3: '모두가 좋다고 한 메뉴는 무엇일까요?',
  4: '아무도 타지 않은 버스는 몇 번일까요?',
}
// 라운드 설명에 보여 주는 예시. 1은 공통으로 고른 것 찾기(라운드 1 ~ 3), 4는 아무도 타지 않은 버스 찾기
const EXAMPLE: Record<1 | 4, { people: [string, string[]][]; options: string[]; answer: string }> = {
  1: { people: [['가람', ['월', '수', '금']], ['나래', ['수', '토', '일']]], options: ['월', '수', '토'], answer: '수' },
  4: { people: [['가람', ['12']], ['나래', ['45']], ['다온', ['7']]], options: ['45', '78', '12', '7'], answer: '78' },
}
const WATCH: Record<Round, string> = { 1: '되는 요일', 2: '좋아하는 장소', 3: '좋아하는 메뉴', 4: '탄 버스' }

// 시작 창 → (라운드 설명 → 플레이) × 4 → 완료 창 → 결과. 버튼을 눌러야 시작한다
export function Meet({ onExit }: { onExit: () => void }) {
  const [step, setStep] = useState<'start' | 'intro' | 'play' | 'done' | 'result'>('start')
  const [round, setRound] = useState<Round>(1)
  const [asked, setAsked] = useState<Asked[]>([])

  if (step === 'start') {
    return (
      <section className="panel modal">
        <div className="icon" />
        <h2>약속 맞추기<br />실전을 시작할게요.</h2>
        <p>총 {ROUNDS.length}개의 라운드이고, 라운드마다 {PER_ROUND}문제입니다.<br />답하는 시간은 문제 당 5초입니다.</p>
        <button className="btn" onClick={() => setStep('intro')}>실전 시작하기</button>
      </section>
    )
  }
  if (step === 'intro') {
    return (
      <section className="panel intro">
        <header>약속 맞추기<b>라운드 {round} · {TOPIC[round]}</b></header>
        <div className="body">
          {/* 작은 예시 한 문제: 사람마다 고른 것 → 답. 답이 되는 것만 색으로 표시한다 */}
          <div className="ex meet-ex">
            {EXAMPLE[round === 4 ? 4 : 1].people.map(([name, items]) => (
              <div key={name}><b>{name}</b>{items.map((it) => <span key={it} className={it === EXAMPLE[1].answer && round !== 4 ? 'hit' : ''}>{it}</span>)}</div>
            ))}
            <div className="sum"><b>보기</b>{EXAMPLE[round === 4 ? 4 : 1].options.map((it) => <span key={it} className={it === EXAMPLE[round === 4 ? 4 : 1].answer ? 'hit' : ''}>{it}</span>)}</div>
          </div>
          <ol>
            <li>사람마다 {WATCH[round]}가 한 명씩 차례로 나옵니다. 한 명당 3초입니다.</li>
            <li>{round === 4 ? '사람들이 탄 버스 번호를 모두 기억합니다.' : '모든 사람에게 공통으로 나온 것을 기억합니다.'}</li>
            <li>마지막에 보기가 나오면 {round === 4 ? '아무도 타지 않은 버스 번호' : '모두가 고른 것'}를 고릅니다.</li>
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
          const all = [...asked, ...list]
          setAsked(all)
          if (round < 4) return (setRound((round + 1) as Round), setStep('intro'))
          setStep('done')
          const items = all.map((a) => ({ kind: `r${a.q.round}`, ok: a.mine === a.q.answer, ms: a.ms }))
          saveAttempt({ game: 'meet', at: new Date().toISOString(), correct: items.filter((x) => x.ok).length, total: items.length, items })
        }}
      />
    )
  }
  if (step === 'done') {
    return (
      <section className="panel modal center">
        <div className="icon" />
        <h2>수고하셨어요!</h2>
        <p>약속 맞추기 과제를<br />완료했어요.</p>
        <button className="btn ok" aria-label="결과 보기" onClick={() => setStep('result')}>✓</button>
      </section>
    )
  }
  return <Result asked={asked} onExit={onExit} onRetry={() => (setAsked([]), setRound(1), setStep('intro'))} />
}

function Play({ round, onDone }: { round: Round; onDone: (list: Asked[]) => void }) {
  const [list] = useState<Asked[]>(() => Array.from({ length: PER_ROUND }, (_, level) => ({ q: makeQuestion(round, level), mine: null, ms: null })))
  const [at, setAt] = useState({ n: 0, p: 0 }) // n = 몇 번째 문제, p = 몇 번째 사람(사람 수와 같으면 답하는 단계)
  const [picked, setPicked] = useState<string | null>(null)
  const timer = useRef(0)
  const shownAt = useRef(0)
  const { n, p } = at
  const { q } = list[n]
  const asking = p === q.people.length
  const limit = asking ? ANSWER_MS : SHOW_MS
  const [left, setLeft] = useState(limit / 1000)
  const next = () => (!asking ? setAt({ n, p: p + 1 }) : n + 1 < list.length ? setAt({ n: n + 1, p: 0 }) : onDone(list))

  // 단계 하나의 시간표: 사람은 3초, 답은 5초 뒤 다음으로 [React: useEffect, Web API: setTimeout]
  useEffect(() => {
    setPicked(null)
    setLeft(limit / 1000)
    shownAt.current = performance.now()
    const tick = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    timer.current = window.setTimeout(next, limit)
    return () => (clearInterval(tick), clearTimeout(timer.current))
    // next는 매번 새로 만들어지지만 시간표를 다시 시작하면 안 되므로 의존성에서 뺀다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, p])

  // 첫 응답만 받고 바로 넘긴다. list는 이 화면 안에서만 쓰는 기록이라 그 자리에서 고친다
  const pick = (option: string) => {
    if (!asking || list[n].mine !== null) return
    list[n].mine = option
    list[n].ms = Math.round(performance.now() - shownAt.current)
    setPicked(option)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(next, PICK_MS)
  }

  const say = asking ? ASK[round] : `${WATCH[round]}를 기억해 주세요.`
  return (
    <section className="panel play">
      <header>
        <span className="num">{n + 1}</span>
        <span className="say">{say}</span>
        <span className="left">남은 문제 {list.length - n}</span>
        <span className={`timer ${left === 0 ? 'zero' : left === 1 ? 'low' : ''}`}>{left}</span>
      </header>
      <div className={`bar ${left <= 1 ? 'low' : ''}`}><i key={`${n}-${p}`} className="run" style={{ animationDuration: `${limit}ms` }} /></div>
      <div className="meet">
        <h2>{asking ? ASK[round] : q.people[p].name}</h2>
        <div className="chips">
          {asking
            ? q.options.map((o) => <button key={o} className={picked === o ? 'on' : ''} onClick={() => pick(o)}>{o}</button>)
            : q.people[p].items.map((it) => <span key={it}>{it}</span>)}
        </div>
      </div>
    </section>
  )
}

function Result({ asked, onRetry, onExit }: { asked: Asked[]; onRetry: () => void; onExit: () => void }) {
  return (
    <section className="panel result">
      <h2>결과</h2>
      <h3>맞힘 {asked.filter((a) => a.mine === a.q.answer).length} / {asked.length}</h3>
      {/* 문제마다 사람들이 고른 것을 다시 펼쳐 놓고, 답이 어디에 있었는지 표시한다 */}
      <div className="trials">
        {asked.map((a, i) => (
          <div key={i} className="trial meet-row">
            <div>
              <small>{i + 1} · {TOPIC[a.q.round]}</small>
              {a.q.people.map((person) => (
                <p key={person.name}><b>{person.name}</b><em>{person.items.map((it) => (it === a.q.answer ? <u key={it}>{it}</u> : <span key={it}>{it} </span>))}</em></p>
              ))}
              <p className={a.mine === a.q.answer ? 'ok' : 'bad'}><b>정답 {a.q.answer}</b><em>{a.mine === null ? '무응답' : `내 답 ${a.mine} · ${((a.ms ?? 0) / 1000).toFixed(1)}초`}</em></p>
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
