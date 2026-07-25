import type { ReactElement } from 'react'
import { MODEL_VERSION } from '../../simulation/models/coefficients'
import { useT } from '../../i18n/locale'

/**
 * About 画面 フル版（docs/ui_design.md §5、product_spec §7・§8、simulation_model.md §10）。
 * 目的・モデルの限界（§10 全項目）・セキュリティ/法務/倫理（§7 全項目）・プライバシー・
 * 著作権・ライセンス・モデルバージョン履歴・免責を掲載する。
 * 文言本体は src/i18n/dictionaries/ja/about.ts に集約する（P2-2）。
 */
export function AboutScreen(): ReactElement {
  const t = useT()
  const a = t.about
  return (
    <section className="screen about-screen" aria-labelledby="about-heading">
      <h2 id="about-heading">{a.heading}</h2>

      <h3>{a.purposeHeading}</h3>
      <p>
        {a.purposePre}
        <strong>{a.purposeStrong}</strong>
        {a.purposePost}
      </p>

      <h3>{a.limitsHeading}</h3>
      <p className="field-hint">{a.limitsSource}</p>
      <ul>
        {a.modelLimits.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>

      <h3>{a.securityHeading}</h3>
      <ul>
        {a.securityNotes.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>

      <h3>{a.privacyHeading}</h3>
      <ul>
        <li>{a.privacyItems.noSend}</li>
        <li>
          {a.privacyItems.storagePre} <code>cas:slot:</code>
          {a.privacyItems.storagePost}
        </li>
        <li>{a.privacyItems.delete}</li>
      </ul>

      <h3>{a.copyrightHeading}</h3>
      <ul>
        <li>{a.copyrightItems.original}</li>
        <li>{a.copyrightItems.notice}</li>
      </ul>

      <h3>{a.ethicsHeading}</h3>
      <p>{a.ethicsBody}</p>

      <h3>{a.licenseHeading}</h3>
      <p>
        {a.licensePre} <code>LICENSE</code> {a.licensePost}
      </p>

      <h3>{a.versionHistoryHeading}</h3>
      <p className="field-hint">{a.versionHistoryNote}</p>
      <ul>
        <li>
          <code>{MODEL_VERSION}</code>
          {a.versionHistory.current.suffix}
        </li>
        <li>
          <code>{a.versionHistory.v032.code}</code>
          {a.versionHistory.v032.suffix}
        </li>
        <li>
          <code>{a.versionHistory.v031.code}</code>
          {a.versionHistory.v031.suffix}
        </li>
        <li>
          <code>{a.versionHistory.v030.code}</code>
          {a.versionHistory.v030.suffix}
        </li>
        <li>
          <code>{a.versionHistory.v020.code}</code>
          {a.versionHistory.v020.suffix}
        </li>
        <li>
          <code>{a.versionHistory.v010.code}</code>
          {a.versionHistory.v010.suffix}
        </li>
      </ul>

      <h3>{a.disclaimerHeading}</h3>
      <p>{a.disclaimerBody}</p>
    </section>
  )
}
