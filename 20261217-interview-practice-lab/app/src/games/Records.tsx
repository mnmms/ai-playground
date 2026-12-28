import { useState } from 'react'
import { type Attempt, loadAttempts, removeAttempt } from './history'
import { avgMsOf, groupBy, noAnswerOf, rateOf, summarize } from './stats'

// 내 연습 기록 대시보드 (사용자 2026-12-25: 시안 D1 "한 화면", 그래프는 라이브러리 없이 직접).
// 위에서부터 과제 고르기 → 요약 숫자 → 정답률 추이 + 반응 시간 추이 → 판 목록 + 약한 곳(위치 기억하기는 확신도별 정답률도).
// 새로 저장하는 것은 없고, 게임이 끝날 때 남긴 기록을 읽기만 한다. [Web API: localStorage]
type Game = { id: string; name: string }
const COLOR: Record<string, string> = { nback: '#00a37a', hide: '#6b74c4' } // 과제마다 선 · 점 색
const colorOf = (id: string) => COLOR[id] ?? '#00a37a'
// 문항 종류(과제마다 남기는 kind)를 화면 이름으로. "r2-three" → "라운드 2 · 3번째 전"처럼 조각마다 바꾼다
const PART: Record<string, string> = { none: '다름', two: '2번째 전', three: '3번째 전', me: '내 손', them: '상대 손', found: '찾음', missed: '못 찾음', first: '앞 절반', second: '뒤 절반' }
const labelOf = (kind: string) => kind.split('-').map((s) => PART[s] ?? s.replace(/^r(\d)$/, '라운드 $1').replace(/^cars(\d)$/, '탈것 $1대').replace(/^diff(\d)$/, '차이 $1개')).join(' · ')
const WEAK = 60 // 이 정답률(%) 밑이면 약한 곳으로 빨갛게

