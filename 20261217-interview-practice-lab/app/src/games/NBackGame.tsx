import { useEffect, useRef, useState } from 'react'
import { type Answer, type Round, answerOf, leadCount, makeSequence } from './nback'
import { Shape } from './Shape'
import { saveAttempt } from './history'

const SHOW_MS = 3000 // 도형 하나가 보이는 시간 (이 안에 답한다)
const GAP_MS = 350 // 도형 사이 빈 카드. 같은 도형이 이어져도 바뀐 것이 보이게
const PICK_MS = 250 // 답한 뒤 고른 키가 보이는 시간. 그다음 바로 넘어간다
const QUESTIONS = 22 // 라운드당 답하는 문항 수

type Response = { answer: Answer; ms: number }
type RoundResult = { round: Round; seq: number[]; responses: (Response | null)[] }
const LABEL: Record<Answer, string> = { none: '다름', two: '2번째 전', three: '3번째 전' }

// 녹화와 같은 흐름: 시작 창 → 라운드 설명 → 플레이 → (라운드 2도 같음) → 완료 창 → 결과 (사용자 2026-12-25)
type Step = 'start' | 'intro' | 'play' | 'done' | 'result'
// 녹화의 "n초 뒤 자동 시작" 카운트다운은 따라 하지 않는다. 버튼을 눌러야 시작 (사용자 2026-12-25)

export function NBack({ onExit }: { onExit: () => void }) {
  const [results, setResults] = useState<RoundResult[]>([])
  const [round, setRound] = useState<Round>(1)
  const [step, setStep] = useState<Step>('start')

  if (step === 'start') return <StartModal onStart={() => setStep('intro')} />
  if (step === 'intro') return <RoundIntro key={round} round={round} onStart={() => setStep('play')} />
  if (step === 'play') {
    return (
      <Play
        key={round}
        round={round}
        onDone={(r) => {
          const next = [...results, r]
          setResults(next)
          if (round === 1) return (setRound(2), setStep('intro'))
          setStep('done')
          // 문항마다 종류(라운드 + 정답) · 맞았는지 · 걸린 시간을 남겨 기록 화면에서 어디가 약한지 볼 수 있게 한다
          const items = next.flatMap((res) =>
            res.seq.flatMap((_, i) => {
              const a = answerOf(res.seq, i, res.round)
              return a ? [{ kind: `r${res.round}-${a}`, ok: res.responses[i]?.answer === a, ms: res.responses[i]?.ms ?? null }] : []
            }),
          )
          saveAttempt({ game: 'nback', at: new Date().toISOString(), correct: items.filter((x) => x.ok).length, total: items.length, items })
        }}
      />
    )
  }
  if (step === 'done') {
    return (
      <section className="panel modal center">
        <div className="icon" />
        <h2>수고하셨어요!</h2>
        <p>도형 순서 기억하기 과제를<br />완료했어요.</p>
        <button className="btn ok" aria-label="결과 보기" onClick={() => setStep('result')}>✓</button>
      </section>
    )
  }
  return <Result results={results} onExit={onExit} onRetry={() => (setResults([]), setRound(1), setStep('intro'))} />
}

function StartModal({ onStart }: { onStart: () => void }) {
  return (
    <section className="panel modal">
      <div className="icon" />
      <h2>도형 순서 기억하기<br />실전을 시작할게요.</h2>
      <p>실전은 총 2개의 라운드로 구성되어 있습니다.<br />문항 당 제한시간은 3초입니다.</p>
      <p>아래 '실전 시작하기' 버튼을 눌러 실전을 시작해 주세요.</p>
      <button className="btn" onClick={onStart}>실전 시작하기</button>
    </section>
  )
}

