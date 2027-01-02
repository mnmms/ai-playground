// 그리기 담당. 글귀와 달력 모두 여기서 그린다.
// 미리보기, PNG, PDF가 전부 이 함수들을 쓰므로 화면에서 본 그대로 저장되고 인쇄된다.
// 길이 단위: 라벨 가로를 900으로 본 값. 실제 픽셀 크기는 scale을 곱해 정한다.

const FONT = '"MyLabel"';
const fontOf = (px, heavy) => `${heavy ? "bold " : ""}${px}px ${FONT}`;    // 굵게는 따로 만든 굵은 폰트를 쓴다. 획을 덧그리면 "월" 같은 글자가 뭉친다
const W = 900;
const WEEKDAYS = "일월화수목금토";

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));          // "#1b191c" → [27, 25, 28]
const brightness = hex => { const [r, g, b] = rgb(hex); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };   // 0 검정 ~ 1 흰색

// 글꼴과 자간을 함께 정한다. space는 글자 크기에 대한 비율이라 크기를 바꿔도 간격이 같이 커진다 [Canvas letterSpacing]
// shortcut: letterSpacing이 없는 오래된 브라우저에서는 자간이 0으로 보인다, 필요해지면 글자를 하나씩 그린다
function setFont(ctx, px, heavy, space = 0) {
  ctx.font = fontOf(px, heavy);
  ctx.letterSpacing = px * space + "px";
}

function makeCanvas(w, h) {        // [Canvas] 화면에 안 보이는 작업용 캔버스
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// ---------- 글자 배치 ----------

// 한 줄을 폭에 맞게 나눈다. 띄어쓰기에서 먼저 끊고, 한 단어가 너무 길면 글자에서 끊는다.
function wrap(ctx, text, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width <= width) { line = next; continue; }
    if (line) lines.push(line);
    line = "";
    for (const ch of word) {
      if (line && ctx.measureText(line + ch).width > width) { lines.push(line); line = ""; }
      line += ch;
    }
  }
  lines.push(line);
  return lines;
}

// ①~⑳은 폰트에 있고, 21번부터는 "21."로 쓴다.
const number = n => n <= 20 ? String.fromCodePoint(0x2460 + n - 1) : n + ".";

// 글귀 라벨. 크기와 간격은 실제 라벨 사진에서 잰 값이다.
function layoutLabel({ title, body, mark, size, titleSpace = 0, bodySpace = 0, titleHeavy, bodyHeavy, titleX, titleY, titleScale, bodyX, bodyY }) {
  const ctx = makeCanvas(1, 1).getContext("2d");
  const items = [];
  const left = 104, right = 60;
  let y = 112, wide = 0;                                     // wide: 제목에서 가장 긴 줄의 폭
  const titles = title.trim() ? title.trim().split("\n") : [];
  titles.forEach((text, i) => {
    let px = i ? 52.5 : 60;                                  // 둘째 줄부터는 조금 작게
    setFont(ctx, px, titleHeavy, titleSpace);
    const full = ctx.measureText(text).width, fit = Math.min(1, 760 / full);    // 긴 제목은 줄여서 한 줄에 넣는다
    px *= fit;
    wide = Math.max(wide, full * fit);
    items.push({ text, x: W / 2, y: y + 54, px, align: "center", title: true, heavy: titleHeavy, space: titleSpace, bold: titleHeavy ? 0 : 1.2 });
    y += 66;
  });
  if (titles.length) y += 63;
  const bodyTop = y;
  let bodyWide = 0;
  const px = 48 * size, step = 57.5 * size;
  setFont(ctx, px, bodyHeavy, bodySpace);
  let n = 0;
  const count = body.split("\n").filter(l => l.trim()).length;
  const widest = Math.max(0, ...Array.from({ length: count }, (_, i) => ctx.measureText(i + 1 + ". ").width));
  for (const raw of body.replace(/\s+$/, "").split("\n")) {
    const head = !raw.trim() || mark === "none" ? "" : (mark === "dash" ? "-" : mark === "dot" ? "•" : mark === "plain" ? ++n + "." : number(++n)) + " ";   // 빈 줄에는 안 붙인다
    const indent = head && mark === "plain" ? widest : ctx.measureText(head).width;    // 숫자마다 폭이 달라서 가장 넓은 번호에 글 시작 위치를 맞춘다
    wrap(ctx, raw, W - left - right - indent).forEach((text, i) => {
      if (head && !i) items.push({ text: head, x: left, y: y + step * 0.79, px, heavy: bodyHeavy, space: bodySpace });
      items.push({ text, x: left + indent, y: y + step * 0.79, px, heavy: bodyHeavy, space: bodySpace });      // 이어지는 줄은 앞 표시만큼 들여쓴다
      bodyWide = Math.max(bodyWide, indent + ctx.measureText(text).width);
      y += step;
    });
  }
  const height = Math.max(W, y + 90);
  const shift = (height - (y + 90)) / 2;                     // 글이 짧으면 세로 가운데로
  items.forEach(i => { i.y += shift; });
  const titleLines = items.slice(0, titles.length), bodyLines = items.slice(titles.length);
  const tall = 66 * titles.length;
  return {
    height, items,
    title: titles.length ? place(titleLines, { homeX: W / 2, homeY: 112 + tall / 2 + shift, wide, tall, height, dx: titleX, dy: titleY, scale: titleScale }) : null,
    body: bodyWide ? place(bodyLines, { homeX: left + bodyWide / 2, homeY: (bodyTop + y) / 2 + shift, wide: bodyWide, tall: y - bodyTop, height, dx: bodyX, dy: bodyY, scale: 1 }) : null,
  };
}

