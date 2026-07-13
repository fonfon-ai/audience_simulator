import type { ReactElement } from 'react'
import { MODEL_VERSION } from '../../simulation/models/coefficients'

/**
 * About 画面 フル版（docs/ui_design.md §5、product_spec §7・§8、simulation_model.md §10）。
 * 目的・モデルの限界（§10 全項目）・セキュリティ/法務/倫理（§7 全項目）・プライバシー・
 * 著作権・ライセンス・モデルバージョン履歴・免責を掲載する。
 */

/** simulation_model.md §10「モデルの既知の限界」の全 5 項目（原文どおり） */
const MODEL_LIMITS: readonly string[] = [
  '係数は実測データで校正されていない。出力は仮説モデルの挙動であり、実際の観客反応の予測値ではない。',
  'featureVector は利用者の主観入力であり、テキストから自動算出しない（Phase 2 の下書き支援もルールベースの雛形に留まる）。同じ台本でも入力者の解釈で結果が変わる。',
  '属性（年齢帯・性別）ごとの差はプリセットの仮定から生じるものであり、実在集団の性質の記述ではない。',
  '笑い以外の反応（拍手、ざわめき、ため息）はモデル化していない。',
  '演者フィードバックは限定的な近似で、実際の芸人の調整能力を表さない。',
]

/** product_spec §7 セキュリティ・技術的な取り扱い */
const SECURITY_NOTES: readonly string[] = [
  'アプリはネットワーク通信を一切行わないため、台本・設定などの入力が外部へ送られることはありません。API キーや秘密情報も同梱していません。',
  '台本などの入力テキストは常にテキストとして描画し、HTML として解釈しません（dangerouslySetInnerHTML 不使用）。悪意あるコードを含む台本を読み込んでも、それがスクリプトとして実行されることはありません。',
  'JSON の読み込み（import）は必ずスキーマ検証（型・数値範囲・参照整合性）を通し、検証に失敗した場合はどの項目が問題かをパス付きで示して読み込みを拒否します。',
  'CSP（Content-Security-Policy）: GitHub Pages では HTTP ヘッダでの CSP 設定ができないため、meta による準 CSP の導入は今後の検討事項です。現状も外部リソースを読み込まず全アセットが同一オリジンのため、外部からの注入面は限定的です（制約と限界は docs/product_spec.md §7 に記載）。',
]

export function AboutScreen(): ReactElement {
  return (
    <section className="screen about-screen" aria-labelledby="about-heading">
      <h2 id="about-heading">About</h2>

      <h3>目的</h3>
      <p>
        本アプリは、明示された特徴量・観客パラメータ・状態遷移・確率モデルに基づく反応シミュレーターです。
        <strong>ネタの面白さを断定する採点機ではなく、実測データで検証済みの観客予測器でもありません。</strong>
        台本や演出の仮説を「このモデルならどう転がるか」という観点で観察するための道具です。出力される数値は
        モデル内部の挙動であって、実際の客席で同じことが起きる保証はありません。
      </p>

      <h3>モデルの既知の限界</h3>
      <p className="field-hint">（docs/simulation_model.md §10 の全項目）</p>
      <ul>
        {MODEL_LIMITS.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>

      <h3>セキュリティ・技術的な取り扱い</h3>
      <ul>
        {SECURITY_NOTES.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>

      <h3>プライバシー</h3>
      <ul>
        <li>入力内容（台本・設定）は外部に送信されません。ネットワーク通信を行いません。</li>
        <li>
          保存はこのブラウザの localStorage のみに行われます（キー接頭辞 <code>cas:slot:</code>）。
          サーバーやアカウントには一切保存されません。
        </li>
        <li>
          削除方法: Setup 画面の「localStorage スロット」で各スロットの「削除」を押すか、ブラウザの
          サイトデータ消去で全削除できます。
        </li>
      </ul>

      <h3>著作権</h3>
      <ul>
        <li>同梱のサンプル台本（「留守番のプロ」「猫舌」「新人ウェイター」）はすべて完全オリジナルです。実在の芸人のネタや TV 番組の台詞は含みません。</li>
        <li>
          利用者の皆さまへ: 著作権のある台本（実在の芸人のネタ、TV 番組の台詞等）を、無断で読み込ませて公開・
          共有しないでください（Setup 画面の読み込み付近にも同じ注意を常設しています）。
        </li>
      </ul>

      <h3>倫理上の注意</h3>
      <p>
        年齢帯・性別などの属性ごとの反応差は、プリセット上の仮定として設定した値であり、実在する集団の
        性質を主張するものではありません。特定の属性が「笑いにくい／笑いやすい」といった一般化には使えません。
      </p>

      <h3>ライセンス</h3>
      <p>
        本アプリのソースコードは MIT ライセンスで公開されています（リポジトリの <code>LICENSE</code> 参照）。
      </p>

      <h3>モデルバージョン履歴</h3>
      <p className="field-hint">
        係数はすべて恣意的な初期値（未校正）です。式・係数を変更するたびに modelVersion を更新します。
      </p>
      <ul>
        <li>
          <code>{MODEL_VERSION}</code>（現行, S11）— ScriptMetrics の判定軸を「平均表出強度」から
          「表出者比率（笑っている観客の割合）」へ変更し laughThresholdFraction を 0.10 に較正（DV17）。
        </li>
        <li>
          <code>cas-model-0.3.2</code>（S7）— ScriptMetrics 専用の会場笑い量しきい値 roomLaughThreshold を
          0.15 → 0.02 に較正（メトリクス専用でシミュレーション動特性は不変。DV17）。
        </li>
        <li>
          <code>cas-model-0.3.1</code>（S6 レビュー）— comprehensionLoad 蓄積の係数バグを是正
          （×0.5 を除去、patch。DV16）。
        </li>
        <li>
          <code>cas-model-0.3.0</code>（S6）— Stage 7〜10・engine・演者フィードバック実装に伴う係数追加
          （soc / venue / state / performer。DV15）。
        </li>
        <li>
          <code>cas-model-0.2.0</code>（S5）— 反応パイプライン実装に伴う係数追加（perc / amu / expr の一部。DV13）。
        </li>
        <li>
          <code>cas-model-0.1.0</code>（S2）— 初期値（simulation_model.md §9 のまま）。
        </li>
      </ul>

      <h3>免責</h3>
      <p>
        本アプリは仮説モデルによるシミュレーターであり、ネタの面白さを判定するものではありません。出力は
        参考情報であり、いかなる結果も保証しません。
      </p>
    </section>
  )
}
