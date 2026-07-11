# CAS ドメインモデル

Status: Draft v0.1。型はTypeScriptで示す。値は注記のない限り0〜1に正規化。

## 0. 設計方針

- **固定属性（traits）と可変状態（state）を型レベルで分離**する。traitsはrun中に不変、stateのみengineが更新する。
- **IDは文字列**（`scr_`, `evt_`, `agt_` プレフィックス）。参照は必ずIDで行い、スキーマ検証で整合性を確認する。
- すべてのトップレベル入出力型に `schemaVersion` を持たせ、import時のマイグレーション判断に使う。
- 係数は型に埋め込まず `ModelCoefficients` に集約する（simulation_model.md）。

## 1. 台本

```ts
type ComedyFormat = 'manzai' | 'conte' | 'pin' | 'rakugo' | 'other';

interface Script {
  schemaVersion: 1;
  id: string;
  title: string;
  format: ComedyFormat;
  durationSeconds: number;        // > 0。最終イベント終了時刻以上であること
  performers: Performer[];        // 1〜4人（MVP）
  events: ScriptEvent[];          // startTime昇順に正規化して保持
  metadata?: {
    author?: string;
    description?: string;
    language?: string;            // 'ja' 既定
    createdAt?: string;           // ISO 8601
  };
}

interface Performer {
  id: string;
  name: string;
  role?: 'boke' | 'tsukkomi' | 'solo' | 'other';
  basePopularity: number;         // 観客のperformerFamiliarityと掛け合わせる事前期待の素点
}
```

```ts
type EventType =
  | 'setup' | 'premise' | 'exposition'
  | 'joke' | 'tsukkomi' | 'callback' | 'reveal'
  | 'escalation' | 'actOut'
  | 'silence' | 'transition' | 'ending';

interface ScriptEvent {
  id: string;
  startTime: number;              // 秒。>= 0
  duration: number;               // 秒。> 0
  performerId: string | null;     // performers内に存在すること。eventType='silence' のときのみ null 許容（fixed: DV3）
  text: string;                   // 表示・ログ用。特徴量計算には使わない（明示featureVectorが正）
  eventType: EventType;
  targetEventIds?: string[];      // callback/tsukkomi/revealの参照先。存在検証必須
  featureVector: FeatureVector;
  delivery: Delivery;
}
```

### FeatureVector（コンテンツ特徴。すべて0〜1）

| キー | 意味 | 主に効く先 |
| --- | --- | --- |
| incongruity | 不調和・ズレの大きさ | amusementの主要ドライバ |
| surprise | 展開としての意外性 | expectationとの差分計算の素点 |
| comprehensibility | 前提知識なしでの分かりやすさ | 理解確率 |
| novelty | 目新しさ | noveltySeekingとの適合 |
| relatability | あるある度・共感喚起 | empathy系嗜好との適合 |
| absurdity | 不条理度 | 不条理嗜好との適合、非嗜好層には理解負荷側にも作用 |
| aggression | 攻撃性・毒 | offense計算、攻撃嗜好層には正にも作用 |
| embarrassment | 気まずさ・恥 | offense/緊張。嗜好次第で正負 |
| wordplay | 言葉遊び度 | 言語嗜好との適合、culturalDependencyと相関しがち |
| physicality | 動き・見た目の面白さ | 理解負荷を上げずに効く成分 |
| culturalDependency | 文化文脈依存度 | knowledgeProfileとの照合で理解を減衰 |
| knowledgeDependency | 特定知識依存度 | 同上 |
| tensionBuild | 緊張の積み上げ | 会場/個人tensionを上げ、直接は笑いを生まない |
| reliefPotential | 緊張解放の contribution | 蓄積tension × これ で解放ボーナス |
| callbackStrength | 参照の効き（callback時） | 参照先を記憶している観客にボーナス |
| predictability | 先読みされやすさ | surprise実効値を減衰 |
| cognitiveLoad | 処理負荷 | comprehensionLoad蓄積、理解確率減衰 |

### Delivery（演技特徴。すべて0〜1、tempoのみ0.5が「標準」）

tempo, pauseBefore, pauseAfter, volume, emotionalIntensity, facialExpression, gesture, confidence。
演者フィードバック（simulation_model.md §7）はこのうち tempo / pauseAfter / confidence / emotionalIntensity のみを±0.15の範囲で補正する。<!-- fixed: DV9（pauseBefore は誤記。「笑い待ち」はパンチライン後の間 = pauseAfter） -->

## 2. 観客

```ts
interface AudienceAgent {
  id: string;
  traits: AudienceTraits;         // 不変
  state: AudienceState;           // engineのみが更新
  seat: SeatPosition;
  socialNeighbors: string[];      // 近傍agent id（生成時に座席から導出、固定）
}

interface AudienceTraits {
  // 属性
  ageBand: '10s' | '20s' | '30s' | '40s' | '50s' | '60s+';
  gender: 'female' | 'male' | 'unspecified';   // プリセット記述用。反応式に直接は使わずhumorPreferences等を経由
  comedyExposure: number;         // お笑い視聴経験
  performerFamiliarity: Record<string, number>; // performerId -> 0..1
  // 嗜好
  genrePreferences: Record<ComedyFormat, number>;
  humorPreferences: HumorPreferences;
  knowledgeProfile: { general: number; subculture: number; wordSense: number };
  // 認知・社会特性
  comprehensionSpeed: number;
  noveltySeeking: number;
  empathy: number;
  conformity: number;             // 周囲同調
  expressiveness: number;         // 表出しやすさ
  inhibition: number;             // 表出抑制（expressivenessと独立に持つ）
  offenseSensitivity: number;
  fatigueSensitivity: number;
  attentionStability: number;
}

interface HumorPreferences {     // featureVectorと同キー空間の重み（適合内積用）
  incongruity: number; wordplay: number; relatability: number;
  absurdity: number; aggression: number; embarrassment: number;
  physicality: number; novelty: number;
}

interface SeatPosition { row: number; col: number; }  // row 0 = 最前列
```

