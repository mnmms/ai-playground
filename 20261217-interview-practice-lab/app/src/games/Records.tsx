import { loadAttempts } from './history'

// 내 연습 기록: 과제마다 판별 맞힌 비율을 막대로 늘어놓는다 (사용자 2026-12-25).
// 새로 저장하는 것은 없고, 게임이 끝날 때 남긴 기록을 읽기만 한다. [Web API: localStorage]
export function Records({ games, onExit }: { games: { id: string; name: string }[]; onExit: () => void }) {
  return (
    <section className="panel result">
      <h2>내 연습 기록</h2>
      {games.map((g) => {
        const list = loadAttempts(g.id)
        const rates = list.map((a) => Math.round((a.correct / a.total) * 100))
        return (
          <div key={g.id}>
            <h3>{g.name}{list.length > 0 && ` · ${list.length}번 · 최고 ${Math.max(...rates)}% · 최근 ${rates.at(-1)}%`}</h3>
            {list.length === 0 ? <p className="none">아직 기록이 없어요.</p> : (
              <div className="bars">
                {list.map((a, i) => {
                  const d = new Date(a.at)
                  return (
                    <div key={i} title={`${d.toLocaleString('ko-KR')} · ${a.correct} / ${a.total}`}>
                      <b>{a.correct}/{a.total}</b>
                      <i style={{ height: `${rates[i]}%` }} />
                      <small>{d.getMonth() + 1}.{d.getDate()}</small>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
      <div className="row"><button className="btn ghost" onClick={onExit}>목록</button></div>
    </section>
  )
}
