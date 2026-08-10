# CAS シミュレーションモデル仕様

Status: Draft v0.1 / modelVersion: cas-model-0.1.0（実装時にresultへ記録）

本文書のすべての式・係数は**未検証の仮説**である。係数値は「もっともらしい初期値」であり、実測校正（Phase 3）までの暫定値であることをアプリ内ⓘでも表示する。

## 1. 時間モデル

- 離散tick、`tickSeconds = 0.25`（MVP固定）。
- 各tickで「開始するScriptEvent」を検出し、開始tickに反応パイプラインを1回評価する。イベントのduration中は表出（笑い声）が持続・減衰する。
- 反応には `reactionDelay`（0.2〜1.2秒程度）があり、表出はイベント開始から遅延して立ち上がる。これにより会場笑い量カーブは連続的になる。
- 台本終了後、`coeff.time.afterglowSeconds`（既定4秒）だけ余韻tickを回して減衰を収める。
- 同時刻イベントは同tickで評価する。評価順は `startTime, id` の辞書順で固定し、再現性を保証する（相互影響は次tickから）。

## 2. 乱数設計

- 中核RNGは splitmix64 でシードを拡張した mulberry32 系（依存ゼロ・高速・十分な品質）。
- **ストリーム分割**: `rng(seed, streamKey)` で `generation` / `agent:{id}` / `venue` / `performer` のサブストリームを作る。目的は (a) エージェント追加・削除が他エージェントの乱数列を壊さない、(b) 評価順変更に対する頑健性。
- simロジック内 `Math.random` 禁止はoxlintの `no-restricted-globals` 相当ルール + テストで担保。
- Monte Carlo: run i のseedは `hash(baseSeed, i)`。UGSの `baseSeed + i` より衝突・相関に強い。

## 3. 反応パイプライン（イベントe × 観客a、10段）

各段の出力は次段の入力。数式中 `T=a.traits, S=a.state, V=venueState, F=e.featureVector, D=e.delivery, C=coeff`。すべて計算後 clamp(0,1)。

### Stage 1: 注意（attended?）

```
pAttend = S.attention
        × mix(1, V.collectiveAttention, C.attn.venuePull)      // 会場の集中に引っ張られる
        × (1 - C.attn.fatiguePenalty × S.fatigue)
        + C.attn.saliencyBonus × max(D.volume, D.gesture, F.physicality)
attended = bernoulli(pAttend)
```
不成立 → noLaughReason='notAttending'、以降スキップ（ただしStage 7の受動的伝播判定にだけは進む。ぼんやりしていても周囲の爆笑には気づく）。

### Stage 2: 知覚（perceived?）

```
perceiveQ = D.volume × seatFactor(a.seat) × D.confidence^0.5
pPerceive = sigmoid_k(perceiveQ, C.perc)
```
`seatFactor` は行番号による減衰（MVPでは線形、Phase 3で会場音響）。不成立 → 'notPerceived'。

### Stage 3: 理解（understood?）

`T.knowledgeProfile.subculture` は「**その台本が前提とする言語文化**への親しみ」である
（modelVersion 0.6.0 / docs/deviations.md DV39）。特定の文化（かつては日本語文脈）を
指すのではない。どの言語文化かは台本の `metadata.language` で決まり、観客生成の前に
`composeAudienceParams(type, region, scriptLanguage)` が国別の差分をその言語で引いて
確定させる。したがって**下の式自体は言語を知らなくてよい**（1 run = 1 台本なので、
trait が run 中に不変という不変条件 I10 も保たれる）。

