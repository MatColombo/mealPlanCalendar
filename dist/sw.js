/*
 * Classic service-worker template. Run npm run build before publishing.
 * scripts/dev.mjs compiles this same template for local development.
 * Only the generated, public app-shell inventory enters Cache Storage.
 * Imported plans, backups, shopping data and IndexedDB are never accessed.
 */
const RELEASE = {"version":"1.3.0+2cc60274522528f6","hash":"2cc60274522528f60e7f023c844e32513cd22cee5faf644043a7ebbe2f20267b","assets":[{"url":"examples/release-1.1/meal-plan-it.diet","sha256":"916dcf9f757c497e038c018ec8de6a33fa71e13d422934a3852c8025d8f90c83"},{"url":"index.html","sha256":"6280d2bd9766dee768d0de6542e591ea28318f303cc425ba9785716ca8485ed9"},{"url":"manifest.webmanifest","sha256":"f0253a6ecf2e9d5a8bd31bb958bbff42a4601cb1d641ce1ec65a6df0ed4eb45a"},{"url":"public/assets/apple-touch-icon.png","sha256":"b7285c6dba53667725942db17eaaa3163cf7f1a03383e8066c6ef001e702ef2d"},{"url":"public/assets/icon-192.png","sha256":"d663e51f179444e6b8539cbd0174c8090549df92bc2c57dffbcb3161fb75b32d"},{"url":"public/assets/icon-512.png","sha256":"16bd1de13c4dd3a93bbc72b13caea5b41a0fdc3ffb341ddccc350ae9b97ff642"},{"url":"public/assets/icon-maskable-512.png","sha256":"6f30d19c6b2a577fa771a94b73959ac65e7442f77428688e70ba9012fd69fcf6"},{"url":"public/assets/meal-bowl.svg","sha256":"3ae5c0628694b1ea9a0416356f187f95a729af975649d7d3d8989e83c1f5fb67"},{"url":"public/assets/sprout.svg","sha256":"cf8acec0f0522122901242cea0d8afa4477d1d3306c78ff16e93a1dba00b56df"},{"url":"src/data/backup.js","sha256":"266fc591de9fec36fb9f940851d323991dd780f240c7350f373f205abd556327"},{"url":"src/data/dates.js","sha256":"210342800600265b75a634fb0bc2fbaca80619b45273adec74d1805842a7fb50"},{"url":"src/data/demo.js","sha256":"e6a018384e9714e2eb1508b5b1612f2bbefce4263a3c879212210af9be01426b"},{"url":"src/data/diet.js","sha256":"ecf3ead2528190bcf93a3b5641f57eca60cf1bcd6958048c690dd6e045af6c6b"},{"url":"src/data/export.js","sha256":"9fcd97cff9d1a1c2107eeda7dc34957367c1069b387ca9459802d49cc8b6608e"},{"url":"src/data/generation.schema.json","sha256":"ce004936b266631ccc0699b586ee9554833ac2daa1e97f1d40abbfb570cd3494"},{"url":"src/data/imports.js","sha256":"148e0e5184bbef9de806b64664e32f9356f63d5e0c5f532ee98f7de453275929"},{"url":"src/data/navigation.js","sha256":"df4d3d79fba64ee2a5d1afda9298d2231b4fee3ec0a99e9c6ff529287a826177"},{"url":"src/data/nutrition.js","sha256":"23f035fed31a5cccdc59e804e6625b73bb85b1967d13ce34129a4d022f040215"},{"url":"src/data/planning.js","sha256":"7d08f7f3930d283e17035f4a2022b64884e9045af95174d3d68a4beed7455140"},{"url":"src/data/provenance.js","sha256":"9aa3d40a85838d2082a0c61b019c1979ea4694118e49ad5d410ad7003acc77ee"},{"url":"src/data/recipes.js","sha256":"4e73ab8eaf53e8bed99ca2a08097993837954c5a7df9e26da9e25715c04bb395"},{"url":"src/data/session.js","sha256":"6dc7be18746116a7ede21489d0a7a37d1f85c02b4e4587d3750c8506607c1dd5"},{"url":"src/data/state.js","sha256":"e7e6dee493d514e51a98652992a8e4d9d711bba287d0c2319e0c8baa77735cd8"},{"url":"src/data/validation.js","sha256":"79594bf00ae279e780f2c54517cfc2c25a214e7d87f03d30ba6e8d61f8ea86b2"},{"url":"src/data/workday.js","sha256":"38d6f953b88b189bfe09ccf960287bf78cc6bdc1764c9c4d46981cf4fb607458"},{"url":"src/main.js","sha256":"17f08d727ff728bdc3bc344b10dd924d09c012ae4161900b2bc011f9d3ca923a"},{"url":"src/persistence/commit.js","sha256":"7b49ccea650f92da3492499e60acaa7a5c075dfc2786716e2aa4c78934e7b624"},{"url":"src/persistence/indexeddb.js","sha256":"37256409788d5252d319d512aa2d0054a54b81abed6e7618fbd861ef9c243b66"},{"url":"src/persistence/migrations.js","sha256":"353e8fdfca04d9c6e1193988915086181608f60e86a86f4f808727d38812b3ab"},{"url":"src/persistence/repository.js","sha256":"62111ba7de4ed698acfece8ffbac0bd85c4d44daa6f66ff390f30ffedb7613da"},{"url":"src/pwa/client.js","sha256":"be7904959835aff110de31829419ab4268b2eb60a4924f199685105b9ee0f851"},{"url":"src/shopping/categories.js","sha256":"35b46cad8c759d8c717d7921d78ca2df06e41bb9bef23a70d623451e671023dc"},{"url":"src/shopping/list.js","sha256":"504f607290619b113b5cda858ed4e2d7fba9369019d743d127e74ac35f06e9d2"},{"url":"src/shopping/quantities.js","sha256":"a99068fe3aa676e4d7c977c754fee075982963ea789f9402182072e4ac9bad1c"},{"url":"src/ui/compact.css","sha256":"a5e458727dce55cbcbe5a5056ced7fef4930b45eb839fdf92f1007d987e8349a"},{"url":"src/ui/components.js","sha256":"95e37988ed55ddab9052e770adc3445578462f70bdca76329f46653c84bf4741"},{"url":"src/ui/i18n.js","sha256":"83cb457553cbe0bfab9b856ec152771f88656cbf01cf46042d8516bfa220e94d"},{"url":"src/ui/icons.js","sha256":"205819e3bcc93cc739da1501ddf87e72f349d34e7cb41e30ead55eee30d6ec2a"},{"url":"src/ui/locales/en.js","sha256":"ab40c88f9bc16cffa34a4d2abddaf082c1372b2bf8da56cfdf9898b2d2f207e4"},{"url":"src/ui/locales/it.js","sha256":"fd6ddd8cb3a997623ca26a04b2864407ec48e8492ce75a63b3f9014d33e1f0d5"},{"url":"src/ui/motion.js","sha256":"238b7a3949f5573f610461cdf4f4fd149dbff33cedd41b2f2a19733f33f7926b"},{"url":"src/ui/planning.js","sha256":"368c4481ebe4deac9171448e7608e320f9a48f308508b1d7689ed46fa26de519"},{"url":"src/ui/recipes-view.js","sha256":"dd7809706b5411d149714de0eb852dd6c2c834f93d16b9c0335eec8eba96e8d7"},{"url":"src/ui/render.js","sha256":"101ead68ae336831699842e58f55d6da146a765b5c9905c3bac22e52a1c35f7b"},{"url":"src/ui/scroll.js","sha256":"b71f0d513eeebecac28896aded53cb6122222ca653aae4dfbea9dafa7141ee0d"},{"url":"src/ui/shopping-output.js","sha256":"245ee1f1e7baed26c594a75c350e4644c089ace20a846dca0b2f76af10411616"},{"url":"src/ui/styles.css","sha256":"431447c38183ee5bbd2da1ef3e77054d446cea00eb76c7bb2cf0446351aef57b"},{"url":"src/ui/tokens.css","sha256":"7028df7e23deaaba536c3be2c9682b144c43dc58a5242b0539cb21323b83a5e7"}]};
const SCOPE_URL = new URL(self.registration.scope);
const CACHE_PREFIX = 'meal-planner-shell:' + encodeURIComponent(SCOPE_URL.pathname) + ':';
const VERSION = RELEASE?.version ?? 'unbuilt';
const CACHE_NAME = CACHE_PREFIX + VERSION;
const READY_URL = new URL('__meal_planner_shell_ready__', SCOPE_URL).href;
const INDEX_URL = new URL('index.html', SCOPE_URL).href;
const ASSETS = new Map((RELEASE?.assets ?? []).map(asset => [new URL(asset.url, SCOPE_URL).href, asset]));
let population = null;