export function Records({ games, onExit }: { games: Game[]; onExit: () => void }) {
  const [, redraw] = useState(0) // 기록을 지운 뒤 다시 읽게 한다 [React: useState]
  const byGame = games.map((g) => ({ ...g, list: loadAttempts(g.id) }))
  // 과제를 하나 골라 그 과제의 기록만 본다 (선이 여러 개 겹치면 변화를 읽을 수 없어서). 처음에는 가장 최근에 한 과제
  const latest = byGame.flatMap((g) => g.list).sort((a, b) => b.at.localeCompare(a.at))[0]?.game ?? games[0].id
  const [pick, setPick] = useState(latest)
  const all = byGame.find((g) => g.id === pick)!.list
  const picked = byGame.find((g) => g.id === pick)!
  const timed = all.filter((a) => avgMsOf(a) !== null) // 반응 시간은 문항 기록이 있는 판만
  const sum = summarize(all)
  // 문항 기록(items)은 2026-12-25부터라 예전 판은 약한 곳 · 확신도 계산에서 저절로 빠진다
  const items = all.flatMap((a) => a.items ?? [])
  const kinds = groupBy(items, (it) => it.kind)
  const sure = groupBy(items, (it) => (it.sure ? String(it.sure) : undefined))
  const nameOf = (id: string) => games.find((g) => g.id === id)?.name ?? id
  const remove = (a: Attempt) => {
    const when = new Date(a.at).toLocaleString('ko-KR')
    // 연습이 아니었던 판을 지운다. 되돌릴 수 없어 한 번 묻는다 [Web API: confirm]
    if (confirm(`${nameOf(a.game)} ${when} 기록(${a.correct}/${a.total})을 지울까요?`)) (removeAttempt(a), redraw((n) => n + 1))
  }

  return (
    <section className="panel dash">
      <header><h2>내 연습 기록</h2><button className="btn ghost" onClick={onExit}>목록</button></header>

      <div className="picks">
        {byGame.map((g) => <button key={g.id} className={g.id === pick ? 'on' : ''} onClick={() => setPick(g.id)}>{g.name}<small>{g.list.length}</small></button>)}
      </div>

      <div className="strip">
        <div><b>{sum.count}</b><span>연습한 판</span></div>
        <div><b>{sum.days}</b><span>연습한 날</span></div>
        <div><b>{sum.last7}</b><span>최근 7일</span></div>
        <div className="hl"><b>{sum.rate === null ? '-' : `${sum.rate}%`}</b><span>정답률</span></div>
      </div>

      <div className="cols">
        <div>
          <h3>정답률 추이</h3>
          {all.length === 0 ? <p className="none">아직 기록이 없어요.</p> : <Trend label="정답률 추이" lines={[picked]} />}
        </div>
        <div>
          <h3>반응 시간 추이 (초)</h3>
          {timed.length === 0 ? <p className="none">새로 하는 판부터 그려져요.</p> : <Trend label="반응 시간 추이" lines={[{ ...picked, list: timed }]} of={(a) => avgMsOf(a)! / 1000} max={Math.ceil(Math.max(...timed.map((a) => avgMsOf(a)! / 1000)))} show={(v) => `${v.toFixed(1)}초`} />}
        </div>
      </div>

      <div className="cols">
        <div>
          <h3>판 목록</h3>
          {all.length === 0 ? <p className="none">아직 기록이 없어요.</p> : (
            <div className="list">{/* 판이 늘어도 화면 높이가 그대로이게 고정 높이 안에서 스크롤 (사용자 2026-12-25) [CSS: overflow] */}
            <table>
              <tbody>
                {[...all].sort((a, b) => b.at.localeCompare(a.at)).map((a) => {
                  const ms = avgMsOf(a)
                  const miss = noAnswerOf(a)
                  return (
                    <tr key={a.game + a.at}>
                      <td><i className="dot" style={{ background: colorOf(a.game) }} />{nameOf(a.game)}</td>
                      <td>{new Date(a.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                      <td>{a.correct} / {a.total}</td>
                      <td>{ms === null ? '-' : `${(ms / 1000).toFixed(1)}초`}</td>
                      <td>{miss === null ? '-' : `무응답 ${miss}`}</td>
                      <td><button className="x" aria-label="이 기록 지우기" onClick={() => remove(a)}>✕</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          )}
        </div>
        <div>
          <h3>어디가 약한지</h3>
          {items.length === 0 ? <p className="none">새로 하는 판부터 문항 종류별로 모여요.</p> : (
            <div className="weak">
              {Object.keys(kinds).sort().map((k) => {
                const label = labelOf(k)
                const r = Math.round((kinds[k].ok / kinds[k].total) * 100)
                return (
                  <div key={k} className={r < WEAK ? 'bad' : ''}>
                    <span>{label}</span>
                    {/* 막대 길이 = 정답률. CSS 너비로만 그린다 [CSS] */}
                    <div className="t"><i style={{ width: `${r}%` }} /></div>
                    <b>{r}%</b>
                  </div>
                )
              })}
            </div>
          )}
          {pick === 'hide' && Object.keys(sure).length > 0 && (
            <>
              <h3>확신도별 정답률</h3>
            <div className="sure">
              {['1', '2', '3', '4'].map((k) => {
                const r = sure[k] ? Math.round((sure[k].ok / sure[k].total) * 100) : 0
                return <div key={k}><b>{sure[k] ? `${r}%` : ''}</b><i style={{ height: `calc((100% - 44px) * ${r / 100})` }} />{/* 위 % 글자 · 아래 번호 자리(44px)를 빼고 높이를 나눈다 [CSS: calc] */}<span>{k}</span></div>
              })}
            </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

// 과제마다 판 순서대로 정답률을 잇는 선. 라이브러리 없이 SVG polyline으로 그린다 [SVG]
// 가로: 날짜 축 (사용자 2026-12-25), 세로: 0 ~ max
// of = 판 하나를 세로 값으로, max = 세로 축 끝, show = 말풍선에 쓸 값 글자 (정답률 · 반응 시간이 같은 그림을 쓴다)
function Trend({ lines, label, of = rateOf, max = 100, show = (v) => `${v}%` }: { lines: (Game & { list: Attempt[] })[]; label: string; of?: (a: Attempt) => number; max?: number; show?: (v: number) => string }) {
  const W = 540, H = 230, L = 40, R = 400, T = 20, B = 196 // 그림 폭을 칸 폭과 비슷하게 잡아 글씨가 줄어들지 않게 한다. 오른쪽 140px은 선 끝 이름표 자리, 아래 34px은 날짜 자리
  const ts = lines.flatMap((g) => g.list.map((a) => new Date(a.at).getTime()))
  const t0 = Math.min(...ts), t1 = Math.max(...ts)
  const x = (iso: string) => (t1 > t0 ? L + ((new Date(iso).getTime() - t0) / (t1 - t0)) * (R - L) : (L + R) / 2)
  // 날짜 눈금: 판이 있는 날마다 그날 첫 판 자리에. 앞 눈금과 44px보다 가까우면 글자가 겹쳐서 건너뛴다
  const ticks: { x: number; label: string }[] = []
  for (const a of lines.flatMap((g) => g.list).sort((p, q) => p.at.localeCompare(q.at))) {
    const d = new Date(a.at)
    const label = `${d.getMonth() + 1}.${d.getDate()}`
    if (ticks.at(-1)?.label === label || (ticks.length && x(a.at) - ticks.at(-1)!.x < 44)) continue
    ticks.push({ x: x(a.at), label })
  }
  const y = (v: number) => B - (v / max) * (B - T)
  // 마우스를 올린(또는 Tab으로 고른) 점: 그 판의 날짜 · 맞힌 수 · 정답률을 말풍선으로 (사용자 2026-12-28) [React: useState]
  const [hover, setHover] = useState<{ x: number; y: number; name: string; color: string; a: Attempt } | null>(null)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="trend" role="img" aria-label={label}>
      {[0, max / 2, max].map((r) => (
        <g key={r}><line x1={L} x2={R} y1={y(r)} y2={y(r)} /><text x={L - 8} y={y(r) + 4} textAnchor="end">{r}</text></g>
      ))}
      {ticks.map((t) => <text key={t.label} x={t.x} y={B + 22} textAnchor="middle">{t.label}</text>)}
      {(() => {
        const drawn = lines.filter((g) => g.list.length).map((g) => {
          const list = [...g.list].sort((p, q) => p.at.localeCompare(q.at))
          return { g, list, pts: list.map((a) => [x(a.at), y(of(a))]) }
        })
        // 선 끝 오른쪽 이름표가 서로 겹치지 않게 위에서부터 16px 이상 띄운다 (끝 점이 가까운 과제가 있어서)
        const tags = drawn.map((d) => d.pts.at(-1)![1] + 5).sort((a, b) => a - b)
        for (let i = 1; i < tags.length; i++) tags[i] = Math.max(tags[i], tags[i - 1] + 16)
        const order = [...drawn].sort((a, b) => a.pts.at(-1)![1] - b.pts.at(-1)![1])
        return drawn.map((d) => {
          const [lx, ly] = d.pts.at(-1)!
          return (
            <g key={d.g.id} style={{ color: colorOf(d.g.id) }}>
              <polyline points={d.pts.map((p) => p.join(',')).join(' ')} />
              <circle cx={lx} cy={ly} r={6} />
              {/* 선 끝에 과제 이름을 붙여 범례 줄 없이 어느 선인지 보이게 */}
              <text x={R + 16} y={tags[order.indexOf(d)]} className="name">{/* 날짜 축이라 마지막 판이 오른쪽 끝이 아닐 수 있어, 이름표는 그래프 오른쪽 한 줄에 모은다 */}{d.g.name}</text>
            </g>
          )
        })
      })()}
      {/* 점마다 보이지 않는 넓은 원을 깔아 마우스가 잘 걸리게 한다. 꾸밈은 index.css 대신 style로 (다른 작업이 그 파일을 고치는 중이고, .trend circle · text 규칙보다 앞서야 해서) [SVG] */}
      {lines.filter((g) => g.list.length).map((g) =>
        [...g.list].sort((p, q) => p.at.localeCompare(q.at)).map((a) => {
          const px = x(a.at), py = y(of(a))
          const show = () => setHover({ x: px, y: py, name: g.name, color: colorOf(g.id), a })
          return <circle key={g.id + a.at} cx={px} cy={py} r={11} style={{ fill: 'transparent', outline: 'none' }} tabIndex={0} aria-label={`${g.name} ${new Date(a.at).toLocaleString('ko-KR')} ${a.correct}/${a.total}`}
            onMouseEnter={show} onFocus={show} onMouseLeave={() => setHover(null)} onBlur={() => setHover(null)} />
        }),
      )}
      {hover && (() => {
        const w = 226, h = 50
        // 말풍선이 그래프 밖으로 나가지 않게: 오른쪽 끝이면 점 왼쪽에, 위가 모자라면 점 아래에
        const bx = hover.x + 14 + w > W ? hover.x - 14 - w : hover.x + 14
        const by = hover.y - h - 10 < 0 ? hover.y + 12 : hover.y - h - 10
        const when = new Date(hover.a.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })
        return (
          <g pointerEvents="none">
            <circle cx={hover.x} cy={hover.y} r={7} style={{ fill: hover.color, stroke: '#fff', strokeWidth: 3 }} />
            <rect x={bx} y={by} width={w} height={h} rx={10} fill="#26282c" opacity={0.92} />
            <text x={bx + 12} y={by + 20} style={{ fill: '#fff', fontSize: 13, fontWeight: 700 }}>{hover.name}</text>
            <text x={bx + 12} y={by + 38} style={{ fill: '#d6d9de', fontSize: 12 }}>{when} · {hover.a.correct} / {hover.a.total} · {show(of(hover.a))}</text>
          </g>
        )
      })()}
    </svg>
  )
}
