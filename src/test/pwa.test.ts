/**
 * PWA（F16）の検証。
 *
 * 手書き Service Worker で事故が起きやすいのは**キャッシュ戦略の分岐**なので、
 * `public/service-worker.js` を疑似 Service Worker グローバルの中で実行し、
 * 要求の種類ごとにどの戦略が選ばれるかを実際に確かめる。
 * （jsdom には Service Worker が無いため、実 SW を動かすことはできない。
 *  Dedicated Worker のテストと同じ考え方 —— ロジックを直接動かして検証する。）
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

const BASE = '/audience_simulator/'
const ORIGIN = 'https://example.test'

interface FakeResponse {
  ok: boolean
  body: string
  clone: () => FakeResponse
}

function makeResponse(body: string, ok = true): FakeResponse {
  const res: FakeResponse = { ok, body, clone: () => makeResponse(body, ok) }
  return res
}

/** Map で裏打ちした最小の Cache / CacheStorage */
function makeCaches() {
  const stores = new Map<string, Map<string, FakeResponse>>()
  const open = (name: string) => {
    let store = stores.get(name)
    if (store === undefined) {
      store = new Map()
      stores.set(name, store)
    }
    const s = store
    return Promise.resolve({
      match: (req: { url: string }) => Promise.resolve(s.get(req.url)),
      put: (req: { url: string }, res: FakeResponse) => {
        s.set(req.url, res)
        return Promise.resolve()
      },
    })
  }
  return {
    api: {
      open,
      keys: () => Promise.resolve([...stores.keys()]),
      delete: (name: string) => Promise.resolve(stores.delete(name)),
    },
    stores,
  }
}

interface LoadedWorker {
  handlers: Map<string, (event: unknown) => void>
  caches: ReturnType<typeof makeCaches>
  fetchMock: ReturnType<typeof vi.fn>
  /** fetch イベントを流し、respondWith に渡された Promise を返す */
  dispatchFetch: (url: string, init?: { mode?: string; method?: string }) => Promise<FakeResponse>
}

/** service-worker.js を疑似グローバルの中で読み込む */
function loadServiceWorker(options: { offline?: boolean } = {}): LoadedWorker {
  const source = readFileSync('public/service-worker.js', 'utf-8')
  const handlers = new Map<string, (event: unknown) => void>()
  const cachesImpl = makeCaches()

  let calls = 0
  const fetchMock = vi.fn((req: { url: string }) => {
    if (options.offline === true) return Promise.reject(new Error('offline'))
    calls += 1
    // 呼び出しごとに中身を変え、「キャッシュから返ったか」を区別できるようにする
    return Promise.resolve(makeResponse(`network#${calls}:${req.url}`))
  })

  const self = {
    location: { href: `${ORIGIN}${BASE}service-worker.js`, origin: ORIGIN },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers.set(type, handler)
    },
    clients: { claim: () => Promise.resolve() },
    skipWaiting: vi.fn(),
  }

  // service-worker.js は self / caches / fetch / URL を参照する
  const run = new Function('self', 'caches', 'fetch', 'URL', source) as (
    self: unknown,
    caches: unknown,
    fetch: unknown,
    url: unknown,
  ) => void
  run(self, cachesImpl.api, fetchMock, URL)

  async function dispatchFetch(url: string, init: { mode?: string; method?: string } = {}) {
    const handler = handlers.get('fetch')
    if (handler === undefined) throw new Error('fetch ハンドラが登録されていない')
    const request = { url, method: init.method ?? 'GET', mode: init.mode ?? 'no-cors' }
    let responded: Promise<FakeResponse> | undefined
    handler({ request, respondWith: (p: Promise<FakeResponse>) => { responded = p } })
    if (responded === undefined) throw new Error('respondWith が呼ばれなかった（素通し）')
    return responded
  }

  return { handlers, caches: cachesImpl, fetchMock, dispatchFetch }
}

// ---- 1. manifest -----------------------------------------------------------