function isInScope(value) {
  try {
    const url = new URL(value);
    return url.origin === SCOPE_URL.origin && url.pathname.startsWith(SCOPE_URL.pathname);
  } catch { return false; }
}

async function scopedWindows() {
  return (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
    .filter(client => isInScope(client.url));
}

async function appSender(source) {
  if (!source?.id) return null;
  const client = await self.clients.get(source.id);
  return client?.type === 'window' && isInScope(client.url) ? client : null;
}

async function cacheReady() {
  if (!RELEASE || !ASSETS.has(INDEX_URL) || !(await caches.has(CACHE_NAME))) return false;
  const cache = await caches.open(CACHE_NAME);
  const marker = await cache.match(READY_URL);
  if (!marker || await marker.text() !== VERSION) return false;
  const resources = await Promise.all([...ASSETS.keys()].map(url => cache.match(url)));
  return resources.every(Boolean);
}

async function verifiedResponse(url, asset) {
  const response = await fetch(new Request(url, { cache: 'reload', credentials: 'same-origin' }));
  if (!response.ok || response.type === 'opaque' || response.redirected) throw new Error('App resource unavailable: ' + asset.url);
  const bytes = await response.clone().arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== asset.sha256) throw new Error('App resource belongs to a different release: ' + asset.url);
  return response;
}

