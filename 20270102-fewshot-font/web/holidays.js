// 대한민국 공휴일 계산. 인터넷이나 해마다 고쳐야 하는 목록 없이 규칙으로 구한다.
// 규칙: 관공서의 공휴일에 관한 규정. 노동절과 제헌절은 2026년부터 공휴일이다.
// shortcut: 지금 규칙을 모든 해에 똑같이 적용하고 선거일·임시공휴일은 모른다. 지난 해의 정확한 달력이나 그런 날이 필요하면 목록을 더한다.

// 음력 날짜가 양력 며칠인지 찾는다 [JS Intl]. 'dangi'는 브라우저에 들어 있는 한국 음력이다.
function lunarDates(year) {
  const format = new Intl.DateTimeFormat("en-u-ca-dangi", { month: "numeric", day: "numeric", timeZone: "UTC" });
  const found = {};
  if (format.resolvedOptions().calendar !== "dangi") return found;
  for (let day = 1; day <= 366; day++) {
    const date = new Date(Date.UTC(year, 0, day, 12));
    const part = Object.fromEntries(format.formatToParts(date).map(p => [p.type, p.value]));
    found[`${part.month}-${part.day}`] ??= date;             // 윤달은 월이 "4bis"처럼 나와서 섞이지 않는다
  }
  return found;
}

// 그해 공휴일을 "월-일" 모음으로 돌려준다. 대체공휴일도 들어 있다.
function holidays(year) {
  const DAY = 86400000, key = t => `${new Date(t).getUTCMonth() + 1}-${new Date(t).getUTCDate()}`;
  const at = (m, d) => Date.UTC(year, m - 1, d, 12), week = t => new Date(t).getUTCDay();
  const lunar = lunarDates(year);
  const blocks = [lunar["1-1"], lunar["8-15"]].filter(Boolean).map(d => [-1, 0, 1].map(i => +d + i * DAY));     // 설날·추석은 앞뒤로 3일
  const single = [at(3, 1), at(5, 5), at(8, 15), at(10, 3), at(10, 9), at(12, 25)];
  if (year >= 2026) single.push(at(5, 1), at(7, 17));
  if (lunar["4-8"]) single.push(+lunar["4-8"]);              // 부처님오신날
  const all = [at(1, 1), at(6, 6), ...single, ...blocks.flat()];                 // 신정과 현충일은 대체공휴일이 없다
  const off = new Set(all.map(key)), overlap = t => all.filter(o => o === t).length > 1;

  const starts = blocks.filter(b => b.some(t => week(t) === 0 || overlap(t))).map(b => b[2]);    // 설날·추석은 일요일과 겹칠 때만 (토요일은 아님)
  for (const t of new Set(single)) if (!blocks.flat().includes(t) && (week(t) % 6 === 0 || overlap(t))) starts.push(t);
  for (let t of starts.sort((a, b) => a - b)) {              // 그다음 첫 평일이 대체공휴일
    while (off.has(key(t)) || week(t) % 6 === 0) t += DAY;
    off.add(key(t));
  }
  return off;
}
