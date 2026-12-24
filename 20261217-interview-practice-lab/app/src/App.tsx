import { useState } from 'react'
import { NBack } from './games/NBackGame'
import { Hide } from './games/HideGame'
import { loadAttempts } from './games/history'
import { Records } from './games/Records'

// 첫 화면: 연습할 과제를 고른다. 과제가 늘면 이 목록에 한 줄씩 더한다.
const GAMES = [{ id: 'nback', name: '도형 순서 기억하기', tag: '작업기억', ready: true }, { id: 'hide', name: '위치 기억하기', tag: '작업기억', ready: true }]

export default function App() {
  const [game, setGame] = useState<string | null>(null)
  if (game === 'nback') return <main><NBack onExit={() => setGame(null)} /></main>
  if (game === 'records') return <main><Records games={GAMES} onExit={() => setGame(null)} /></main>
  if (game === 'hide') return <main><Hide onExit={() => setGame(null)} /></main>
  return (
    <main>
      <section className="panel home">
        <h1>게임형 과제 연습 <button className="btn ghost" onClick={() => setGame('records')}>내 연습 기록</button></h1>
        <div className="tiles">
          {GAMES.map((g) => {
            const last = loadAttempts(g.id).at(-1) // 가장 최근 기록 하나만 타일에 보인다 [Web API: localStorage]
            return (
              <button key={g.id} className="tile" disabled={!g.ready} onClick={() => setGame(g.id)}>
                <b>{g.name}</b>
                <div className="icon" />
                <span>{!g.ready ? '준비 중' : last ? `${g.tag} · 최근 ${last.correct}/${last.total}` : g.tag}</span>
              </button>
            )
          })}
        </div>
      </section>
    </main>
  )
}