```
knowledgeFit = 1 - F.knowledgeDependency × (1 - T.knowledgeProfile.general)
             - F.culturalDependency  × (1 - T.knowledgeProfile.subculture) の合成（下限0）
loadPenalty  = C.comp.loadWeight × S.comprehensionLoad
speedFit     = 1 - C.comp.tempoMismatch × |D.tempo - 0.5 - (T.comprehensionSpeed - 0.5)|
pUnderstand  = F.comprehensibility × knowledgeFit × speedFit − loadPenalty
             + C.comp.exposureBonus × T.comedyExposure × (1 - F.comprehensibility)
understood   = bernoulli(pUnderstand); comprehensionConfidence = pUnderstand
```
不成立 → 'notUnderstood'。ただしF.physicalityが高い場合は部分理解として `partialFactor = F.physicality × C.comp.physicalBypass` を持って先へ進める（見た目で笑える）。

### Stage 4: 期待差分（effective surprise）

```
effSurprise = F.surprise × (1 - F.predictability × T.comedyExposure)   // 玄人ほど先が読める
            × (1 + C.exp.gapBonus × max(0, F.surprise - S.expectation))
```
callbackの場合: 参照先がS.memoryにあり `understood=true` なら
`callbackBonus = F.callbackStrength × memoryStrength × C.exp.callbackWeight`、なければ0（**理解していない客にcallbackは効かない**）。

### Stage 5: 評価（appraisal）

```
prefFit  = Σ_k F[k] × T.humorPreferences[k] / Σ_k F[k]   // 嗜好内積（正規化）
genreFit = T.genrePreferences[script.format]
offense  = F.aggression × T.offenseSensitivity × (1 - T.humorPreferences.aggression)
         + F.embarrassment × T.offenseSensitivity × C.appr.embarrassWeight
empathyGain = F.relatability × T.empathy
appraisal = C.appr.wPref×prefFit + C.appr.wGenre×genreFit + C.appr.wEmpathy×empathyGain
          + C.appr.wMood×(S.mood - 0.5) − C.appr.wOffense×offense
```

### Stage 6: おかしみ（amusement、社会影響前）

```
core   = C.amu.wIncong×F.incongruity + C.amu.wSurprise×effSurprise + callbackBonus
relief = S.tension × F.reliefPotential × C.amu.reliefWeight        // 緊張と解放
amusement = (core + relief) × appraisalGate(appraisal)             // 評価が低いと減衰
          × (understood ? comprehensionConfidence : partialFactor)
          × (1 - C.amu.fatigueDamp × S.fatigue)
          × noveltyTerm(F.novelty, T.noveltySeeking)
```
`appraisalGate` は単調増加の飽和関数。
**offense ≥ C.metric.offenseFloor かつ offense > amusement** のとき評価主因を 'offended' とする。
絶対下限を併せて要求するのは、相対比較だけだと amusement がほぼ 0 のイベント（silence の
「（間）」等）で無視できる大きさの offense でも成立し、offenseRate が「不快だった比率」ではなく
「おかしみがゼロだった比率」を測る指標に化けるため（modelVersion 0.5.0 / docs/deviations.md DV37）。

### Stage 7: 社会的影響（social modulation）

**アンチカスケード設計**（「どんなネタでも全員笑う」を防ぐ）:

1. 社会項は**前tickまでの表出**のみを参照する（同tick内の相互参照禁止 = 2パス不要で決定的）。
2. 社会項単独では表出確率を `C.soc.contagionCeiling`（既定 0.105）までしか押し上げない。
   <!-- DV29: gain 3.0→10.0 に合わせて 0.35→0.105。socialBoost は gain × (amusement + socialBoost)
        の形で効くため、gain を上げると社会項の影響も同じだけ強まる。gain × ceiling を 1.05 に保つ -->
3. つられ笑いの強度上限は本人のamusementに依存: `maxContagionIntensity = 0.3 + 0.5×amusement`。
4. 会場項は飽和関数を通す（笑い量2倍→影響2倍にはならない）。

```
localTerm  = mean(neighborLaughIntensity_prevTicks) × T.conformity × C.soc.localWeight
globalTerm = sat(V.recentLaughterLevel) × T.conformity × V.socialPermissionToLaugh × C.soc.globalWeight × venue.intimacy
trustTerm  = S.performerTrust[e.performerId] × C.soc.trustWeight
socialBoost = min(localTerm + globalTerm + trustTerm, C.soc.contagionCeiling)
```