function RoundIntro({ round, onStart }: { round: Round; onStart: () => void }) {
  const lead = leadCount(round)
  return (
    <section className="panel intro">
      <header>도형 순서 기억하기<b>라운드 {round}</b></header>
      <div className="body">
        {/* 플레이 화면을 작게 줄여 보여 준다. 같은 Stage를 쓰므로 실제 화면과 어긋나지 않는다 [CSS: transform scale] */}
        <div className="mini"><div><div className="play"><div className="bar"><i style={{ width: '70%' }} /></div><h2>{askText(round)}</h2><Stage round={round} shape={round === 1 ? 0 : 1} /></div></div></div>
        <ol>
          <li>순차적으로 제시되는 도형들이 {round === 1 ? '두 번째 전' : '두 번째 전 혹은 세 번째 전'}의 도형과 같은지 판단합니다.</li>
          <li>처음 {lead}개 도형에 대해서는 응답하지 않고 그 다음 제시되는 도형부터 판단하여 응답합니다.</li>
          <li>답하면 바로 다음 도형으로, 답하지 않으면 3초 뒤에 넘어가므로 최대한 빠르게 응답합니다.</li>
        </ol>
      </div>
      <footer><button className="btn" onClick={onStart}>라운드 {round} 시작하기</button></footer>
    </section>
  )
}

const SAY: Record<Round, string> = { 1: '화면에 제시되는 도형이 두 번째 전의 도형과 같은지 판단해 주세요.', 2: '화면에 제시되는 도형이 두 번째 전 혹은 세 번째 전의 도형과 같은지 판단해 주세요.' }
const askText = (round: Round) => (
  <>화면에 제시되는 도형이<br />{round === 1 ? '두 번째 전' : '몇 번째 전'} 도형과 같은지 <em>키보드</em>로 판단해 주세요.</>
)

// 키 안내: [답, 키 이름, 넓은 키인지, 라운드 1 이름, 라운드 2 이름]
const KEYS: [Answer, string, boolean, string, string][] = [
  ['none', 'SPACE BAR', true, '다름', '다름 (둘 다 아님)'],
  ['two', '←', false, '같음', '같음 (2번째 전)'],
  ['three', '→', false, '', '같음 (3번째 전)'],
]