// 제목이나 글귀 묶음을 끌어 놓은 만큼 옮기고 키운다. 라벨 밖으로는 못 나가게 한다.
// homeX, homeY: 옮기기 전 묶음의 가운데. up, down: 가운데에서 글자가 실제로 보이는 위 끝, 아래 끝까지(여백을 눈에 보이는 대로 맞추는 데 쓴다)
function place(lines, { homeX, homeY, wide, tall, height, dx, dy, scale }) {
  scale = Math.min(scale, (W - 20) / wide, (height - 20) / tall);
  const w = wide * scale, h = tall * scale;
  const inside = (v, half, max) => Math.min(Math.max(v, half), max - half);
  const cx = inside(homeX + dx, w / 2, W), cy = inside(homeY + dy, h / 2, height);
  const ctx = makeCanvas(1, 1).getContext("2d");
  let top = height, bottom = 0;
  for (const line of lines) {
    line.x = cx + (line.x - homeX) * scale;
    line.y = cy + (line.y - homeY) * scale;
    line.px *= scale;
    if (!line.text.trim()) continue;
    setFont(ctx, line.px, line.heavy, line.space);
    const size = ctx.measureText(line.text);
    top = Math.min(top, line.y - size.actualBoundingBoxAscent);
    bottom = Math.max(bottom, line.y + size.actualBoundingBoxDescent);
  }
  return { cx, cy, w, h, homeX, homeY, up: cy - top, down: bottom - cy };
}

// 정사각형 달력. 작게 인쇄해도 읽히도록 칸 선을 빼고 숫자를 크게 둔다.
function layoutCalendar({ year, month, memo, memoSpace = 0, red, showHolidays, heavy }) {
  const items = [];
  const off = showHolidays ? holidays(year) : new Set();
  const first = new Date(year, month - 1, 1).getDay();       // 1일의 요일 (0 = 일요일) [JS]
  const days = new Date(year, month, 0).getDate();           // 다음 달 0일 = 이번 달 마지막 날
  const weeks = Math.ceil((first + days) / 7);
  const x = d => 117 + d * 111;
  // 같은 크기로 쓰면 "월"이 숫자보다 1.24배 높고 아래로도 내려온다. 그렇다고 높이를 똑같이 맞추면 획이 가늘어 더 작아 보인다.
  // 그래서 0.9배로 줄이고, 숫자 높이의 가운데에 맞춰 따로 그린다.
  const ctx = makeCanvas(1, 1).getContext("2d"), px = 104, small = px * 0.9;
  setFont(ctx, px);
  items.push({ text: String(month), x: 82, y: 156, px });
  items.push({ text: "월", x: 82 + ctx.measureText(month).width, y: 156 - (px * 1448 - small * 1466) / 4096, px: small });    // 폰트에서 잰 값: "1"은 높이 1448, "월"은 1628에서 -162까지(합 1466)
  items.push({ text: String(year), x: 818, y: 156, px: 52, align: "right" });
  [...WEEKDAYS].forEach((text, d) =>
    items.push({ text, x: x(d), y: 260, px: 42, align: "center", red: red && !d }));
  // 아래 글귀: 한 줄이면 크게, 길면 조금 작게 세 줄까지 나눈다. 자간을 넓혀 세 줄을 넘으면 들어갈 때까지 줄인다.
  let parts = memo.split("\n").map(t => t.trim()).filter(Boolean), memoPx = 42, lines;
  if (parts.length > 3) parts = [parts.join(" ")];           // 줄바꿈이 많으면 이어 붙여서 다시 나눈다
  const split = () => { setFont(ctx, memoPx, heavy, memoSpace); lines = parts.flatMap(t => wrap(ctx, t, 740)); };
  split();
  if (lines.length > 1) for (memoPx = 36, split(); lines.length > 3; memoPx--, split());
  const gap = memoPx * 1.35, last = lines.length > 1 ? 848 : 836, memoTop = last - (lines.length - 1) * gap;
  const top = 352, bottom = lines.length ? memoTop - 92 : 808;
  const step = Math.min(108, (bottom - top) / (weeks - 1));  // 4주·5주·6주인 달 모두 칸을 채운다
  for (let day = 1; day <= days; day++) {
    const cell = first + day - 1;
    items.push({ text: String(day), x: x(cell % 7), y: top + Math.floor(cell / 7) * step, px: 54,
      align: "center", red: (red && cell % 7 === 0) || off.has(`${month}-${day}`) });
  }
  lines.forEach((text, i) => items.push({ text, x: W / 2, y: memoTop + i * gap, px: memoPx, align: "center", space: memoSpace }));
  items.slice(2).forEach(i => { i.heavy = heavy; });         // 맨 앞의 "1월"은 이미 커서 그대로 둔다
  return { height: W, items, soften: 0.5 };                  // 요일 글자가 작아서 번짐을 절반만 준다. 다 주면 "월"이 뭉친다
}