### Stage 8: 表出（laugh?）

```
inhibitionEff = T.inhibition × (1 - V.socialPermissionToLaugh × C.expr.permissionRelief)
laughProbability = sigmoid( C.expr.gain × (amusement + socialBoost)
                          + C.expr.wReadiness × S.laughterReadiness
                          + C.expr.wExpress × T.expressiveness
                          − C.expr.wInhib × inhibitionEff
                          − C.expr.bias )
laughed = bernoulli(laughProbability)
laughIntensity = laughed ? clamp(amusement×(0.6+0.4×T.expressiveness) + contagionPart, cap) : 0
laughDuration  = base(C) × laughIntensity × (1 + F.reliefPotential×S.tension)
reactionDelay  = C.expr.delayBase − C.expr.delaySpeed×T.comprehensionSpeed + jitter(rng)
socialContagionContribution = contagionPart / max(laughIntensity, ε)
```
`gain` は amusement と socialBoost の**両方**に掛かるが素質項（`wReadiness` / `wExpress` /
`wInhib`）には掛からない。したがって `gain` を変えると社会項と素質項の相対的な効きが
一緒に動く。DV29 の校正（modelVersion 0.7.0）で `gain` を 3.0 → 10.0 にした際は、
素質項を同じ比（3.33 倍）で、`soc.contagionCeiling` を逆比（×3/10）でスケールし、
**`gain × その項` の値を校正前と同じに保った**。そうしないとアンチカスケード設計が
3.33 倍弱まり、素質による表出差が 1/3.33 に薄まる（どちらも実測で確認済み）。

判定分岐:
- amusement高 & laughed=false → 'suppressed'
- amusement低 & laughed=true & socialBoost主導 → primaryReason='socialContagion'（つられ笑い）
- fatigue主因の減衰 → 'fatigued'

### Stage 9: 周囲・演者への影響（次tick反映）

- 会場: `V.recentLaughterLevel` に強度×人数比を加算（指数減衰 半減期 C.venue.laughHalfLife=2s）。`roomWarmth` は笑い量のEMAで緩やかに上昇、無反応区間で緩やかに低下。`socialPermissionToLaugh` は「表出者比率」のEMA。`collectiveTension` は tensionBuild で上昇、笑いで解放。
- 演者: §7参照。
- 近傍: socialNeighborsのlocalTerm入力として翌tickから参照。

### Stage 10: 個人状態更新

- `fatigue += C.state.fatiguePerEvent × T.fatigueSensitivity × (F.cognitiveLoad + laughIntensity×0.5)`（笑いも体力を使う）
- `comprehensionLoad`: `+F.cognitiveLoad`、tickごとに指数減衰
- `mood`: amusementで上昇、offenseで低下（EMA）
- `expectation`: 直近の笑い密度から更新（笑いが続くと期待は上がるが、Stage 4のgapBonusにより「上がった期待を超えないと驚けない」＝中だるみが自然に発生する）
- `tension`: tensionBuildで加算、reliefで減算
- `laughterReadiness`: 笑った直後に上昇、数秒で減衰
- `memory`: understoodのイベントを strength=amusement+comprehensionConfidence で push、時間減衰
- `performerTrust`: そのperformerのイベントで笑えたら微増、スベり（会場全体が低反応）に立ち会うと微減
- `attention`: silence/transitionで回復、長い exposition で低下

## 4. 「4つの区別」の実装保証

| 区別 | 実装上の判定 |
| --- | --- |
| 理解できない | Stage 3不成立（notUnderstood） |
| 理解したが面白くない | understood=true & amusement < θ（understoodNotAmused / offended）。offended は offense ≥ C.metric.offenseFloor を併せて要する（DV37） |
| 面白いが声に出さない | amusement ≥ θ & laughed=false（suppressed） |
| 周囲につられて笑う | laughed=true & socialContagionContribution > 0.5 |

Results画面の「笑わなかった理由」円グラフと観客インスペクターは、この分類をそのまま表示する。

