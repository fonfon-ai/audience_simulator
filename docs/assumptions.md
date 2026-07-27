# CAS 仮定一覧（Assumption Log）

要求仕様で未指定だった点に置いた仮定。番号は他文書から参照される。変更時はこのログを更新する。

| ID | 仮定 | 根拠/影響 | 変更容易性 |
| --- | --- | --- | --- |
| A1 | tickSeconds = 0.25秒固定（MVP） | 笑いの立ち上がり（0.2〜1秒台）を表現でき、15分台本で3600tickと計算量も許容 | 高（coefficients内定数） |
| A2 | 反応パイプラインはイベント**開始tick**に1回評価し、持続は減衰式で表現 | duration中を毎tick評価すると計算量と設計が複雑化。長尺actOutの途中反応は表現できない（限界としてⓘ記載） | 中 |
| A3 | 社会項は前tickの表出のみ参照（同tick相互参照なし） | 決定性と反実仮想計算の単純化、カスケード抑制。伝播が最速でも1tick(0.25s)遅れる | 低（モデルの根幹） |
| A4 | 観客上限300人、イベント上限200、台本上限15分、MC上限200run | 主スレッド1秒/runの性能予算から逆算 | 高 |
| A5 | genderは反応式に直接使わず、プリセットの嗜好分布記述にのみ使用 | 倫理リスク低減（属性→反応の直結を避ける）。要求の「セグメント別比較」は集計軸としては提供 | 中 |
| A6 | featureVectorは利用者の手動入力（テキストからの自動推定はしない） | 「AI評価と混同しない」原則の帰結。入力負荷はeventType別デフォルト値で緩和 | 低（原則） |
| A7 | 演者は最大4人、performerFamiliarityは演者ごとスカラー | 漫才/コント/ピン/落語のMVP範囲では十分 | 高 |
| A8 | 演者フィードバックはtempo/pauseAfter/confidence/emotionalIntensityのみ±0.15補正（fixed: DV9） | 「限定的な補正」の具体化。台本自体は不変 | 高 |
| A9 | Monte Carloのrun seedは hash(baseSeed, i)（UGSのbaseSeed+iから変更） | 隣接seed間の相関回避 | 高 |
| A10 | 観客0人を許可（警告付き）。指標はnull | テスト要求「0人」を実行時例外ではなく正常系として扱う | 高 |
| A11 | 「離脱」は退場ではなくattention/engagementの低下（disengagement）として表現 | 着席観客は物理退場が稀。UGSの空間的離脱は持ち込まない | 中 |
| A12 | 笑い以外の表出（拍手・ざわめき）はモデル外 | スコープ制御。ⓘと限界に明記 | 中 |
| A13 | callbackLiftは同一乱数ストリームでの決定的反実仮想再計算 | 追加runなしで「callbackが無かったら」を推定。近似であることをⓘ表示 | 中 |
| A14 | 保存はlocalStorageのみ（IndexedDB不使用） | MVPのデータ量（台本+設定）なら十分。超過時はexport誘導 | 高 |
| A15 | UI言語は日本語のみ（MVP）。文言は辞書分離 | 対象ドメイン（日本のお笑い）とUGS踏襲。Phase 3で英語 | 高 |
| A16 | ライセンスはMIT | 要求「ライセンス明示」の具体化。作者の意向で変更可 | 高 |
| A17 | coefficientsOverrideはUI非公開のconfigフィールド（MVPでは上級者がJSON直編集でのみ使用） | 係数UIを作ると採点機的な使われ方を誘発しかねないため慎重に | 高 |
| A18 | 座席近傍は同row±1・col±1の最大8席で固定 | 局所伝播の最小構成。会場形状差はintimacy係数で近似 | 中 |
| A19 | performerFamiliarityはプリセットに分布(mean, sd)のみを持たせ、生成時に台本のperformers各IDに対して個別にサンプルしRecord<performerId, number>を作る。「演者ファン中心」はmean高、「初見客が多い」はmean低で表現する | プリセットを台本非依存に保つ（S4裁定 2026-07-11） | 中 |
| A20 | 座席はrow-major（前列から順）で決定的に充填する。size < capacityの空席はsocialNeighborsから除外する。属性分布と座席位置は独立（「前方ほど熱心」等の相関はモデル化しない）。ランダム着席はPhase 2送り。実装note: 列数は ceil(sqrt(capacity)) で導出し、size > capacity は生成エラーとする | 決定性と実装の単純化（S4裁定 2026-07-11） | 中 |
| A21 | 正規分布サンプルは clamp(0,1)（またはNumericDistributionのmin/max）で近似する。端寄り分布（例 mean=0.9, sd=0.3）ではclamp起因の分布歪み（境界への確率質量の集中）が生じることを許容する。切断正規分布は実装しない | 実装の単純化。歪みはプリセット設計側でsdを小さめに取ることで緩和 | 高 |
| A22 | 「バイト同一のresult JSON」（product_spec §6）は**同一JSエンジン・同一バージョン内**に限る。Box-Muller（S4）が使うMath.log / Math.cosはECMAScript仕様上implementation-approximatedであり、エンジン間・バージョン間のビット同一は保証されない（S5以降のsigmoid等も同様）。コアRNG（整数演算のみ）はエンジン非依存 | 有理近似ベースの正規分布への置換はMVPでは過剰と判断。制限をここに明記して受容（S4レビュー指摘） | 中 |
| A23 | i18n辞書（P2-2、src/i18n/dictionaries/）の対象は**UI文言**（ラベル・メッセージ・ⓘ説明・About本文等）に限り、**src/simulation/presets/scriptPresets.ts（台本の台詞）は対象外**とする。台本は「言語ごとに別コンテンツ」であり翻訳対象ではない（英語版には別途オリジナル英語台本を用意する前提）。**P2-4 で英語オリジナル台本 2 本を追加し ja 4 本 / en 2 本。入稿台本は JSON をそのまま取り込む（src/simulation/presets/scripts/*.json、転記による改変を防ぐ）**。<br>**P2-5 で適用範囲を訂正**: 観客プリセット（audiencePresets.ts、13件）・会場プリセット（venuePresets.ts、6件）の name/description は、台本の台詞とは異なり「同じ設定の翻訳」であって別言語コンテンツではないため、**当初これらも台本と同じ非対象データ層として扱ったのは適用範囲を広げすぎた誤りだった**。通常のUI文言と同じ辞書方式で翻訳対象に含める（src/i18n/dictionaries/{ja,en}/presets.ts、src/features/setup/presetDisplay.ts経由）。モデル側の name/description フィールドは互換性のため残すが表示には使わない | A15の「Phase 3で英語」を具体化。台本を機械的に翻訳すると著作権表示・オリジナリティの前提（DV20）と整合しなくなる。一方、観客・会場プリセットの説明文は設定の言い換えであり翻訳して意味が変わらないため、A23を理由に翻訳対象外とし続けるのは誤用だった（オーナー指摘、EN画面でaud_general_theater/ven_large_hallが日本語のまま表示されているのを発見） | 高 |