describe('manifest.json（F16）', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf-8')) as Record<string, unknown>

  it('インストール可能性に必要な項目が揃っている', () => {
    expect(manifest.name).toBe('Comedy Audience Simulator')
    expect(typeof manifest.short_name).toBe('string')
    expect(manifest.start_url).toBeDefined()
    expect(manifest.display).toBe('standalone')
    expect(manifest.background_color).toBeDefined()
    expect(manifest.theme_color).toBeDefined()
  })

  it('192px 以上のアイコンと maskable を持つ', () => {
    const icons = manifest.icons as { src: string; sizes: string; purpose?: string }[]
    const sizes = icons.map((i) => Number.parseInt(i.sizes.split('x')[0] ?? '0', 10))
    expect(Math.max(...sizes)).toBeGreaterThanOrEqual(512)
    // Chrome のインストール要件は 192px 以上
    expect(sizes.some((s) => s >= 192)).toBe(true)
    expect(icons.some((i) => i.purpose === 'maskable')).toBe(true)
  })

  it('パスが相対で、base を変えても壊れない（vite.config.ts の base 1 か所に追従）', () => {
    const icons = manifest.icons as { src: string }[]
    expect(String(manifest.start_url).startsWith('/')).toBe(false)
    expect(String(manifest.scope).startsWith('/')).toBe(false)
    for (const icon of icons) expect(icon.src.startsWith('/')).toBe(false)
  })

  it('宣言したアイコンが実在し、宣言どおりの寸法である', () => {
    const icons = manifest.icons as { src: string; sizes: string }[]
    for (const icon of icons) {
      const buf = readFileSync(`public/${icon.src}`)
      // PNG シグネチャ + IHDR の幅・高さ
      expect(buf.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
      const [w, h] = icon.sizes.split('x').map((n) => Number.parseInt(n, 10))
      expect(buf.readUInt32BE(16), `${icon.src} の幅`).toBe(w)
      expect(buf.readUInt32BE(20), `${icon.src} の高さ`).toBe(h)
    }
  })
})

// ---- 2. Service Worker のキャッシュ戦略 -------------------------------------

describe('Service Worker のキャッシュ戦略（F16）', () => {
  it('install / activate / fetch を登録する', () => {
    const sw = loadServiceWorker()
    expect([...sw.handlers.keys()].sort()).toEqual(['activate', 'fetch', 'install'])
  })

  it('ナビゲーションは network-first（毎回ネットワークを見る）', async () => {
    const sw = loadServiceWorker()
    const url = `${ORIGIN}${BASE}`
    const first = await sw.dispatchFetch(url, { mode: 'navigate' })
    expect(first.body).toBe(`network#1:${url}`)
    const second = await sw.dispatchFetch(url, { mode: 'navigate' })
    // キャッシュ済みでも毎回ネットワークを見る（index.html は不変ではないため）。
    // 2 回目が #2 = 新しく取り直した中身であることで cache-first でないと分かる。
    expect(second.body).toBe(`network#2:${url}`)
    expect(sw.fetchMock).toHaveBeenCalledTimes(2)
  })

  it('オフラインのナビゲーションはキャッシュ済み index.html で起動できる', async () => {
    const online = loadServiceWorker()
    const url = `${ORIGIN}${BASE}`
    await online.dispatchFetch(url, { mode: 'navigate' })
    // 同じキャッシュを引き継いだ状態でオフラインにする
    const offline = loadServiceWorker({ offline: true })
    const cache = await offline.caches.api.open('cas-v1')
    await cache.put({ url }, makeResponse('cached-index'))
    const res = await offline.dispatchFetch(url, { mode: 'navigate' })
    expect(res.body).toBe('cached-index')
  })

  it('初回訪問がオフラインなら返せるものが無く、失敗する（既知の制限。DV36）', async () => {
    const sw = loadServiceWorker({ offline: true })
    await expect(sw.dispatchFetch(`${ORIGIN}${BASE}`, { mode: 'navigate' })).rejects.toThrow()
  })

  it('ハッシュ付き資産は cache-first（2 回目はネットワークを見ない）', async () => {
    const sw = loadServiceWorker()
    const url = `${ORIGIN}${BASE}assets/index-Bcs5K1dZ.js`
    const first = await sw.dispatchFetch(url)
    const second = await sw.dispatchFetch(url)
    // ファイル名にハッシュが入っており中身は不変なので、1 回で足りる。
    // 2 回目も #1 のまま = キャッシュから返っている。
    expect(first.body).toBe(`network#1:${url}`)
    expect(second.body).toBe(`network#1:${url}`)
    expect(sw.fetchMock).toHaveBeenCalledTimes(1)
  })

  it('シミュレーション Worker のチャンクもハッシュ付き資産として扱われる（オフラインで動く）', async () => {
    const sw = loadServiceWorker()
    const url = `${ORIGIN}${BASE}assets/simulation.worker-CV8_XqDp.js`
    await sw.dispatchFetch(url)
    await sw.dispatchFetch(url)
    expect(sw.fetchMock).toHaveBeenCalledTimes(1)
  })

  it('ハッシュなしの同一オリジン資産は stale-while-revalidate（キャッシュを返しつつ裏で更新）', async () => {
    const sw = loadServiceWorker()
    const url = `${ORIGIN}${BASE}icon-192.png`
    const first = await sw.dispatchFetch(url)
    expect(first.body).toBe(`network#1:${url}`)
    const second = await sw.dispatchFetch(url)
    // 2 回目は #1（キャッシュ）が即返る一方、裏では再取得が走っている
    expect(second.body).toBe(`network#1:${url}`)
    expect(sw.fetchMock).toHaveBeenCalledTimes(2)
  })

  it('GET 以外は素通し（respondWith しない）', async () => {
    const sw = loadServiceWorker()
    await expect(sw.dispatchFetch(`${ORIGIN}${BASE}`, { method: 'POST' })).rejects.toThrow('素通し')
  })

  it('クロスオリジンは素通し（本アプリは外部通信をしない。product_spec §7）', async () => {
    const sw = loadServiceWorker()
    await expect(sw.dispatchFetch('https://other.test/x.js')).rejects.toThrow('素通し')
  })

  it('同一オリジンでもベースパス外は素通し（同居する別アプリを壊さない）', async () => {
    const sw = loadServiceWorker()
    await expect(sw.dispatchFetch(`${ORIGIN}/other-app/x.js`)).rejects.toThrow('素通し')
  })

  it('activate で旧世代のキャッシュだけを削除する', async () => {
    const sw = loadServiceWorker()
    await sw.caches.api.open('cas-v0')
    await sw.caches.api.open('cas-v1')
    await sw.caches.api.open('other-app-cache')
    const handler = sw.handlers.get('activate')
    if (handler === undefined) throw new Error('activate ハンドラなし')
    let waited: Promise<unknown> | undefined
    handler({ waitUntil: (p: Promise<unknown>) => { waited = p } })
    await waited
    const names = await sw.caches.api.keys()
    expect(names).toContain('cas-v1')
    expect(names).not.toContain('cas-v0')
    expect(names).toContain('other-app-cache') // 他アプリのキャッシュは消さない
  })

  it('skipWaiting は呼ばない（実行中のページが別世代を見に行くのを避ける）', () => {
    const sw = loadServiceWorker()
    const handler = sw.handlers.get('install')
    if (handler === undefined) throw new Error('install ハンドラなし')
    handler({ waitUntil: () => {} })
    // 呼ばれていないこと自体が設計上の意図（service-worker.js の説明を参照）
    expect(readFileSync('public/service-worker.js', 'utf-8')).not.toMatch(/self\.skipWaiting\(\)/)
  })
})

