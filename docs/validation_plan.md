# CAS 検証・テスト計画

Status: Draft v0.1。テストランナー: Vitest。simロジック（src/sim/）はUI非依存で全項目を単体テスト可能にする。

## 1. 不変条件（Invariants）

すべてのrunで常に成立すべき性質。ユニットテストとプロパティベーステストの両方の対象。

| ID | 不変条件 |
| --- | --- |
| I1 | すべての確率・正規化値は [0,1]（NaN/Infinity禁止） |
| I2 | 同一 config + seed + modelVersion・同一JSエンジン/バージョンであれば result JSON が完全一致（決定性）。異なるブラウザ・OS間での完全なバイト同一性は保証しない（IEEE 754の超越関数がimplementation-approximatedであるため）<!-- fixed: A22 --> |
| I3 | laughed=false ⇒ laughIntensity=0 かつ noLaughReason が設定される |
| I4 | understood=false ⇒ callbackBonus=0 |
| I5 | socialContagionContribution ≤ 1、soc係数=0 ⇒ 全反応で socialContagionContribution=0 |
| I6 | 会場笑い量 ≤ 観客数 ×最大強度（正規化後 ≤ 1） |
| I7 | Monte Carlo実行の前後で、単発シミュレーションの状態オブジェクトが参照・値ともに不変 |
| I8 | delivery補正後の値は原値±maxDeliveryShift内かつ[0,1]内 |
| I9 | イベント評価順は入力順序（配列の並び）に依存しない（startTime,idでソートしてから評価） |
| I10 | traitsはrun中に一切変更されない（freezeして検証） |

## 2. 要求仕様のテスト項目と対応

| 要求 | テスト内容 | 期待 |
| --- | --- | --- |
| Seed再現性 | 同一configで2回実行しdeep equal / 異なるseedで差分があること | I2 |
| 0人 | audience size=0 | 例外なく完走、指標はnull/空、warning出力 |
| 最大人数 | size=300 | 完走、性能予算内（§5） |
| 空の台本 | events=[] | 完走、timeToFirstLaugh=null、全指標が空を示す |
| 同時刻イベント | 同一startTime複数 | I9、両方評価され順序が決定的 |
| 極端なパラメータ | 全featureVector=0 / =1、coeff境界値 | I1維持、クラッシュなし |
| 全員同一属性 | プリセット分散sd=0 | 生成traitsが全一致、結果の個人差はrng由来のみ |
| 伝播=0 | soc.*=0 | I5。各agentの反応がneighbor構成に不依存（neighborシャッフルで結果不変） |
| 伝播=最大 | soc最大 + contagionCeiling検証 | 内的amusement≈0の集団で expressedLaughRate ≤ ceiling相当値。「全員必ず笑う」にならない |
| 理解率≈0 | comprehensibility=0, knowledgeDependency=1, knowledgeProfile=0 | confusionRate≈1、表出はphysicalityバイパス+つられ分のみ |
| 高攻撃性 | aggression=1 × offenseSensitivity高プリセット | offenseRate上昇、mood低下、attackを好む嗜好層では逆に反応維持（セグメント差の検証） |
| callback参照先不在 | 存在しないtargetEventId | スキーマ検証で実行前に拒否（エラーパス明示） |
| callback参照先が未来 | startTimeが自分より後 | 同上 |
| MCの独立性 | I7 | 前後スナップショット比較 |
| 不正JSON import | 型不一致/範囲外/ID重複/参照切れ/巨大ファイル | 全拒否 + パス付きエラーメッセージ。部分importしない |
| localStorage超過 | QuotaExceededErrorをモック | 保存失敗を返し、UIにエラー表示（クラッシュ・無限リトライなし） |

## 3. モデル挙動の傾向テスト（単調性・妥当性）

係数の絶対値ではなく**方向**を固定するテスト。将来の校正でも壊れてはいけない性質。

- comprehensibilityを上げると（他固定・多seed平均で）comprehensionRateが単調非減少
- inhibitionを上げると expressedLaughRate が単調非増加、suppressed比率が非減少
- tensionBuild→reliefPotentialの並びは、reliefPotential単独より平均amusementが高い（緊張と緩和）
- callbackは、参照先を理解した観客群で、理解しなかった群よりcallbackイベントのamusementが高い
- fatigueSensitivity高集団は台本後半のexpressedLaughRateの低下幅が大きい
- performerFamiliarity高プリセットは timeToFirstLaugh の平均が短い（trustTermの検証）
- 演者フィードバック: 連続スベり後に confidence が低下し、delivery補正が±0.15を超えない

これらは多seed平均（例: 32 seed）で比較し、フレーク防止のため固定seed列を使う。

## 4. プロパティベーステスト（導入判断: 採用、Phase 2）

- ライブラリ: fast-check
- 対象: ランダム生成した合法config（arbitraryでScript/Agent群を生成）に対し §1 の I1〜I10 を検証
- ランダム生成した**不正**JSONに対しスキーマ検証が例外なくreject/acceptを返す（クラッシュしない）
- MVP期はI1/I2/I3/I5/I7を手書きケースでカバーし、Phase 2でarbitrary化する（実装計画参照）。判断理由: 不変条件が明文化済みでarbitrary定義のコストに見合う。ただしMVPの納期リスクを避けるため後置

## 5. 性能テスト

- ベンチ: 300人 × 200イベント × 15分台本 1run < 1000ms（CIのubuntu-latest基準、Vitest bench）
- Monte Carlo 100run × 100人 × 60イベント < 10s（超過ならWorker化を前倒し）

## 6. UIテスト（最小限）

- スキーマ検証エラーの表示、条件変更警告バナー、Reset確認ダイアログをTesting Libraryでスモークテスト
- E2Eは MVPでは導入しない（Phase 2でPlaywright検討）

## 7. CIゲート

main push / PR: `oxlint` → `vitest run`（unit + invariant） → `tsc -b && vite build` の全成功時のみPagesへdeploy。ベンチはnightly相当ではなくPR時に閾値超過で警告（失敗にはしない）。