// ---------- 잉크 번짐 ----------

// 상자 흐림을 세 번 하면 가우시안 흐림과 거의 같다. ctx.filter는 사파리에서 안 될 수 있어 직접 계산한다.
function blur(src, w, h, sigma) {
  // 반올림하면 번짐이 0, 1, 2단계로만 바뀌고 창 크기마다 달라 보인다. 그래서 맨 끝 칸을 edge(0~1)만큼만 섞어 소수까지 맞춘다.
  const v = sigma * sigma / 3;                               // 세 번 나눠 흐리므로 한 번에 필요한 퍼짐(분산)
  const r = Math.floor((Math.sqrt(1 + 12 * v) - 1) / 2);
  const edge = (2 * r + 1) * (v - r * (r + 1) / 3) / (2 * ((r + 1) ** 2 - v)), size = 2 * r + 1 + 2 * edge;
  let a = src, b = new Float32Array(src.length);
  const pass = (count, length, stepLine, step) => {
    for (let l = 0; l < count; l++) {
      const o = l * stepLine;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += a[o + Math.min(length - 1, Math.max(0, i)) * step];
      for (let i = 0; i < length; i++) {
        const next = a[o + Math.min(length - 1, i + r + 1) * step];
        b[o + i * step] = (sum + edge * (next + a[o + Math.max(0, i - r - 1) * step])) / size;
        sum += next - a[o + Math.max(0, i - r) * step];
      }
    }
    [a, b] = [b, a];
  };
  for (let i = 0; i < 3; i++) { pass(h, w, w, 1); pass(w, h, 1, w); }
  return a;
}

// 천에 스며든 정도가 자리마다 조금씩 다르게 보이도록 쓰는 부드러운 무늬. 늘 같은 모양이 나온다.
// 같은 자리(정수 x, y)에서 늘 같은 0~1 값. 천을 그릴 때 수천만 번 부르므로 정수 곱셈으로 빠르게 섞는다 [JS Math.imul]
const random = (x, y) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
};
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const top = random(i, j) * (1 - u) + random(i + 1, j) * u;
  const low = random(i, j + 1) * (1 - u) + random(i + 1, j + 1) * u;
  return top * (1 - v) + low * v - 0.5;
}

// 천의 골 높이. 솟은 실은 +, 골 사이는 -로, 라벨 가로 w픽셀에 맞춘 정사각형 한 조각이다.
// 천 그림과 같은 조각에서 읽어야 번짐이 골과 정확히 겹친다. 막대를 끌 때마다 다시 계산하지 않게 마지막 것을 기억해 둔다.
let ridge = { w: 0 };
function ridges(w, scale) {
  if (ridge.w === w) return ridge.map;
  const ctx = makeCanvas(w, w).getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(weaveTile(), 0, 0, w, w);
  const px = ctx.getImageData(0, 0, w, w).data;
  let map = new Float32Array(w * w), sum = 0, square = 0;
  for (let i = 0; i < map.length; i++) map[i] = (px[i * 4] > 128 ? 1 : -1) * px[i * 4 + 3] / 255;
  map = blur(map, w, w, 0.9 * scale);                        // 올 하나하나가 아니라 골을 따라 번지게 살짝 흐린다
  for (const v of map) { sum += v; square += v * v; }
  const mean = sum / map.length, dev = Math.sqrt(square / map.length - mean * mean);
  for (let i = 0; i < map.length; i++) map[i] = Math.max(-2, Math.min(2, (map[i] - mean) / dev));
  ridge = { w, map };
  return map;
}

