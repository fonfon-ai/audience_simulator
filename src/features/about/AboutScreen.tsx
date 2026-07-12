import type { ReactElement } from 'react'
import { MODEL_VERSION } from '../../simulation/models/coefficients'

/**
 * About 画面 最小版（docs/ui_design.md §5、product_spec §7）。
 * 目的・モデルの限界（simulation_model.md §10 の要約）・プライバシー・ライセンス・
 * 倫理注意・免責を掲載する。full 版（バージョン履歴の詳細等）は S13 で拡充。
 */

/** simulation_model.md §10「モデルの既知の限界」の転記 */
const MODEL_LIMITS: string[] = [
  '係数は実測データで校正されていない。出力は仮説モデルの挙動であり、実際の観客反応の予測値ではない。',
  'featureVector は利用者の主観入力であり、テキストから自動算出しない。同じ台本でも入力者の解釈で結果が変わる。',
  '属性（年齢帯・性別）ごとの差はプリセットの仮定から生じるものであり、実在集団の性質の記述ではない。',
  '笑い以外の反応（拍手、ざわめき、ため息）はモデル化していない。',
  '演者フィードバックは限定的な近似で、実際の芸人の調整能力を表さない。',
]

export function AboutScreen(): ReactElement {
  return (
    <section className="screen about-screen" aria-labelledby="about-heading">
      <h2 id="about-heading">About</h2>

      <h3>目的</h3>
      <p>
        本アプリは、明示された特徴量・観客パラメータ・状態遷移・確率モデルに基づく反応シミュレーターです。
        ネタの面白さを断定する採点機ではなく、実測データで検証済みの観客予測器でもありません。台本や演出の
        仮説を「このモデルならどう転がるか」という観点で観察するための道具です。
      </p>

      <h3>モデルの既知の限界</h3>
      <ul>
        {MODEL_LIMITS.map((text) => (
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

      <h3>倫理上の注意</h3>
      <p>
        年齢帯・性別などの属性ごとの反応差は、プリセット上の仮定として設定した値であり、実在する集団の
        性質を主張するものではありません。
      </p>

      <h3>ライセンス</h3>
      <p>
        本アプリのソースコードは MIT ライセンスで公開されています（リポジトリの <code>LICENSE</code> 参照）。
        同梱のサンプル台本はすべて完全オリジナルです。
      </p>

      <h3>モデルバージョン履歴</h3>
      <ul>
        <li>
          <code>{MODEL_VERSION}</code>（現行）— 反応パイプライン・三層指標・Monte Carlo を含む
          MVP モデル。係数変更のたびに modelVersion を更新します。
        </li>
      </ul>
      <p className="field-hint">過去版ごとの詳細な変更履歴は今後（S13）拡充します。</p>

      <h3>免責</h3>
      <p>
        本アプリは仮説モデルによるシミュレーターであり、ネタの面白さを判定するものではありません。出力は
        参考情報であり、いかなる結果も保証しません。
      </p>
    </section>
  )
}
