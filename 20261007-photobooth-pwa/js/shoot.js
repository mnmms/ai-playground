// shoot.js — 촬영: 타이머 카운트다운, 한 컷 찍기, 네 컷 진행 [JS async/await + Canvas]
//
// - 타이머 3초·5초: 한 번 누르면 카운트다운 → 촬영을 네 번 반복
// - 타이머 없음: 누를 때마다 한 컷 (기다림 없이 네 장 연속은 의미가 없어서)
// - 한 컷 = 그 순간 카메라 화면 캔버스를 복사 → 네컷 판의 다음 빈 칸에 바로 그림
// - 도중에 카메라를 끄면 멈추고, 찍은 컷은 남아서 다시 켜면 이어서 찍음

import { SHOT_W, SHOT_H, $, app, options } from './state.js';
import { view } from './camera.js';
import { renderStrip, finishStrip, resetStrip } from './strip.js';
import { updateUI } from './ui.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); // [JS] ms만큼 기다리는 Promise

// 카운트다운. 도중에 카메라를 끄면 false (촬영 중단)
async function countdown(n) {
  const el = $('#count'); el.hidden = false;
  for (let i = n; i > 0; i--) {
    if (!app.camOn) { el.hidden = true; return false; }
    el.textContent = i; await sleep(1000);
  }
  el.hidden = true;
  return app.camOn;
}

// 플래시: 흰 막을 순간 불투명하게 했다가 CSS transition으로 서서히 사라지게
//   requestAnimationFrame을 두 번 거침: 브라우저가 "불투명" 상태를 한 번 그린 뒤에 클래스를 빼야 전환이 보임
function flash() {
  const f = $('#flash'); f.classList.add('on');
  requestAnimationFrame(() => requestAnimationFrame(() => f.classList.remove('on')));
}

// 한 컷
function takeShot() {
  const c = document.createElement('canvas'); c.width = SHOT_W; c.height = SHOT_H;
  c.getContext('2d').drawImage(view, 0, 0);               // [Canvas] 화면 그대로 복사 (점선 상자는 캔버스 밖이라 안 찍힘)
  app.shots.push(c); flash(); renderStrip();
  if (app.shots.length === 4) finishStrip();
}

async function onShoot() {
  if (!app.camOn) return;
  if (app.shots.length === 4) resetStrip();               // 다 찍은 뒤 다시 누르면 새로 시작
  if (options.delay === 0) { takeShot(); updateUI(); return; }
  if (app.running) return;
  app.running = true; updateUI();
  while (app.shots.length < 4) {
    updateUI();
    if (!(await countdown(options.delay))) break;         // 카메라를 끄면 멈춤
    takeShot();
    if (app.shots.length < 4) await sleep(600);
  }
  app.running = false; updateUI();
}
$('#shoot').addEventListener('click', onShoot);