/** Verify everything before the first write. Existing good bytes stay intact. */
async function populateShell() {
  if (await cacheReady()) return true;
  if (!RELEASE || !ASSETS.has(INDEX_URL)) throw new Error('Publish the generated service worker from npm run build.');
  const existed = await caches.has(CACHE_NAME);
  try {
    const responses = await Promise.all([...ASSETS].map(async ([url, asset]) => [url, await verifiedResponse(url, asset)]));
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(responses.map(([url, response]) => cache.put(url, response)));
    // The marker is written last; a partial install never reports readiness.
    await cache.put(READY_URL, new Response(VERSION, { headers: { 'Content-Type': 'text/plain;charset=utf-8' } }));
    return await cacheReady();
  } catch (error) {
    // A failed new installation leaves previous releases untouched. Repair
    // never deletes an existing cache, including usable partial contents.
    if (!existed) await caches.delete(CACHE_NAME).catch(() => {});
    throw error;
  }
}

function ensureShell() {
  if (!population) population = populateShell().finally(() => { population = null; });
  return population;
}

self.addEventListener('install', event => {
  event.waitUntil(ensureShell().then(ready => {
    if (!ready) throw new Error('The app shell is incomplete.');
  }));
  // Updates wait for the page's explicit APPLY_UPDATE message.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Keep old releases while any old page might still fetch their resources,
    // including the interval between claim and the requesting page's reload.
    if ((await scopedWindows()).length === 0) {
      const names = await caches.keys();
      await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
        .map(name => caches.delete(name)));
    }
    await self.clients.claim();
  })());
});

async function cachedResource(url) {
  try {
    if (await caches.has(CACHE_NAME)) {
      const cached = await (await caches.open(CACHE_NAME)).match(url);
      if (cached) return cached;
    }
  } catch { /* A verified network response can still serve this release. */ }
  // Only installation/explicit repair write caches. A miss must not serve
  // newer code inside an older cached shell, even without retaining it.
  try {
    return await verifiedResponse(url, ASSETS.get(url));
  } catch {
    return new Response('Meal Planner: risorsa non disponibile. Riapri l’app quando sei online.\nMeal Planner: resource unavailable. Reopen the app when online.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain;charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !isInScope(request.url)) return;
  const url = new URL(request.url);
  // Navigation uses URL fragments, so the only app documents are its root
  // and index.html. Docs, exports and arbitrary paths are not intercepted.
  if (request.mode === 'navigate'
    && (url.pathname === SCOPE_URL.pathname || url.pathname === new URL(INDEX_URL).pathname)) {
    event.respondWith(cachedResource(INDEX_URL));
  } else if (ASSETS.has(url.href)) {
    event.respondWith(cachedResource(url.href));
  }
});

self.addEventListener('message', event => {
  const port = event.ports?.[0];
  if (!port || !['GET_STATUS', 'APPLY_UPDATE', 'REPAIR_CACHE'].includes(event.data?.type)) return;
  event.waitUntil((async () => {
    try {
      if (event.data.type === 'GET_STATUS') {
        port.postMessage({ ready: await cacheReady(), version: VERSION });
        return;
      }
      const sender = await appSender(event.source);
      if (event.data.type === 'REPAIR_CACHE') {
        if (!sender) { port.postMessage({ ready: false, version: VERSION }); return; }
        await ensureShell();
        port.postMessage({ ready: await cacheReady(), version: VERSION });
        return;
      }
      if (!sender) { port.postMessage({ applied: false, reason: 'invalid-client' }); return; }
      if (!await cacheReady()) { port.postMessage({ applied: false, reason: 'not-ready' }); return; }
      const windows = await scopedWindows();
      if (windows.length !== 1 || windows[0].id !== sender.id) {
        port.postMessage({ applied: false, reason: 'other-tabs' });
        return;
      }
      await self.skipWaiting();
      port.postMessage({ applied: true, version: VERSION });
    } catch {
      if (event.data.type === 'APPLY_UPDATE') port.postMessage({ applied: false, reason: 'not-ready' });
      else port.postMessage({ ready: false, version: VERSION });
    }
  })());
});
