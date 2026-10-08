// pwa.js — 서비스 워커 등록과 "앱 설치" 버튼 [PWA]
//
// 서비스 워커(sw.js)가 요청을 가로채 캐시 → 한 번 받은 뒤 오프라인에서도 동작 (sw.js 주석 참고)

import { $ } from './state.js';

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// [PWA] beforeinstallprompt: 브라우저가 "설치 가능"이라고 판단하면 발생 (Chrome·Edge·Android. iOS Safari는 없음)
//   기본 안내를 막아 두었다가(preventDefault) 화면의 "앱 설치" 버튼을 누를 때 띄움
let installEvt;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#install').hidden = false; });
$('#install').addEventListener('click', async () => {
  if (!installEvt) return;
  installEvt.prompt(); await installEvt.userChoice;
  installEvt = null; $('#install').hidden = true;
});
