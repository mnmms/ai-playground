// 바탕 목록. 여기에 한 묶음을 더하면 화면의 '바탕' 목록, 미리보기, 저장, 이미지 이름에 모두 나온다.
//   name  : 화면과 이미지 이름에 쓰는 이름
//   color : 처음 색. 바탕을 바꿀 때 색을 따로 고르지 않았으면 이 색으로 바뀐다
//   paint : 색을 칠한 위에 무늬를 그리는 함수 (ctx, 높이, scale). 길이 단위는 draw.js와 같다(가로 900). 없으면 색만 칠한다
//   ribs  : 잉크가 천의 골을 따라 번지게 할지
const MATERIALS = {
  cloth: { name: "천", color: "#ffffff", paint: drawFabric, ribs: true },
  postit: { name: "포스트잇", color: "#fff08a", paint: drawPostit },
  plain: { name: "무늬 없음", color: "#ffffff" },
};

// 포스트잇: 풀칠한 위쪽은 붙어 있어 살짝 어둡고, 떠 있는 아래쪽은 빛을 받아 밝아지다가 끝에서 말리며 어두워진다.
function drawPostit(ctx, height, scale) {
  const shade = ctx.createLinearGradient(0, 0, 0, height * scale);    // [Canvas]
  for (const [at, color] of [[0, "rgba(90, 60, 0, .09)"], [0.17, "rgba(90, 60, 0, .05)"], [0.2, "rgba(90, 60, 0, 0)"], [0.55, "rgba(255, 255, 255, 0)"],
    [0.86, "rgba(255, 255, 255, .3)"], [0.93, "rgba(255, 255, 255, .12)"], [1, "rgba(90, 60, 0, .13)"]]) shade.addColorStop(at, color);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.save();
  ctx.scale(scale, scale);
  for (let y = 0; y < height; y += 450) for (let x = 0; x < W; x += 450) ctx.drawImage(paperTile(), x, y, 450, 450);
  ctx.restore();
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
