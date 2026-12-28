import { useEffect, useState } from 'react'
import { NBack } from './games/NBackGame'
import { Hide } from './games/HideGame'
import { Rotate } from './games/RotateGame'
import { Meet } from './games/MeetGame'
import { Rps } from './games/RpsGame'
import { Tap } from './games/TapGame'
import { Road } from './games/RoadGame'
import { Potion } from './games/PotionGame'
import { Count } from './games/CountGame'
import { loadAttempts } from './games/history'
import { Records } from './games/Records'

// 첫 화면: 연습할 과제를 고른다. 과제가 늘면 이 목록에 한 줄씩 더한다.
const GAMES = [{ id: 'nback', name: '도형 순서 기억하기', tag: '작업기억', ready: true }, { id: 'hide', name: '위치 기억하기', tag: '작업기억', ready: true }, { id: 'rotate', name: '도형 돌리기', tag: '공간능력', ready: true }, { id: 'meet', name: '약속 맞추기', tag: '작업기억', ready: true }, { id: 'rps', name: '가위바위보', tag: '인지능력', ready: true }, { id: 'tap', name: '숫자 누르기', tag: '인지제어', ready: true }, { id: 'road', name: '길 만들기', tag: '계획능력', ready: true }, { id: 'potion', name: '약 만들기', tag: '학습능력', ready: true }, { id: 'count', name: '개수 비교하기', tag: '인지능력', ready: true }]

export default function App() {
  // 화면마다 주소(#/records, #/nback …)를 둔다. 뒤로 가기 · 새로 고침 · 바로 열기가 된다 [Web API: location.hash, hashchange]
  const [game, setPage] = useState(() => location.hash.slice(2) || null)
  useEffect(() => {
    const onHash = () => setPage(location.hash.slice(2) || null)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const setGame = (id: string | null) => (location.hash = id ? `/${id}` : '/')
  if (game === 'nback') return <main><NBack onExit={() => setGame(null)} /></main>
  if (game === 'records') return <main><Records games={GAMES} onExit={() => setGame(null)} /></main>
  if (game === 'rotate') return <main><Rotate onExit={() => setGame(null)} /></main>
  if (game === 'road') return <main><Road onExit={() => setGame(null)} /></main>
  if (game === 'potion') return <main><Potion onExit={() => setGame(null)} /></main>
  if (game === 'count') return <main><Count onExit={() => setGame(null)} /></main>
  if (game === 'rps') return <main><Rps onExit={() => setGame(null)} /></main>
  if (game === 'tap') return <main><Tap onExit={() => setGame(null)} /></main>
  if (game === 'meet') return <main><Meet onExit={() => setGame(null)} /></main>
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
