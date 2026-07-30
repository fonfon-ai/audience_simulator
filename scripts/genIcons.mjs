/**
 * PWA アイコン（PNG）を public/favicon.svg と同じ意匠で生成する（F16）。
 *   実行: node scripts/genIcons.mjs
 *
 * PNG を生成する理由: manifest の SVG アイコンは Chrome では通るが、
 * iOS の apple-touch-icon は PNG しか受け付けないため。
 * 依存最小の方針（docs/i18n.md §2 と同じ考え方）に従い、画像ライブラリを足さずに
 * Node 標準の zlib だけで PNG を書き出す。意匠は favicon.svg の再実装:
 * 金色の丸 + 黒い縁 + 目 2 つ + 半円の口。
 *
 * 出力は再現可能なのでコミットしてよい（再生成したければこのスクリプトを実行する）。
 */
import fs from 'node:fs'
import zlib from 'node:zlib'

/** favicon.svg と同じ配色 */
const GOLD = [0xf5, 0xc5, 0x42]
const INK = [0x33, 0x33, 0x33]

/**
 * 1 ピクセルの色を決める。座標は 32x32 の SVG 座標系に正規化して評価する。
 * @param {number} sx 0..32
 * @param {number} sy 0..32
 * @param {number} scale 図形全体の縮小率（maskable のセーフゾーン用）
 */
function shadeAt(sx, sy, scale) {
  // 中心 (16,16) を基準に scale 倍する（maskable は内側 80% に収める）
  const x = (sx - 16) / scale + 16
  const y = (sy - 16) / scale + 16
  const d = Math.hypot(x - 16, y - 16)

  if (d > 15.75) return null // 円の外（透明）
  if (d > 14.25) return INK // stroke（1.5 相当の縁）

  // 目（左右）
  if (Math.hypot(x - 10.5, y - 12.5) <= 2) return INK
  if (Math.hypot(x - 21.5, y - 12.5) <= 2) return INK

  // 口: 中心 (16,18) 半径 8 の下半円
  if (y >= 18 && Math.hypot(x - 16, y - 18) <= 8) return INK

  return GOLD
}

function crc32(buf) {
  // Node 20+ の zlib.crc32 を使う（自前実装より確実）
  if (typeof zlib.crc32 !== 'function') throw new Error('zlib.crc32 が必要です（Node 20+）')
  return zlib.crc32(buf) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeAndData = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typeAndData), 0)
  return Buffer.concat([len, typeAndData, crc])
}

/**
 * @param {number} size 出力ピクセル数（正方形）
 * @param {number} scale 図形の縮小率
 * @param {number[]|null} background 背景色（maskable は不透明にする必要がある）
 */
function renderPng(size, scale, background) {
  // 各行 = フィルタバイト(0) + RGBA * size
  const raw = Buffer.alloc(size * (1 + size * 4))
  let p = 0
  for (let py = 0; py < size; py++) {
    raw[p++] = 0 // filter: None
    for (let px = 0; px < size; px++) {
      // ピクセル中心で評価（0.5 オフセット）
      const sx = ((px + 0.5) / size) * 32
      const sy = ((py + 0.5) / size) * 32
      const c = shadeAt(sx, sy, scale)
      if (c === null) {
        if (background === null) {
          raw[p++] = 0
          raw[p++] = 0
          raw[p++] = 0
          raw[p++] = 0
        } else {
          raw[p++] = background[0]
          raw[p++] = background[1]
          raw[p++] = background[2]
          raw[p++] = 255
        }
      } else {
        raw[p++] = c[0]
        raw[p++] = c[1]
        raw[p++] = c[2]
        raw[p++] = 255
      }
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type: RGBA
  ihdr[10] = 0 // compression
  ihdr[11] = 0 // filter
  ihdr[12] = 0 // interlace

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const outputs = [
  // purpose: any（透過背景）
  ['public/icon-192.png', 192, 1, null],
  ['public/icon-512.png', 512, 1, null],
  // purpose: maskable（セーフゾーン内に収め、背景を不透明にする）
  ['public/icon-maskable-512.png', 512, 0.8, [0xf6, 0xf8, 0xfa]],
  // iOS の apple-touch-icon（透過非対応のため不透明背景）
  ['public/apple-touch-icon.png', 180, 1, [0xf6, 0xf8, 0xfa]],
]

for (const [file, size, scale, bg] of outputs) {
  const png = renderPng(size, scale, bg)
  fs.writeFileSync(file, png)
  // 書き出したものを読み直して IHDR を検証する（壊れた PNG を出さない）
  const check = fs.readFileSync(file)
  const sig = check.subarray(0, 8).toString('hex')
  if (sig !== '89504e470d0a1a0a') throw new Error(`${file}: PNG シグネチャが不正`)
  const w = check.readUInt32BE(16)
  const h = check.readUInt32BE(20)
  if (w !== size || h !== size) throw new Error(`${file}: サイズ不一致 ${w}x${h}`)
  console.log(`${file.padEnd(34)} ${size}x${size}  ${check.length} B`)
}