// 글자를 그린 뒤 천에 스민 것처럼 바꾼다: 흐리게 → 골마다 살짝 어긋나게 → 솟은 실에는 더, 골 사이에는 덜 묻게.
// amount: 0이면 또렷한 글자, 0.25면 라벨 사진과 비슷한 번짐, 1이면 결이 강하게 드러나는 번짐
function drawInk(target, items, scale, color, amount, ribs) {
  if (!items.length) return;
  const w = target.canvas.width, h = target.canvas.height;
  const layer = makeCanvas(w, h), ctx = layer.getContext("2d", { willReadFrequently: true });
  ctx.scale(scale, scale);
  ctx.lineJoin = "round";
  for (const t of items) {
    setFont(ctx, t.px, t.heavy, t.space);
    ctx.textAlign = t.align || "left";
    const x = t.align === "center" ? t.x + t.px * (t.space || 0) / 2 : t.x;    // 마지막 글자 뒤에도 자간이 붙어서, 가운데 맞춤이 그 절반만큼 밀린다
    ctx.fillText(t.text, x, t.y, t.max);
    if (t.bold) { ctx.lineWidth = t.bold; ctx.strokeText(t.text, x, t.y, t.max); }   // 굵기가 하나뿐이라 선을 더해 굵게
  }
  const image = ctx.getImageData(0, 0, w, h), px = image.data;
  let alpha = new Float32Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3] / 255;
  const start = Math.min(1, amount / 0.25);                  // 0에서 0.25까지 서서히 켠다
  const power = amount < 0.25 ? 0.8 * start : 0.8 + (amount - 0.25) * 1.2;
  const soft = amount > 0 ? blur(alpha, w, h, start * (1.05 + 0.3 * power) * scale) : alpha;
  const map = ribs && amount > 0 ? ridges(w, scale) : null;    // 천이 아니면 골 무늬 없이 번지기만 한다
  const rib = W / 80;                                        // 골 간격. weaveTile의 ribs와 같다
  const sway = Float32Array.from({ length: w }, (_, x) => noise(x / scale / 400, 3) * 6 + noise(x / scale / 80, 8) * 1.5);
  const at = (x, y) => soft[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    let a = soft[i];
    if (amount > 0 && a > 0.001) {                           // 글자에서 먼 곳은 건너뛴다. 화면 대부분이 빈 천이라 훨씬 빨라진다
      const ux = x / scale, uy = y / scale, b = map ? map[(y % w) * w + x] : 0;
      if (a < 0.999) {
        const row = Math.floor((uy + sway[x]) / rib + 80);
        const fx = x + (noise(ux / 26, map ? row * 7.3 : uy / 26) + noise(ux / 6, uy / 4) * 0.3) * power * scale;    // 골마다 좌우로 조금씩 어긋난다. 골이 없으면 부드럽게 이어진다
        const left = Math.floor(fx), part = fx - left, line = Math.round(y + noise(ux / 12, map ? row * 3.1 : uy / 12) * 0.6 * power * scale);
        a = at(left, line) * (1 - part) + at(left + 1, line) * part;
      }
      a = Math.min(1, Math.max(0, (a - (0.425 - b * 0.05 * power)) / 0.55 + 0.5));
      a = a * a * (3 - 2 * a);
      a *= Math.min(1, 1 - 0.055 * start + b * 0.022 * power + noise(ux / 14, uy / 14) * 0.04 * power);    // 잉크 안에 천 결이 살짝 비친다
    } else if (amount > 0) a = 0;
    px[i * 4] = color[0]; px[i * 4 + 1] = color[1]; px[i * 4 + 2] = color[2]; px[i * 4 + 3] = a * 255;
  }
  ctx.putImageData(image, 0, 0);
  target.drawImage(layer, 0, 0);
}

