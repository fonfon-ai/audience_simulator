/**
 * Service Worker（PWA オフライン起動。docs/product_spec.md F16）
 *
 * ============================================================================
 * これは「Service Worker」であり、DV25 で追加した
 * `src/simulation/worker/simulation.worker.ts`（**Dedicated Web Worker**）とは
 * まったくの別物である。混同しないこと。
 *
 *   - simulation.worker : シミュレーション計算をメインスレッドから逃がすための
 *                         Dedicated Worker。`new Worker(...)` でページが 1 つ生成し、
 *                         そのページだけが使う。ネットワークには一切関与しない。
 *   - このファイル      : ネットワーク要求を横取りしてキャッシュから返す Service Worker。
 *                         オリジン単位で 1 つ登録され、ページより長生きする。
 *
 * 名前空間も分けてある: Service Worker は `public/service-worker.js`（ビルドを通さず
 * そのまま配信）、Dedicated Worker は `src/simulation/worker/` 配下（バンドル対象）。
 * ============================================================================
 *
 * ## キャッシュ戦略（過剰設計を避け、Vite の出力特性に合わせて 3 分岐だけにする）
 *
 * 1. **ナビゲーション（index.html）→ network-first、失敗時にキャッシュ**
 *    index.html だけはファイル名にハッシュが付かず、中身は「今どのハッシュ資産を読むか」を
 *    指している。ここを cache-first にすると、デプロイ後も古い index.html を返し続け、
 *    そこが参照する資産はもう存在しない、という**復旧不能な壊れ方**をする。
 *    network-first なら、オンラインなら常に最新、オフラインなら前回の版で起動できる。
 *
 * 2. **ハッシュ付き資産（/assets/ 配下）→ cache-first**
 *    Vite は内容ハッシュでファイル名を作る（`index-Bcs5K1dZ.js` 等）。
 *    **名前が同じなら中身も同じ**ことが構造的に保証されるので、無効化を考える必要がない。
 *    手書き Service Worker で事故が起きやすいのはまさにこの無効化なので、
 *    「不変なものだけを cache-first にする」ことで、その事故要因を設計から外している。
 *
 * 3. **その他の同一オリジン GET（アイコン・manifest・favicon）→ stale-while-revalidate**
 *    ハッシュは付かないが、古くても致命的ではない種類。表示は即座（キャッシュ）にして、
 *    裏で更新する。
 *
 * クロスオリジンには一切触れない（本アプリは外部通信をしない。product_spec §7）。
 *
 * ## 更新の反映
 *
 * `skipWaiting()` は**あえて呼ばない**。実行中のページの裏で新しい Service Worker に
 * 入れ替わると、そのページが途中から別世代のキャッシュを見に行く可能性がある。
 * 呼ばなくても更新は困らない: ナビゲーションは network-first なので、
 * オンラインなら新しい index.html → 新しいハッシュ資産（キャッシュ未登録なので取得）と
 * 進み、**中身は即座に最新になる**。Service Worker 自身のコードだけが次回訪問で入れ替わる。
 *
 * ## 事前キャッシュ（precache）を持たない理由
 *
 * ビルド後のハッシュ付きファイル名を Service Worker が知る必要があるため、
 * precache には生成された資産一覧が要る（vite-plugin-pwa が担う部分）。
 * ここでは**実際に読まれたものを都度キャッシュする**方式にして、その依存を持たない。
 * 代償として、**一度も開いていない画面の遅延チャンク（DV31 の React.lazy）は
 * オフラインでは読めない**。この制限は docs/deviations.md DV36 に記録している。
 */

/** キャッシュ世代。破棄したいときだけ上げる（ハッシュ付き資産は不変なので通常は据え置き） */
const CACHE_VERSION = 'v1'
const CACHE_NAME = `cas-${CACHE_VERSION}`

/** このファイルが置かれている場所 = アプリのベースパス（/audience_simulator/ 等） */
const BASE_PATH = new URL('./', self.location.href).pathname

self.addEventListener('install', () => {
  // precache しないので install ですることは無い（上記「事前キャッシュを持たない理由」）。
  // waiting のままにして、次回訪問で有効化させる（skipWaiting しない方針）。
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // 旧世代のキャッシュを掃除する
      const names = await caches.keys()
      await Promise.all(
        names.filter((name) => name.startsWith('cas-') && name !== CACHE_NAME).map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

/** ハッシュ付きの不変資産か（Vite の出力先） */
function isHashedAsset(url) {
  return url.pathname.startsWith(`${BASE_PATH}assets/`)
}

/** index.html を返すべき要求か */
function isNavigation(request) {
  return request.mode === 'navigate'
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME)
  const hit = await cache.match(request)
  if (hit !== undefined) return hit
  const response = await fetch(request)
  if (response.ok) await cache.put(request, response.clone())
  return response
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME)
  try {
    const response = await fetch(request)
    if (response.ok) await cache.put(request, response.clone())
    return response
  } catch (err) {
    const hit = await cache.match(request)
    if (hit !== undefined) return hit
    // 初回訪問がオフラインの場合はここに来る。返せるものが無いのでブラウザ既定の
    // オフライン表示に委ねる（DV36 に記録）。
    throw err
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME)
  const hit = await cache.match(request)
  const fetching = fetch(request)
    .then(async (response) => {
      if (response.ok) await cache.put(request, response.clone())
      return response
    })
    .catch(() => undefined)
  if (hit !== undefined) return hit
  const fetched = await fetching
  if (fetched !== undefined) return fetched
  throw new Error(`取得できませんでした: ${request.url}`)
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // 外部は触らない
  if (!url.pathname.startsWith(BASE_PATH)) return // 同一オリジンの別アプリは触らない

  if (isNavigation(request)) {
    event.respondWith(networkFirst(request))
    return
  }
  if (isHashedAsset(url)) {
    event.respondWith(cacheFirst(request))
    return
  }
  event.respondWith(staleWhileRevalidate(request))
})
