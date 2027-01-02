// 화면 담당: 입력을 읽어 그리기 함수에 넘기고, 저장 버튼을 처리한다.
{
  const $ = id => document.getElementById(id);
  const DPI = 600;                                           // 작은 달력이라 인쇄 해상도를 높게 잡는다
  const FIELDS = ["title", "titlebold", "body", "bodybold", "mark", "size", "year", "month", "memo", "mm", "calendarbold", "holidays", "red", "sheet", "ink", "fabric", "clothcolor", "lettercolor", "holiday", "bg", "withbg"];
  const PALETTE = {                                          // 한 줄에 8칸. 아래 네 줄은 같은 색을 연한 것부터 진한 것까지
    흰색: "#ffffff", 아이보리: "#fbf5e3", 크림: "#f5f4f0", 베이지: "#e6d9c3", "연한 회색": "#d5d3d0", 회색: "#8f8c89", 먹색: "#3a373b", 블랙: "#000000",
    "아주 연한 빨강": "#f8dcd8", "아주 연한 주황": "#fbe3d3", "아주 연한 노랑": "#fbf0c4", "아주 연한 초록": "#d9e7d8", "아주 연한 하늘": "#d9e9f5", "아주 연한 남색": "#d8ddec", "아주 연한 보라": "#e6dcef", "아주 연한 분홍": "#f9e1ea",
    "연한 빨강": "#eb9a90", "연한 주황": "#f4b48c", "연한 노랑": "#f6cf57", "연한 초록": "#b9d3bd", "연한 하늘": "#a9cbe8", "연한 남색": "#8b9ac4", "연한 보라": "#bda4d4", "연한 분홍": "#f2c4d6",
    빨강: "#c2362b", 주황: "#e9552f", 노랑: "#e0a91b", 초록: "#4b8a5f", 하늘: "#3f8fc9", 남색: "#3d5596", 보라: "#7c55a3", 분홍: "#dd6b98",
    "진한 빨강": "#7d1f1a", 갈색: "#6b4630", "진한 노랑": "#86640f", "진한 초록": "#2f5d45", "진한 하늘": "#1f5a85", "진한 남색": "#27375f", "진한 보라": "#4b2f68", "진한 분홍": "#97325b",
  };
  const PDF_TITLE = { year: "12달", copies: "여러장", one: "한장" };
  let mode = "label", timer = 0, target = "clothcolor";      // target: 팔레트로 지금 바꾸는 곳

  // ---------- 입력 준비 ----------
  $("month").innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}월</option>`).join("");
  const today = new Date();
  $("year").value = today.getFullYear();
  $("month").value = today.getMonth() + 1;

  $("palette").innerHTML = Object.entries(PALETTE)
    .map(([name, c]) => `<button type="button" data-color="${c}" style="background:${c}" title="${name}" aria-label="${name}"></button>`).join("");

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
  const look = () => ({ ink: $("ink").value / 100, fabric: $("fabric").checked, cloth: $("clothcolor").value, letter: $("lettercolor").value, holiday: $("holiday").value });
  const currentYear = () => Math.min(2100, Math.max(1900, Math.round(+$("year").value) || today.getFullYear()));

  function calendarAt(offset) {                              // offset: 고른 달에서 몇 달 뒤인지
    const d = new Date(currentYear(), +$("month").value - 1 + offset, 1);
    return layoutCalendar({ year: d.getFullYear(), month: d.getMonth() + 1, memo: $("memo").value, red: $("red").checked, showHolidays: $("holidays").checked, heavy: $("calendarbold").checked });
  }

  function layout() {
    return mode === "calendar" ? calendarAt(0)
      : layoutLabel({ title: $("title").value, body: $("body").value, mark: $("mark").value, size: $("size").value / 100,
        titleHeavy: $("titlebold").checked, bodyHeavy: $("bodybold").checked });
  }

  function paintColors() {
    const color = $("bg").value;
    $("stage").style.background = color;
    $("stage").style.color = brightness(color) > 0.59 ? "#1b191c" : "#ffffff";    // 밝은 색이면 글씨는 검정
    const holidayTab = $("targets").querySelector("[data-target=holiday]");
    holidayTab.hidden = mode !== "calendar";                 // 휴일 색은 달력에만 쓴다
    if (holidayTab.hidden && target === "holiday") target = "clothcolor";
    for (const b of $("targets").children) {
      b.setAttribute("aria-pressed", b.dataset.target === target);
      $(b.dataset.target).parentElement.hidden = b.dataset.target !== target;      // 고른 곳의 '직접 고르기'만 보인다
    }
    for (const b of $("palette").children) b.setAttribute("aria-pressed", b.dataset.color === $(target).value);
  }

  function update() {
    paintColors();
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
  $("targets").addEventListener("click", e => {
    if (!e.target.dataset.target) return;
    target = e.target.dataset.target;
    paintColors();
  });
  $("palette").addEventListener("click", e => {
    if (!e.target.dataset.color) return;
    $(target).value = e.target.dataset.color;
    remember(); update();
  });
  $("tab-label").addEventListener("click", () => { show("label"); remember(); });
  $("tab-calendar").addEventListener("click", () => { show("calendar"); remember(); });
  addEventListener("resize", later);

  // 폰트를 다 받기 전에 그리면 다른 글씨체로 나온다 [Web API document.fonts]
  $("status").textContent = "폰트를 불러오는 중…";
  Promise.all([false, true].map(heavy => document.fonts.load(fontOf(48, heavy), "가①A1"))).then(lists => {
    if (lists.some(list => !list.length)) throw new Error();
    show(mode);
  }).catch(() => { $("status").textContent = "폰트를 불러오지 못했어요. web/fonts 폴더가 있는지 확인해 주세요."; });
}