// ---------- 천 질감 ----------
// 천 한 조각(900x900)의 밝고 어두움만 담은 투명 그림. 색이 없어서 어떤 천 색 위에도 얹을 수 있다.
// 라벨 사진의 천처럼 도톰한 가로 골이 살짝 구불거리고, 골을 따라 작은 올이 은은하게 보인다. 계산이 오래 걸려 한 번만 만들어 다시 쓴다.
let weave = null;
function weaveTile() {
  if (weave) return weave;
  const size = W * 2, ribs = 80, tall = size / ribs, bead = size / 155;    // 사진에서 잰 값: 라벨 폭만큼의 높이에 골이 약 80줄, 올은 골 간격의 절반쯤
  weave = makeCanvas(size, size);
  const ctx = weave.getContext("2d"), image = ctx.createImageData(size, size), px = image.data;
  for (let x = 0; x < size; x++) {
    const sway = noise(x / 400, 3) * 12 + noise(x / 80, 8) * 3;    // 골의 구불거림. x로만 정해야 조각을 위아래로 이어도 어긋나지 않는다
    for (let y = 0; y < size; y++) {
      const at = (y + sway) / tall + ribs, row = Math.floor(at) % ribs;
      const v = at % 1 + noise(x / 26, row * 5.3) * 0.18;    // 골마다 가장자리가 조금씩 다르게 흔들린다
      const rib = 0.5 - 0.5 * Math.cos(Math.PI * 2 * v);    // 골 가운데는 밝고 골 사이는 어둡다. 부드럽게 이어져야 줄을 그은 것처럼 보이지 않는다
      const u = x / bead + random(row, 1) + noise(x / 45, row * 3.7) * 1.4;    // 올 간격도 일정하지 않게 한다. 일정하면 점무늬로 보인다
      const thread = Math.cos(Math.PI * 2 * u) * (0.6 + noise(x / 50, row * 2.1) * 1.2);
      const t = y / size, patch = noise(x / 300, y / 300) * (1 - t) + noise(x / 300, (y - size) / 300) * t;    // 큰 얼룩. 위아래 끝이 이어지게 섞는다
      const light = (rib - 0.85) * (0.13 + noise(x / 90, row * 7.9) * 0.05) + thread * (0.3 + rib * 0.7) * 0.075 + patch * 0.06 + (random(x, y) - 0.5) * 0.04;
      const i = (y * size + x) * 4, tone = light > 0 ? 255 : 45;
      px[i] = px[i + 1] = px[i + 2] = tone;
      px[i + 3] = Math.min(1, Math.abs(light)) * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return weave;
}

function drawFabric(ctx, height, scale) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = "high";                        // [Canvas] 작게 줄일 때 올이 물결무늬로 보이지 않게
  for (let y = 0; y < height; y += W) ctx.drawImage(weaveTile(), 0, y, W, W);
  ctx.restore();
}

// 전체 그리기. width는 결과의 가로 픽셀.
function draw(canvas, layout, width, { ink, titleInk, material, cloth, letter, holiday }) {
  const { paint, ribs } = MATERIALS[material];               // materials.js의 바탕 목록
  const scale = width / W;
  ink *= layout.soften ?? 1;
  canvas.width = Math.round(width);
  canvas.height = Math.round(layout.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = cloth;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (paint) paint(ctx, layout.height, scale);
  drawInk(ctx, layout.items.filter(i => i.title), scale, rgb(letter), titleInk, ribs);
  drawInk(ctx, layout.items.filter(i => !i.red && !i.title), scale, rgb(letter), ink, ribs);
  drawInk(ctx, layout.items.filter(i => i.red), scale, rgb(holiday), ink, ribs);
  return canvas;
}

// 바깥 색 위에 라벨을 올린 그림. 저장할 때 '바깥 색도 넣기'를 켜면 쓴다.
const MARGIN = 0.14;                                         // 바깥 색의 여백. 라벨 가로의 몇 배인지
function onBackground(label, color, material) {
  const pad = Math.round(label.width * MARGIN);
  const out = makeCanvas(label.width + pad * 2, label.height + pad * 2), ctx = out.getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, out.width, out.height);
  const { shadow } = MATERIALS[material];
  if (shadow) shadow(ctx, pad, pad, label.width, label.height);
  else {
    ctx.shadowColor = "rgba(0, 0, 0, .28)";                  // [Canvas] 화면 미리보기와 비슷한 그림자
    ctx.shadowBlur = label.width * 0.035;
    ctx.shadowOffsetY = label.width * 0.016;
  }
  ctx.drawImage(label, pad, pad);
  return out;
}