// ---- 3. 登録ロジック --------------------------------------------------------

describe('registerServiceWorker（F16）', () => {
  it('Service Worker 非対応なら false を返し、例外を投げない', async () => {
    const { registerServiceWorker } = await import('../pwa/registerServiceWorker')
    // jsdom の navigator には serviceWorker が無い
    expect('serviceWorker' in navigator).toBe(false)
    await expect(registerServiceWorker()).resolves.toBe(false)
  })

  it('登録が拒否されても false を返し、アプリの起動を妨げない', async () => {
    vi.stubGlobal('navigator', {
      serviceWorker: { register: () => Promise.reject(new Error('blocked')) },
    })
    vi.stubGlobal('window', { isSecureContext: true })
    const { registerServiceWorker } = await import('../pwa/registerServiceWorker')
    await expect(registerServiceWorker()).resolves.toBe(false)
    vi.unstubAllGlobals()
  })

  it('非セキュアコンテキストでは登録を試みない', async () => {
    const register = vi.fn()
    vi.stubGlobal('navigator', { serviceWorker: { register } })
    vi.stubGlobal('window', { isSecureContext: false })
    const { registerServiceWorker } = await import('../pwa/registerServiceWorker')
    await expect(registerServiceWorker()).resolves.toBe(false)
    expect(register).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})

// ---- 4. index.html の配線 ---------------------------------------------------

describe('index.html の PWA 配線', () => {
  const html = readFileSync('index.html', 'utf-8')

  it('manifest / theme-color / apple-touch-icon を宣言している', () => {
    expect(html).toMatch(/<link rel="manifest" href="\/manifest\.json"/)
    expect(html).toMatch(/<meta name="theme-color"/)
    expect(html).toMatch(/<link rel="apple-touch-icon"/)
  })

  it('theme-color が manifest と一致する（ブラウザ UI の色が食い違わない）', () => {
    const manifest = JSON.parse(readFileSync('public/manifest.json', 'utf-8')) as { theme_color: string }
    expect(html).toContain(`content="${manifest.theme_color}"`)
  })
})