// 도형 카드 묶음 + 키 안내. 플레이 화면과 라운드 설명의 작은 그림이 같이 쓴다.
function Stage({ round, shape, picked = null, wait = false, blank = false }: { round: Round; shape: number; picked?: Answer | null; wait?: boolean; blank?: boolean }) {
  return (
    <div className="stage">
      <div className="stack"><div className="card"><div>{!blank && <Shape id={shape} />}</div></div></div>
      {/* 빈 카드일 때는 녹화처럼 키 안내도 숨긴다. 자리는 남겨 카드가 움직이지 않게 visibility를 쓴다 [CSS] */}
      <div className={`keys ${wait ? 'wait' : ''}`} style={{ visibility: blank ? 'hidden' : 'visible' }}>
        {KEYS.filter(([a]) => round === 2 || a !== 'three').map(([a, k, wide, l1, l2]) => {
          const label = round === 1 ? l1 : l2
          const cut = label.indexOf(' ') // 앞 단어(다름 · 같음)와 괄호 설명을 나눠 괄호만 굵게
          const [word, note] = cut < 0 ? [label, ''] : [label.slice(0, cut), label.slice(cut + 1)]
          return (
            <div key={a} className={`key ${picked === a ? 'on' : ''}`}>
              <kbd className={wide ? 'wide' : ''}>{k}</kbd>
              <span>{word} {note && <b>{note}</b>}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// 문항마다 맞았는지. 답하지 않은 문항은 틀린 것으로 센다.
const score = (r: RoundResult) =>
  r.seq.map((_, i) => answerOf(r.seq, i, r.round)).flatMap((a, i) => (a ? [r.responses[i]?.answer === a] : []))

function Play({ round, onDone }: { round: Round; onDone: (r: RoundResult) => void }) {
  const [seq] = useState(() => makeSequence(round, QUESTIONS))
  const [index, setIndex] = useState(0)
  const [blank, setBlank] = useState(false)
  const [left, setLeft] = useState(SHOW_MS / 1000)
  // 답은 화면을 다시 그릴 필요가 없는 값이라 ref에 모은다 (마지막에 한 번 넘김). [React: useRef]
  const responses = useRef<(Response | null)[]>(seq.map(() => null))
  const shownAt = useRef(0)
  const finishNow = useRef(() => {}) // 답했을 때 남은 시간을 기다리지 않고 넘기는 함수 (도형마다 새로 채움)
  const [picked, setPicked] = useState<Answer | null>(null)
  const lead = leadCount(round)
  const asking = index >= lead && !blank

  // 도형 하나의 시간표: 최대 3초 보여 주고 → 잠깐 빈 카드 → 다음 도형. [React: useEffect, Web API: setTimeout]
  useEffect(() => {
    shownAt.current = performance.now()
    setPicked(null)
    setLeft(SHOW_MS / 1000)
    const tick = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    let timers: ReturnType<typeof setTimeout>[] = []
    const stop = () => timers.forEach(clearTimeout)
    // delay 뒤에 빈 카드로 바꾸고, 잠깐 뒤 다음 도형(마지막이면 라운드 끝)으로 간다
    const endAfter = (delay: number) => {
      timers = [
        setTimeout(() => setBlank(true), delay),
        setTimeout(() => {
          setBlank(false)
          if (index + 1 < seq.length) setIndex(index + 1)
          else onDone({ round, seq, responses: responses.current })
        }, delay + GAP_MS),
      ]
    }
    endAfter(SHOW_MS) // 답하지 않으면 3초 뒤에 넘어간다
    finishNow.current = () => (stop(), endAfter(PICK_MS)) // 답하면 3초 시간표를 지우고 바로 넘긴다
    return () => (clearInterval(tick), stop())
    // onDone은 부모가 매번 새로 만들지만 이 시간표를 다시 시작하면 안 되므로 의존성에서 뺀다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  // 키보드 응답. 한 도형에 첫 응답만 받는다. [Web API: keydown]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const answer: Answer | undefined =
        e.code === 'Space' ? 'none' : e.code === 'ArrowLeft' ? 'two' : e.code === 'ArrowRight' && round === 2 ? 'three' : undefined
      if (!answer) return
      e.preventDefault() // 스페이스바로 화면이 내려가지 않게
      if (!asking || responses.current[index]) return
      responses.current[index] = { answer, ms: Math.round(performance.now() - shownAt.current) }
      setPicked(answer)
      finishNow.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [asking, index, round])

  const mine = responses.current[index]
  return (
    <section className="panel play">
      <header>
        <span className="num">{index + 1}</span>
        <span className="say">{SAY[round]}</span>
        <span className="left">남은 문항 {QUESTIONS - Math.max(0, index - lead)}</span>
        {/* 마지막 1초는 연한 빨강, 0초는 진한 빨강 (녹화와 같음) */}
        <span className={`timer ${left === 0 ? 'zero' : left === 1 ? 'low' : ''}`}>{left}</span>
      </header>
      <div className={`bar ${left <= 1 ? 'low' : ''}`}>
        <i key={`${index}-${blank}`} style={{ animationDuration: `${SHOW_MS}ms` }} className={blank ? '' : 'run'} />
        {/* 응답 완료 표: 답한 순간 막대 끝이 있던 자리. 판 끝에서 잘리지 않게 3~95% 안으로 */}
        {mine && !blank && <span className="done" style={{ left: `${Math.min(95, Math.max(3, (mine.ms / SHOW_MS) * 100))}%` }}>응답완료</span>}
      </div>
      <h2>{index < lead ? '제시되는 도형을 기억해 주세요.' : askText(round)}</h2>
      <Stage round={round} shape={seq[index]} picked={picked} wait={index < lead} blank={blank} />
    </section>
  )
}

function Result({ results, onRetry, onExit }: { results: RoundResult[]; onRetry: () => void; onExit: () => void }) {
  return (
    <section className="panel result">
      <h2>결과</h2>
      {results.map((r) => {
        const marks = score(r)
        return (
          <div key={r.round} className="result">
            <h3>라운드 {r.round} · {marks.filter(Boolean).length} / {marks.length}</h3>
            {/* 도형을 나온 순서대로 늘어놓아, 틀린 문항에서 2번째 · 3번째 전이 무엇이었는지 바로 보이게 한다 */}
            <div className="cells">
              {r.seq.map((s, i) => {
                const right = answerOf(r.seq, i, r.round)
                const mine = r.responses[i]
                const ok = right && mine?.answer === right
                return (
                  <div key={i} className={`cell ${right ? (ok ? 'ok' : 'bad') : ''}`}>
                    <small>{i + 1}</small>
                    <Shape id={s} size={44} />
                    <b>{right ? `정답 ${LABEL[right]}` : '기억'}</b>
                    {right && <em>{mine ? `내 답 ${LABEL[mine.answer]} · ${(mine.ms / 1000).toFixed(1)}초` : '무응답'}</em>}
                  </div>
                )
              })}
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
