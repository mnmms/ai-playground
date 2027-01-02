// 화면 담당: 입력을 읽어 그리기 함수에 넘기고, 저장 버튼을 처리한다.
{
  const $ = id => document.getElementById(id);
  const DPI = 600;                                           // 작은 달력이라 인쇄 해상도를 높게 잡는다
  const FIELDS = ["title", "titlebold", "titlescale", "titleink", "titlex", "titley", "body", "bodybold", "mark", "size", "year", "month", "memo", "mm", "calendarbold", "holidays", "red", "sheet", "ink", "fabric", "clothcolor", "lettercolor", "holiday", "bg", "withbg"];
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
    if (!("titleink" in saved) && "ink" in saved) $("titleink").value = saved.ink;    // 막대가 하나이던 때 저장한 값은 제목에도 그대로 쓴다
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
  const look = () => ({ ink: $("ink").value / 100, titleInk: $("titleink").value / 100, fabric: $("fabric").checked, cloth: $("clothcolor").value, letter: $("lettercolor").value, holiday: $("holiday").value });
  const currentYear = () => Math.min(2100, Math.max(1900, Math.round(+$("year").value) || today.getFullYear()));

  function calendarAt(offset) {                              // offset: 고른 달에서 몇 달 뒤인지
    const d = new Date(currentYear(), +$("month").value - 1 + offset, 1);
    return layoutCalendar({ year: d.getFullYear(), month: d.getMonth() + 1, memo: $("memo").value, red: $("red").checked, showHolidays: $("holidays").checked, heavy: $("calendarbold").checked });
  }

  function layout() {
    return mode === "calendar" ? calendarAt(0)
      : layoutLabel({ title: $("title").value, body: $("body").value, mark: $("mark").value, size: $("size").value / 100,
        titleHeavy: $("titlebold").checked, bodyHeavy: $("bodybold").checked,
        titleX: +$("titlex").value, titleY: +$("titley").value, titleScale: $("titlescale").value / 100 });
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
    // 보이는 크기를 먼저 재서 그 픽셀 수 그대로 그린다. 크기가 다르면 브라우저가 늘이고 줄이면서 천에 줄무늬가 생긴다
    Object.assign($("preview"), { width: 1600, height: 1600 * now.height / W });
    const width = Math.min(1600, $("preview").getBoundingClientRect().width * Math.max(1, devicePixelRatio || 1));
    draw($("preview"), now, width, look());
    $("caption").textContent = mode === "calendar" ? `실제 크기 ${$("mm").value / 10}×${$("mm").value / 10}cm`
      : now.title ? "제목을 끌어 옮기고, 모서리를 끌어 크기를 바꿔요" : "";
    for (const bar of document.querySelectorAll("input[type=range]")) bar.labels[0].dataset.value = bar.value;    // 막대 제목 오른쪽에 보일 수치
    placeBox(now);                                          // 안내 문구가 들어가면 카드가 밀리므로 그 뒤에 맞춘다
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
    $("ink").labels[0].textContent = mode === "calendar" ? "잉크 번짐" : "글귀 잉크 번짐";    // 제목은 막대가 따로 있다
    $("save-pdf").hidden = mode !== "calendar";
    $("status").textContent = "";
    later();
  }

  // ---------- 제목 끌어 옮기기 [Pointer Events] ----------
  // 마우스, 손가락, 펜을 같은 방법으로 다룬다. 옮긴 거리는 라벨 단위(가로 900)로 저장해서 저장 크기가 달라도 자리가 같다.
  const box = $("titlebox");
  let drag = null, frame = 0;

  // 화면의 캔버스 위에서 라벨 단위 1이 몇 픽셀이고, 캔버스가 어디서 시작하는지
  function onScreen() {
    const c = $("preview");
    return { k: c.clientWidth / W, left: c.offsetLeft, top: c.offsetTop };
  }

  function placeBox(now) {
    box.hidden = !now.title;
    if (!now.title) return;
    const { k, left, top } = onScreen(), t = now.title, pad = 6;
    Object.assign(box.style, { left: left + (t.cx - t.w / 2) * k - pad + "px", top: top + (t.cy - t.h / 2) * k - pad + "px",
      width: t.w * k + pad * 2 + "px", height: t.h * k + pad * 2 + "px" });
  }

  // 끄는 동안 가운데 선을 흐리게 보여 주고, 맞으면 진하게 한다. even은 위아래 여백이 같아진 자리의 여백 크기
  function guides(show, x, y, even) {
    const c = $("preview"), { k } = onScreen();
    $("guide-x").hidden = $("guide-y").hidden = !show;
    $("guide-x").classList.toggle("on", !!x);
    $("guide-y").classList.toggle("on", !!y);
    for (const [id, from] of [["guide-top", 0], ["guide-bottom", 1]]) {
      const line = $(id);
      line.hidden = !show || !even;
      line.classList.add("on");
      Object.assign(line.style, { top: c.offsetTop + (from ? c.clientHeight - even * k : even * k) - 0.75 + "px", left: c.offsetLeft + "px", width: c.clientWidth + "px" });
    }
    Object.assign($("guide-x").style, { left: c.offsetLeft + c.clientWidth / 2 - 0.75 + "px", top: c.offsetTop + "px", height: c.clientHeight + "px" });
    Object.assign($("guide-y").style, { top: c.offsetTop + c.clientHeight / 2 - 0.75 + "px", left: c.offsetLeft + "px", width: c.clientWidth + "px" });
  }

  // 그리기가 마우스보다 느릴 수 있어 화면을 새로 그릴 때마다 한 번만 그린다 [Web API requestAnimationFrame]
  const redraw = () => { frame ||= requestAnimationFrame(() => { frame = 0; update(); }); };

  box.addEventListener("pointerdown", e => {
    if (e.button) return;
    const now = layout(), rect = box.getBoundingClientRect();
    const middle = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    drag = { x: e.clientX, y: e.clientY, now, middle, resize: e.target !== box, scale: +$("titlescale").value,
      far: Math.hypot(e.clientX - middle.x, e.clientY - middle.y) };
    box.setPointerCapture(e.pointerId);                      // 상자 밖으로 나가도 계속 따라오게 한다
    box.classList.add("moving");
  });

  function follow(e) {
    if (!drag) return;
    const { now } = drag, { k } = onScreen(), near = 7 / k;  // 7픽셀 안으로 오면 가운데에 붙는다
    if (drag.resize) {
      const far = Math.hypot(e.clientX - drag.middle.x, e.clientY - drag.middle.y);
      $("titlescale").value = drag.scale * far / drag.far;   // 범위(50~200)는 입력 칸이 지켜 준다
    } else {
      let cx = now.title.cx + (e.clientX - drag.x) / k, cy = now.title.cy + (e.clientY - drag.y) / k;
      const midX = Math.abs(cx - W / 2) < near, midY = Math.abs(cy - now.height / 2) < near;
      const gap = now.title.bottom === null ? 0 : now.height - now.title.bottom;              // 글귀 아래 여백
      const even = !midY && gap > 0 && Math.abs(cy - now.title.up - gap) < near;
      if (midX) cx = W / 2;
      if (midY) cy = now.height / 2;
      if (even) cy = gap + now.title.up;
      $("titlex").value = cx - W / 2;
      $("titley").value = cy - now.title.homeY;
      guides(true, midX, midY, even && gap);
    }
    redraw();
  }

  function drop() {
    if (!drag) return;
    drag = null;
    box.classList.remove("moving");
    guides(false);
    settle();
  }
  box.addEventListener("pointermove", follow);
  box.addEventListener("pointerup", e => { follow(e); drop(); });    // 빠르게 놓으면 마지막 움직임이 안 올 수 있어 놓은 자리를 한 번 더 따른다
  box.addEventListener("pointercancel", drop);

  function settle() {                                        // 라벨 끝에 걸려 멈춘 자리를 실제 값으로 적어 둔다
    const t = layout().title;
    if (t) { $("titlex").value = t.cx - W / 2; $("titley").value = t.cy - t.homeY; }
    remember();
    redraw();
  }

  box.addEventListener("keydown", e => {                     // 화살표로 조금씩, Shift를 누르면 크게
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!move) return;
    e.preventDefault();
    const step = e.shiftKey ? 20 : 2;
    $("titlex").value = +$("titlex").value + move[0] * step;
    $("titley").value = +$("titley").value + move[1] * step;
    settle();
  });

  $("titlereset").addEventListener("click", () => {
    $("titlex").value = $("titley").value = 0;
    $("titlescale").value = 100;
    settle();
  });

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
