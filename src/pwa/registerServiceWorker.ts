/**
 * Service Worker の登録（PWA オフライン起動。docs/product_spec.md F16）。
 *
 * **`src/simulation/worker/` の Dedicated Worker とは別物**である（詳細は
 * `public/service-worker.js` の冒頭コメント）。ここで登録するのはネットワーク要求を
 * 横取りしてキャッシュから返す Service Worker で、シミュレーション計算とは無関係。
 *
 * 実体は `public/service-worker.js` に手書きで置いてある（ビルドを通さずそのまま配信）。
 * スコープはそのファイルの場所＝アプリのベースパスになるため、
 * `import.meta.env.BASE_URL`（vite.config.ts の `base` 1 か所から供給）を使う。
 */

/**
 * 登録を試みる。以下の場合は**何もせず false を返す**（例外は投げない）:
 * - Service Worker 非対応のブラウザ
 * - 非セキュアコンテキスト（http:// の本番配信など。localhost は除く）
 * - 登録が拒否された場合（CSP・権限等）
 *
 * オフライン対応は「あれば嬉しい」機能であり、これが失敗してもアプリ本体は動く。
 * そのため失敗は握りつぶし、アプリの起動を妨げない。
 */
export async function registerServiceWorker(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false
  // https か localhost でのみ登録できる。file:// や http:// の本番では諦める。
  if (typeof window !== 'undefined' && !window.isSecureContext) return false

  try {
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}service-worker.js`, {
      scope: import.meta.env.BASE_URL,
    })
    return true
  } catch {
    // 登録できない環境でもアプリは通常どおり動く（オフライン起動だけが効かない）
    return false
  }
}
