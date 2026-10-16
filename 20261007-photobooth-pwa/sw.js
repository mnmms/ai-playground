// sw.js — 서비스 워커 [PWA: Service Worker API, Cache API]
//
// 서비스 워커는 페이지와 별개로 브라우저 백그라운드에서 도는 스크립트입니다.
// 페이지가 보내는 네트워크 요청을 가로채(fetch 이벤트) "캐시에서 줄지, 네트워크에서 받을지" 정할 수 있어서
// 오프라인 동작과 빠른 재실행이 가능해집니다. https 또는 localhost에서만 등록됩니다.
//
// 생명주기: 등록(js/pwa.js) → install(처음 설치) → activate(이전 버전 정리) → fetch(요청마다)

// 캐시 이름. 앱 파일 목록이나 전략을 바꾸면 버전을 올려야 이전 캐시가 정리됨
//   [Cache API] 캐시 저장소는 "사이트(출처) 단위"라, 같은 사이트의 다른 앱(예: 허브 웹 사이트 안의 다른 PWA)과 같은 저장소를 씀
//   → 이름 앞에 이 앱 이름(PREFIX)을 붙이고, 정리할 때도 이 앱 캐시만 지움 (다른 앱 캐시를 지우지 않게)
const PREFIX = 'ai4cut-';
const SHELL = `${PREFIX}shell-v6`;     // 앱 화면 파일 (html·css·js·아이콘). v6: ai/config · ai/guard 모듈 추가 (v5: 캐시 이름에 앱 이름, index.html 대신 './'만)
const RUNTIME = `${PREFIX}runtime-v1`; // 실행 중에 받는 파일 (MediaPipe 라이브러리·wasm·모델)
// 이름 앞에 앱 이름을 붙이기 전(v4까지) 이 앱이 쓰던 캐시. 이 이름들만 골라 지움
const LEGACY = ['shell-v1', 'shell-v2', 'shell-v3', 'shell-v4', 'runtime-v1'];
// 앱 모듈 목록 (js/main.js 맨 위 주석과 같음). 모듈을 추가·삭제하면 여기도 고치고 SHELL 버전을 올림
const MODULES = ['main', 'state', 'camera', 'render', 'models', 'status', 'overlays', 'transform-ui', 'subject-upload', 'sticker-pack',
  'options', 'ui', 'shoot', 'strip', 'pwa', 'ai/config', 'ai/guard', 'ai/vision', 'ai/segmentation', 'ai/face-stickers'].map((m) => `js/${m}.js`);
// 첫 화면은 './'(폴더 주소)로만 캐시. 'index.html'을 따로 넣지 않는 이유:
//   클린 URL을 쓰는 서버(허브 사이트)는 index.html 요청을 폴더 주소로 넘기는데(리다이렉트),
//   넘겨받은 응답을 캐시해 두었다가 페이지 이동에 돌려주면 브라우저가 거부함
const FILES = ['./', 'style.css', ...MODULES, 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

// install: 처음 설치될 때 앱 화면 파일을 미리 캐시에 넣음 (precache)
self.addEventListener('install', (e) => {
  // waitUntil: 캐시가 다 채워질 때까지 설치를 끝내지 않음
  // skipWaiting: 이전 버전 서비스 워커가 있어도 기다리지 않고 바로 새 버전으로 교체
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

// activate: 새 버전이 켜질 때, 이 앱의 옛 버전 캐시만 지움
//   이 앱 이름(PREFIX)으로 시작하지만 지금 버전이 아닌 것 + 이름 규칙 전의 옛 이름(LEGACY)
//   그 밖의 캐시(같은 사이트의 다른 앱 것)는 건드리지 않음
const isOldOfThisApp = (k) => (k.startsWith(PREFIX) && ![SHELL, RUNTIME].includes(k)) || LEGACY.includes(k);
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter(isOldOfThisApp).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())); // clients.claim: 이미 열려 있는 페이지도 바로 이 서비스 워커가 관리
});

// fetch: 페이지의 모든 요청이 여기를 거침. 요청 종류마다 전략이 다름
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return; // GET만 캐시 (그 외는 브라우저 기본 동작)

  // 전략 1) 캐시 먼저 (cache-first): MediaPipe 라이브러리·wasm·모델
  //   버전이 고정된 큰 파일이라 한 번 받으면 다시 받을 필요가 없음 → 두 번째부터 즉시, 오프라인에서도 동작
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'storage.googleapis.com') {
    e.respondWith(caches.open(RUNTIME).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone()); // 성공한 응답만 저장 (404를 저장하면 계속 404가 나옴). clone: 응답은 한 번만 읽을 수 있어서 복사
      return res;
    }));
    return;
  }

  // 전략 2) 네트워크 먼저 (network-first): 이 앱의 파일
  //   코드를 고치면 바로 반영되게 네트워크를 먼저 쓰고, 오프라인이면 캐시로 대신함
  //   (캐시 먼저로 하면 개발 중에 옛 코드가 계속 보이는 문제가 생김)
  if (url.origin === self.location.origin) {
    e.respondWith(fetch(e.request).then((res) => {
      if (res.ok) caches.open(SHELL).then((c) => c.put(e.request, res.clone()));
      return res;
    }).catch(() => caches.match(e.request)));
  }
});