## 5. 伝播の分離（要求仕様対応）

| 成分 | 実装箇所 |
| --- | --- |
| 内容そのもの | Stage 6 amusement |
| 演技による増幅 | Stage 2 perceiveQ、Stage 6のemotionalIntensity/pause補正（C.amu.deliveryBoost×(D.emotionalIntensity + D.pauseAfter×timing項)） |
| 近隣局所伝播 | Stage 7 localTerm |
| 会場広域伝播 | Stage 7 globalTerm |
| 演者への事前期待 | 初期performerTrust = f(basePopularity × performerFamiliarity)、Stage 7 trustTerm |
| 表出抑制 | Stage 8 inhibitionEff |

## 6. 会場状態の更新規則（要約）

すべてEMAまたは指数減衰で、時定数はC.venueに集約。roomFatigueは経過時間と累積笑い量で単調増加し、Stage 6のfatigueDampに個人fatigueと合算で効く。collectiveAttentionは個人attentionの平均のEMA。

## 7. 演者フィードバック（MVP簡易版）

各イベント終了時に「直近3イベントの会場反応スコア」を計算し:

- ウケ（スコア高）: confidence↑, momentum↑, stress↓ → `tempoAdjustment` を+側へ微調整、pauseAfterをわずかに伸ばす（笑い待ち）
- スベり: confidence↓, stress↑, timingStability↓ → tempoが不安定化（rng微揺らぎ幅増）、confidence補正がD.confidenceに乗る

補正は **delivery原値±0.15にclamp**。台本のイベント列・テキストは一切変更しない（自動アドリブなし）。improvisationTendencyは状態として更新・表示するのみでMVPでは行動に使わない。

## 8. 指標定義（三層）

### 局所性能（EventMetrics、各イベント）

attentionRate / comprehensionRate / amusementRate（amusement≥θの比率）/ expressedLaughRate / averageLaughIntensity（表出者平均）/ socialContagionShare（表出者のうちcontribution>0.5の比率）/ confusionRate（notUnderstood比率）/ offenseRate。分母は常に「観客総数」、averageのみ表出者数。分母0は null 表示（0と区別）。

### 台本構成（ScriptMetrics）

| 指標 | 定義 |
| --- | --- |
| timeToFirstLaugh | 表出者比率（laughersFraction）が閾値C.metric.laughThresholdFractionを初めて超えた時刻（超えなければnull）<!-- fixed: DV17 表出者比率ベースへ --> |
| laughDensity | 閾値超え時間比率 |
| maximumLaughPeak | 会場笑い量の最大値と時刻 |
| sustainedLaughterDuration | 閾値超えの最長連続時間 |
| longestDrySpell | 閾値未満の最長連続時間（=中だるみ区間。区間座標も返す） |
| setupEfficiency | setup系イベント総時間に対する後続joke群のamusement総量 |
| callbackLift | callbackイベントの平均amusement −（同一特徴量でcallbackBonus=0とした反実仮想再計算）の差 |
| escalationStrength | escalation連鎖内でのlaughIntensity勾配 |
| pacingVariation | イベント間隔とlaughカーブの分散指標 |
| cognitiveLoadCurve / audienceFatigueCurve | 平均state時系列（グラフ用配列） |
| endingLift | 終盤20%の平均笑い量 ÷ 全体平均（>1で尻上がり） |

callbackLiftの反実仮想は同一seed・同一乱数ストリームで該当イベントのみ再評価する決定的計算とする（追加runは不要）。注: 再評価の範囲は **rng を消費しない Stage 4〜6 の純関数再評価に限定**する（callbackBonus=0 として再計算。Stage 1〜3 / 8 の確率的結果は元の run の値を流用する）。<!-- fixed: DV14 -->

### 観客適合（SegmentMetrics）

