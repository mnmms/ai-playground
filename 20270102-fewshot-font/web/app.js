// 화면 담당: 입력을 읽어 그리기 함수에 넘기고, 저장 버튼을 처리한다.
{
  const $ = id => document.getElementById(id);
  const DPI = 600;                                           // 작은 달력이라 인쇄 해상도를 높게 잡는다
  const FIELDS = ["title", "body", "numbered", "size", "year", "month", "memo", "mm", "red", "sheet", "ink", "fabric", "cloth", "letter", "bg", "withbg"];
  const COLORS = {                                           // 입력 칸 id마다 바로 누를 수 있는 색
    cloth: { 크림: "#f5f4f0", 흰색: "#ffffff", 분홍: "#f6dbe3", 노랑: "#f8e8b0", 연두: "#d5e4d3", 하늘: "#d3e4f2", 검정: "#2a282c" },
    letter: { 검정: "#1b191c", 갈색: "#6b4630", 빨강: "#c2362b", 초록: "#2f5d45", 남색: "#27375f", 흰색: "#ffffff" },
    bg: { 주황: "#e9552f", 분홍: "#f2c4d6", 노랑: "#f6cf57", 연두: "#b9d3bd", 하늘: "#a9cbe8", 남색: "#27375f", 흰색: "#ffffff" },
  };
  const PDF_TITLE = { year: "12달", copies: "여러장", one: "한장" };
  let mode = "label", timer = 0;

  // ---------- 입력 준비 ----------
  $("month").innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}월</option>`).join("");
  const today = new Date();
  $("year").value = today.getFullYear();
  $("month").value = today.getMonth() + 1;

  const rows = document.querySelectorAll("[data-for]");
  for (const row of rows) row.innerHTML = Object.entries(COLORS[row.dataset.for])
    .map(([name, c]) => `<button type="button" data-color="${c}" style="background:${c}" aria-label="${name}"></button>`).join("");

  // 쓰던 내용을 이 브라우저에 기억해 둔다 [Web API localStorage]. 막혀 있으면 그냥 넘어간다.
  try {
    const saved = JSON.parse(localStorage.getItem("my-label") || "{}");
    for (const id of FIELDS) if (id in saved && id !== "year" && id !== "month") {
      if ($(id).type === "checkbox") $(id).checked = saved[id]; else $(id).value = saved[id];
    }
    if (saved.mode === "calendar") mode = "calendar";
  } catch { /* 저장 공간을 못 쓰는 환경 */ }

  function remember() {
    try {
      const data = { mode };
      for (const id of FIELDS) data[id] = $(id).type === "checkbox" ? $(id).checked : $(id).value;
      localStorage.setItem("my-label", JSON.stringify(data));
    } catch { /* 위와 같음 */ }
  }

  // ---------- 그리기 ----------
  const look = () => ({ ink: $("ink").value / 100, fabric: $("fabric").checked, cloth: $("cloth").value, letter: $("letter").value });
  const currentYear = () => Math.min(2100, Math.max(1900, Math.round(+$("year").value) || today.getFullYear()));

  function calendarAt(offset) {                              // offset: 고른 달에서 몇 달 뒤인지
    const d = new Date(currentYear(), +$("month").value - 1 + offset, 1);
    return layoutCalendar({ year: d.getFullYear(), month: d.getMonth() + 1, memo: $("memo").value, red: $("red").checked });
  }

  function layout() {
    return mode === "calendar" ? calendarAt(0)
      : layoutLabel({ title: $("title").value, body: $("body").value, numbered: $("numbered").checked, size: $("size").value / 100 });
  }

  function paintOutside() {
    const color = $("bg").value;
    $("stage").style.background = color;
    $("stage").style.color = brightness(color) > 0.59 ? "#1b191c" : "#ffffff";    // 밝은 색이면 글씨는 검정
    for (const row of rows) for (const s of row.children) s.setAttribute("aria-pressed", s.dataset.color === $(row.dataset.for).value);
  }

  function update() {
    paintOutside();
    const now = layout();
    const width = Math.min(1200, Math.max(500, $("stage").clientWidth * Math.min(2, devicePixelRatio || 1)));
    draw($("preview"), now, width, look());
    $("caption").textContent = mode === "calendar" ? `실제 크기 ${$("mm").value / 10}×${$("mm").value / 10}cm` : "";
    $("caption").hidden = mode !== "calendar";
    $("preview").setAttribute("aria-label", mode === "calendar"
      ? `${currentYear()}년 ${$("month").value}월 달력 미리보기` : `미리보기: ${$("title").value} ${$("body").value}`);
  }
  // 글자를 칠 때마다 바로 그리면 버벅이므로 잠깐 모아서 한 번만 그린다
  const later = () => { clearTimeout(timer); timer = setTimeout(update, 40); };

  function show(next) {
    mode = next;
    for (const m of ["label", "calendar"]) {
      $("tab-" + m).setAttribute("aria-pressed", m === mode);
      $("panel-" + m).hidden = m !== mode;
    }
    $("save-pdf").hidden = mode !== "calendar";
    $("status").textContent = "";
    later();
  }

  // ---------- 저장 ----------
  const toBlob = (canvas, type, quality) => new Promise(done => canvas.toBlob(done, type, quality));    // [Canvas]

  async function save(filename, blob) {
    if (window.claude?.use) {                                // Claude 안에서 열었을 때
      const downloads = await window.claude.use("downloads");
      if (!downloads) throw new Error("여기서는 저장할 수 없어요. 레포의 web/index.html을 브라우저로 열어 주세요.");
      try { await downloads.save({ filename, data: blob }); }
      catch (e) { throw new Error(e.code === "declined" ? "저장을 취소했어요." : "저장하지 못했어요. 다시 눌러 주세요."); }
      return;
    }
    const a = document.createElement("a");                   // 일반 브라우저: 내려받기 링크를 만들어 누른다
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  async function busy(task) {                                // 만드는 동안 버튼을 잠그고 상태를 알린다
    const buttons = [$("save-png"), $("save-pdf")];
    buttons.forEach(b => { b.disabled = true; });
    $("status").textContent = "만드는 중…";
    await new Promise(r => setTimeout(r, 30));
    try { $("status").textContent = await task(); }
    catch (e) { $("status").textContent = e.message; }
    buttons.forEach(b => { b.disabled = false; });
  }

  const printWidth = () => Math.round($("mm").value / 25.4 * DPI);
  const calendarName = () => `달력_${currentYear()}-${String($("month").value).padStart(2, "0")}`;

  $("save-png").addEventListener("click", () => busy(async () => {
    let canvas = draw(makeCanvas(1, 1), layout(), mode === "calendar" ? printWidth() : 1800, look());
    if ($("withbg").checked) canvas = onBackground(canvas, $("bg").value);
    await save((mode === "calendar" ? calendarName() : "글귀") + ".png", await toBlob(canvas, "image/png"));
    return "저장했어요.";
  }));

  $("save-pdf").addEventListener("click", () => busy(async () => {
    const side = +$("mm").value, kind = $("sheet").value, images = [];
    for (let i = 0; i < (kind === "year" ? 12 : 1); i++) {
      const canvas = draw(makeCanvas(1, 1), calendarAt(i), printWidth(), look());
      const blob = await toBlob(canvas, "image/jpeg", 0.94);
      images.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), px: canvas.width });
      canvas.width = canvas.height = 1;                      // 휴대폰 메모리를 아끼려고 바로 비운다
    }
    const perPage = makePdf([], [], side).perPage;
    const order = kind === "year" ? images.map((_, i) => i) : Array(kind === "copies" ? perPage : 1).fill(0);
    const { blob } = makePdf(images, order, side);
    await save(`${calendarName()}_${PDF_TITLE[kind]}_${side / 10}cm.pdf`, blob);
    return "저장했어요. 인쇄할 때 배율은 100%로 해 주세요.";
  }));

  // ---------- 시작 ----------
  $("form").addEventListener("submit", e => e.preventDefault());
  $("form").addEventListener("input", () => { remember(); later(); });
  for (const row of rows) row.addEventListener("click", e => {
    if (!e.target.dataset.color) return;
    $(row.dataset.for).value = e.target.dataset.color;
    remember(); update();
  });
  $("tab-label").addEventListener("click", () => { show("label"); remember(); });
  $("tab-calendar").addEventListener("click", () => { show("calendar"); remember(); });
  addEventListener("resize", later);

  // 폰트를 다 받기 전에 그리면 다른 글씨체로 나온다 [Web API document.fonts]
  $("status").textContent = "폰트를 불러오는 중…";
  document.fonts.load(`48px ${FONT}`, "가①A1").then(list => {
    if (!list.length) throw new Error();
    show(mode);
  }).catch(() => { $("status").textContent = "폰트를 불러오지 못했어요. web/fonts 폴더가 있는지 확인해 주세요."; });
}
