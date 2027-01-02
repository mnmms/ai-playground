// 바탕 목록. 여기에 한 묶음을 더하면 화면의 '바탕' 목록, 미리보기, 저장, 이미지 이름에 모두 나온다.
//   name  : 화면과 이미지 이름에 쓰는 이름
//   color, letter : 처음 바탕색과 글자색. 바탕을 바꿀 때 색을 따로 고르지 않았으면 이 색으로 바뀐다
//   paint : 색을 칠한 위에 무늬를 그리는 함수 (ctx, 높이, scale). 길이 단위는 draw.js와 같다(가로 900). 없으면 색만 칠한다
//   ribs  : 잉크가 천의 골을 따라 번지게 할지
//   shadow: 바깥에 지는 그림자를 그리는 함수 (ctx, x, y, 가로, 세로). 없으면 보통 그림자
const MATERIALS = {
  cloth: { name: "천", color: "#ffffff", letter: "#000000", paint: drawFabric, ribs: true },
  postit: { name: "포스트잇", color: "#fdf0a0", letter: "#262228", paint: drawPostit, shadow: liftedShadow },
  plain: { name: "무늬 없음", color: "#ffffff", letter: "#000000" },
};

// 포스트잇: 색은 거의 고르고, 왼쪽 위에서 오른쪽 아래로 아주 조금만 밝아진다. 종이 느낌은 알갱이와 그림자가 낸다.
function drawPostit(ctx, height, scale) {
  const shade = ctx.createLinearGradient(0, 0, W * 0.25 * scale, height * scale);    // [Canvas]
  for (const [at, color] of [[0, "rgba(120, 80, 0, .05)"], [0.3, "rgba(120, 80, 0, .02)"], [0.7, "rgba(255, 255, 255, .06)"], [1, "rgba(255, 255, 255, .1)"]]) shade.addColorStop(at, color);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.save();
  ctx.scale(scale, scale);
  for (let y = 0; y < height; y += 450) for (let x = 0; x < W; x += 450) ctx.drawImage(paperTile(), x, y, 450, 450);
  ctx.restore();
}

// 아래 양쪽 모서리가 살짝 뜬 그림자. 가운데는 얇고 모서리로 갈수록 아래로 나온다.
function liftedShadow(ctx, x, y, w, h) {
  const away = 10000;                                        // ctx.filter는 사파리에서 안 될 수 있어, 도형은 화면 밖에 그리고 그림자만 들어오게 한다 [Canvas shadowOffset]
  const cast = (points, blur, alpha) => {
    ctx.save();
    ctx.shadowColor = `rgba(30, 20, 10, ${alpha})`;
    ctx.shadowBlur = blur * w;
    ctx.shadowOffsetX = away;
    ctx.beginPath();
    for (const [px, py] of points) ctx.lineTo(x + px * w - away, y + py * h);
    ctx.fill();
    ctx.restore();
  };
  cast([[0, 0.003], [1, 0.003], [1, 1.003], [0, 1.003]], 0.01, 0.22);    // 벽에 닿은 둘레
  cast([[0.02, 0.7], [0.45, 0.7], [0.4, 1], [0.025, 1.035]], 0.032, 0.42);
  cast([[0.55, 0.7], [0.98, 0.7], [0.975, 1.035], [0.6, 1]], 0.032, 0.42);
}

// 종이의 고운 알갱이. 색이 없는 투명 그림이라 어떤 종이 색에도 얹을 수 있다. 한 번만 만들어 다시 쓴다.
let paper = null;
function paperTile() {
  if (paper) return paper;
  const size = 900;
  paper = makeCanvas(size, size);
  const ctx = paper.getContext("2d"), image = ctx.createImageData(size, size), px = image.data;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const light = random(x, y) + random(x >> 1, y >> 1) - 1;
    px[i] = px[i + 1] = px[i + 2] = light > 0 ? 255 : 60;
    px[i + 3] = Math.abs(light) * 14;
  }
  ctx.putImageData(image, 0, 0);
  return paper;
}
