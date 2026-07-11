# 設計書と実装の差異記録（Deviation Log）

設計書（docs/ 一式、Draft v0.1）と実装の間に見つかった矛盾・差異を記録する。
設計書は黙って無視せず、必ずここに「内容 / 判断 / 影響」を残す。
設計書本体は正式資料として原文を維持する（本ファイルは追記のみ）。

記録日はすべて 2026-07-11（S1〜S2 実装時）。

## DV1. リポジトリ名とベースパス

- **設計書**: implementation_plan.md §1〜§2 はリポジトリ名 `CAS`、Vite `base: '/CAS/'` を規定。
- **実装**: プロジェクト指示によりリポジトリ名は `comedy-audience-simulator`、`base: '/comedy-audience-simulator/'`。
- **判断**: プロジェクト指示を優先。base は vite.config.ts の `BASE_PATH` 定数 1 か所で変更可能にし、リポジトリ名確定時の変更コストを最小化した。
- **影響**: 軽微。Pages URL が変わるのみ。

## DV2. ディレクトリ構成（src/sim → src/simulation ほか）

- **設計書**: implementation_plan.md §2 は `src/sim/`（純ロジック）+ `src/ui/`（screens/ components/ store/ i18n/）を規定。
- **実装**: プロジェクト指示の構成を採用:
  - `src/sim/` → `src/simulation/`（`engine/` `models/` `rng/` `metrics/` `presets/`）
  - `src/sim/types.ts` `coefficients.ts` → `src/simulation/models/`
  - `src/sim/validate/` → `src/schemas/`（zod スキーマ置き場）
  - `src/ui/screens/` → `src/features/`（画面単位）
  - `src/ui/components/` → `src/components/`
  - `src/App.tsx` → `src/app/App.tsx`
  - `src/sim/generate/` `pipeline/` `monteCarlo.ts` は S4〜S8 で `src/simulation/` 配下に作成予定
- **判断**: 「UI とシミュレーションロジックの分離」「engine は合成のみ・式は段ごとにモジュール分割」という設計意図は完全に維持。ディレクトリ名のみの差異。
- **影響**: 以後のステップ（S3〜）では設計書のパス表記を本表で読み替える。

## DV3. ScriptEvent.performerId の型（設計書内部の不整合）

- **設計書**: domain_model.md §1 は型を `performerId: string` としつつ、コメントで「silence は null 許容」と規定しており、型と注記が矛盾。
- **実装**: `performerId: string | null` を採用（silence イベントのみ null 許容。S3 の zod スキーマで「silence 以外は non-null かつ performers 内に存在」を強制する）。
- **影響**: S3 のスキーマ実装で整合性ルール 1 と合わせて検証する。

## DV4. StateCoefficients の EMA 時定数が未規定

- **設計書**: simulation_model.md §9 は `state: { fatiguePerEvent: 0.015, /* 各EMA時定数… */ }` と省略表記。
- **実装**: S2 時点では規定済みの `fatiguePerEvent` のみ定義。mood / expectation / laughterReadiness などの EMA 時定数は S5〜S6（pipeline / engine 実装）で追加し、その際 modelVersion を上げる。
- **影響**: なし（コーディング規約どおり modelVersion で追跡）。

## DV5. TimelinePoint / AudiencePresetParams / SimulationConfigDigest の詳細

- **設計書**: domain_model.md §5〜§6 でフィールド構成が部分的にしか規定されていない（「seed, presetIds, size, scriptId, hash」「各 trait の分布指定」など）。
- **実装**: types.ts に暫定定義を置き、JSDoc に「S4 / S6〜S7 で確定する暫定定義」と明記した。
- **影響**: 該当ステップ着手時に本ログへ確定内容を追記する。

## DV6. PRIVACY.md は未作成（S13 で作成予定）

- **設計書**: implementation_plan.md §2 はリポジトリ直下に `PRIVACY.md` を置く構成。
- **実装**: S1 時点では未作成。プライバシー説明は S13（About・プライバシー整備）で About 画面と合わせて作成する。
- **影響**: なし（現時点で外部送信・保存機能が存在しないため）。

## DV7. Math.random 禁止の lint ルール

- **設計書**: simulation_model.md §2 は「oxlint の no-restricted-globals 相当ルール + テストで担保」。
- **実装**: oxlint 1.73 の `no-restricted-properties`（`Math` オブジェクトの `random` プロパティ制限、`src/simulation/**` のみ対象）で実現。`no-restricted-globals` で `Math` 全体を禁止すると `Math.min` 等も使えなくなるため、より適合するルールを選択。加えて Vitest（src/test/noMathRandom.test.ts）が simulation 配下全ファイルを走査する。
- **影響**: なし（設計意図どおり機械化を達成）。

## DV8. RNG のシード拡張の実装詳細

- **設計書**: simulation_model.md §2「splitmix64 でシードを拡張した mulberry32 系」「`rng(seed, streamKey)` でサブストリームを作る」。
- **実装**: streamKey を FNV-1a 64bit でハッシュし、seed と XOR した値を splitmix64 で 2 ステップ拡張して mulberry32 の 32bit 初期状態を導出（`createRng(seed, streamKey)`）。BigInt 演算はストリーム生成時のみで、tick ループ内では発生しない。Monte Carlo の run seed は `deriveRunSeed(baseSeed, i)`（splitmix64 混合）で導出（assumptions.md A9 どおり）。
- **影響**: なし（設計の意図＝ストリーム独立性・再現性・非相関を満たすことをテストで担保）。

## DV9. 演者フィードバックの補正対象 pauseBefore / pauseAfter（設計書間の不一致）

- **設計書**: domain_model.md §1 Delivery は演者フィードバックの補正対象を「tempo / pauseBefore / confidence / emotionalIntensity」と規定（assumptions.md A8 も同じ）。一方 simulation_model.md §7 は「ウケ時に tempoAdjustment を+側へ微調整、**pauseAfter** をわずかに伸ばす（笑い待ち）」と pauseAfter を挙げており、設計書間で不一致。
- **実装**: S2 時点では型定義のみで挙動は未実装。「笑い待ち」という意図からは pauseAfter が自然なため、S6（演者フィードバック実装）で pauseAfter を正とする案を暫定とし、着手時に確定して本ログと assumptions.md A8 の解釈を更新する。types.ts の Delivery JSDoc に不一致の注記を残した。
- **影響**: S6 まではなし。