```ts
interface AudienceState {
  attention: number;
  fatigue: number;
  mood: number;                   // 0.5中立
  tension: number;
  engagement: number;
  expectation: number;            // 「次に面白いことが起きる」主観確率
  comprehensionLoad: number;      // 処理負荷の蓄積
  laughterReadiness: number;      // 笑い やすさの短期状態（直前に笑ったと上がる）
  performerTrust: Record<string, number>;
  roomInfluence: number;          // 会場から受けている影響の現在値（表示用に保持）
  memory: MemoryTrace[];          // callback判定用
  recentLaughHistory: LaughRecord[]; // 直近Nイベントの表出記録
}

interface MemoryTrace { eventId: string; strength: number; understood: boolean; }
interface LaughRecord { eventId: string; intensity: number; tick: number; }
```

## 3. 会場・演者

```ts
interface VenueTraits {           // プリセット由来・不変
  capacity: number;
  intimacy: number;               // 小箱ほど高い（伝播係数に効く）
  baselineWarmth: number;
  contextLabel: string;           // 'contest' 等、UI表示用
}

interface VenueState {
  roomWarmth: number;
  collectiveAttention: number;
  collectiveTension: number;
  recentLaughterLevel: number;    // 直近数秒の会場笑い量（減衰付き）
  socialPermissionToLaugh: number;
  performerMomentum: number;
  roomFatigue: number;
}

interface PerformerState {
  performerId: string;
  confidence: number;
  timingStability: number;
  tempoAdjustment: number;        // -0.15..+0.15（例外的に符号付き）
  improvisationTendency: number;  // MVPではログ表示のみ、行動に未使用
  stress: number;
  momentum: number;
}
```

## 4. 反応

```ts
type NoLaughReason =
  | 'notAttending'        // 注意が向いていなかった
  | 'notPerceived'        // 聞き取れなかった/見えなかった
  | 'notUnderstood'       // 理解できなかった
  | 'understoodNotAmused' // 理解したが面白くなかった
  | 'offended'            // 不快が上回った
  | 'suppressed'          // 面白いが声には出さなかった
  | 'fatigued';           // 疲労・飽和

interface AudienceReaction {
  agentId: string;
  eventId: string;
  understood: boolean;
  comprehensionConfidence: number;
  appraisal: number;              // 嗜好照合後の評価
  amusement: number;              // 内的おかしみ（社会影響前）
  offense: number;
  surprise: number;
  empathy: number;
  laughProbability: number;
  laughed: boolean;
  laughIntensity: number;         // laughed=falseなら0
  laughDuration: number;          // 秒
  reactionDelay: number;          // 秒
  socialContagionContribution: number; // 表出のうち社会項の寄与割合 0..1
  primaryReason: string;          // 表出/非表出の主因（機械可読キー）
  secondaryReasons: string[];
  noLaughReason?: NoLaughReason;  // laughed=falseのとき必須
}
```

## 5. 実行設定と結果

```ts
interface SimulationConfig {
  schemaVersion: 1;
  seed: number;
  script: Script;
  audienceSpec: { presetId: string; size: number; overrides?: Partial<AudiencePresetParams> };
  venuePresetId: string;
  coefficientsOverride?: Partial<ModelCoefficients>; // 上級者向け。既定は空
  tickSeconds: 0.25;              // MVP固定
}

interface SimulationResult {
  schemaVersion: 1;
  modelVersion: string;           // 例 'cas-model-0.1.0'
  config: SimulationConfigDigest; // seed, presetIds, size, scriptId, hash
  reactions: AudienceReaction[];  // event×agent
  timeline: TimelinePoint[];      // tickごとの会場集計
  eventMetrics: EventMetrics[];   // 局所性能
  scriptMetrics: ScriptMetrics;   // 台本構成
  segmentMetrics: SegmentMetrics[]; // 観客適合
  performerTrace: PerformerState[][]; // tickサンプリング
  warnings: string[];             // 例: '観客0人のため集計は空です'
}
```

EventMetrics / ScriptMetrics / SegmentMetrics のフィールドは要求仕様の三層（attentionRate〜offenseRate、timeToFirstLaugh〜endingLift、セグメント別比較）をそのまま採用する。定義式は simulation_model.md §8。

## 6. プリセット型

```ts
interface AudiencePreset {
  id: string; name: string; description: string;
  paramDistributions: AudiencePresetParams; // 各traitの分布指定（mean/sd/clamp か カテゴリ重み）
}
interface VenuePreset { id: string; name: string; description: string; traits: VenueTraits; initialState: Partial<VenueState>; }
interface ScriptPreset { id: string; name: string; script: Script; } // 完全オリジナルのみ
```

観客生成は `paramDistributions` からseed付きRNGでサンプルする。「全員同一属性」テストはsdをすべて0にして表現できる。

## 7. 整合性ルール（スキーマ検証で強制）

1. `events[].performerId` は performers に存在（silence除く）
2. `targetEventIds` の各IDは存在し、かつ `startTime` が自イベントより前
3. `startTime + duration <= durationSeconds`
4. 0〜1指定の全数値は範囲内（範囲外はエラー、丸めない）
5. `audienceSpec.size` は 0〜300
6. IDは各コレクション内で一意
7. 同時刻イベントは許可するが、同一performerの時間重複は警告（エラーにしない）
8. `events[].performerId` の null は `eventType='silence'` の場合のみ許可（silence 以外では必須）<!-- fixed: DV3 -->