セグメント軸: ageBand / gender / comedyExposure(3分位) / 支配的humorPreference / genrePreference / performerFamiliarity(3分位)。各セグメントで comprehensionRate, expressedLaughRate, meanIntensity, disengagement（終盤attention+engagement平均の低下幅）を算出。**セグメント人数を常に併記**し、n<5は「参考値」バッジを付ける。

## 9. ModelCoefficients

すべての係数を1つの名前付きオブジェクトに集約する。抜粋:

```ts
const defaultCoefficients: ModelCoefficients = {
  modelVersion: 'cas-model-0.1.0',
  time:  { tickSeconds: 0.25, afterglowSeconds: 4 },
  attn:  { venuePull: 0.3, fatiguePenalty: 0.4, saliencyBonus: 0.15 },
  perc:  { k: 6, mid: 0.35 },
  comp:  { loadWeight: 0.35, tempoMismatch: 0.5, exposureBonus: 0.2, physicalBypass: 0.6 },
  exp:   { gapBonus: 0.5, callbackWeight: 0.6 },
  appr:  { wPref: 0.45, wGenre: 0.15, wEmpathy: 0.2, wMood: 0.1, wOffense: 0.6, embarrassWeight: 0.5 },
  amu:   { wIncong: 0.5, wSurprise: 0.35, reliefWeight: 0.4, fatigueDamp: 0.35, deliveryBoost: 0.25 },
  soc:   { localWeight: 0.25, globalWeight: 0.2, trustWeight: 0.1, contagionCeiling: 0.105 }, <!-- fixed: DV29 -->
  expr:  { gain: 10.0, bias: 3.0, wReadiness: 1.0, wExpress: 1.33, wInhib: 2.67,
           permissionRelief: 0.5, delayBase: 0.8, delaySpeed: 0.5 }, <!-- fixed: DV29 表出係数の校正 -->
  state: { fatiguePerEvent: 0.015, /* 各EMA時定数… */ },
  venue: { laughHalfLife: 2.0, warmthTau: 20, permissionTau: 10 },
  performer: { feedbackWindow: 3, maxDeliveryShift: 0.15 },
  metric: { amusedThreshold: 0.25, offenseFloor: 0.05, laughThresholdFraction: 0.06 }, <!-- fixed: DV17 表出者比率 / DV37 offenseFloor / DV29 θ 0.35→0.25・laughThresholdFraction 0.10→0.06 -->
```
（注: metric.offenseFloor は 'offended' 判定に要する offense の絶対下限。0.05 の根拠は
src/simulation/models/coefficients.ts の MetricCoefficients.offenseFloor と docs/deviations.md DV37。
注: metric.laughThresholdFraction は「笑いが起きている」とみなす**表出者比率**の閾値。
S7 で roomLaughThreshold 0.15→0.02、S11/DV17 で表出者比率ベースへ改名・再較正 0.10。docs/deviations.md DV17）
```yaml
};
```

規約:
- 係数の追加・変更は必ずmodelVersionを上げる（semver: 挙動が変わればminor以上）
- 各係数にJSDocで「意味・根拠（なければ『恣意的な初期値』と明記）・妥当域」を書く
- resultには使用したcoefficientsのハッシュとmodelVersionを記録する
- Phase 3の校正はこのオブジェクトの差し替えとして実装する
- modelVersion と tickSeconds は coefficientsOverride で変更不可（スキーマ層で拒否）<!-- fixed: S3-review -->

## 10. モデルの既知の限界（アプリ内Aboutにも掲載）

1. 係数は実測データで校正されていない。出力は仮説モデルの挙動であり、実際の観客反応の予測値ではない。
2. featureVectorは利用者の主観入力であり、テキストから自動算出しない（Phase 2の下書き支援もルールベースの雛形に留まる）。同じ台本でも入力者の解釈で結果が変わる。
3. 属性（年齢帯・性別・国／地域）ごとの差はプリセットの仮定から生じるものであり、実在集団の性質の記述ではない。
4. 笑い以外の反応（拍手、ざわめき、ため息）はモデル化していない。
5. 演者フィードバックは限定的な近似で、実際の芸人の調整能力を表さない。
