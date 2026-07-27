/**
 * English dictionary for the About screen (docs/ui_design.md §5, product_spec §7/§8,
 * simulation_model.md §10). Typed against the ja counterpart so missing/extra keys are
 * compile errors (docs/i18n.md §6).
 *
 * The *Pre / *Post pairs mirror the ja structure, where the JSX splits a sentence around an
 * inline element. The ja values carry a leading space at the join point (JSX collapses a
 * source line break into one space); the English values do the same so the rendered sentence
 * reads correctly.
 */
import type { about as jaAbout } from '../ja/about'

export const about: typeof jaAbout = {
  heading: 'About',
  purposeHeading: 'Purpose',
  purposeStrong:
    // 先頭の空白は JSX の改行結合ぶん（ja は句点区切りのため不要）
    ' It is not a scoring machine that decides whether material is funny, nor an audience predictor validated against measured data.',
  purposePre:
    'This app is a reaction simulator built on explicitly stated features, audience parameters, state transitions and probabilistic models.',
  purposePost:
    ' It is a tool for observing what a hypothesis about a script or a performance choice would do *under this model*.' +
    ' The numbers it produces describe the behaviour of the model itself; there is no guarantee the same thing happens in a real room.',
  limitsHeading: 'Known limitations of the model',
  limitsSource: '(all items from docs/simulation_model.md §10)',
  /** All five items from simulation_model.md §10 “Known limitations of the model” */
  modelLimits: [
    'The coefficients are not calibrated against measured data. The output is the behaviour of a hypothetical model, not a prediction of real audience reactions.',
    'featureVector values are entered subjectively by the user and are never derived automatically from the text (the Phase 2 drafting aid will only offer rule-based templates). The same script yields different results depending on how the person entering it reads the material.',
    'Differences by attribute (age band, gender, country/region) arise from assumptions baked into the presets; they are not descriptions of any real population.',
    'Reactions other than laughter (applause, murmuring, sighs) are not modelled.',
    'Performer feedback is a limited approximation and does not represent a real comedian’s ability to adjust.',
  ],
  securityHeading: 'Security and technical handling',
  /** product_spec §7 Security and technical handling */
  securityNotes: [
    'The app performs no network communication at all, so scripts, configurations and anything else you enter are never sent anywhere. No API keys or secrets are bundled with it.',
    'Input text such as scripts is always rendered as text and never interpreted as HTML (dangerouslySetInnerHTML is not used). Loading a script containing malicious code will not cause it to execute as script.',
    'Importing JSON always goes through schema validation (types, numeric ranges, referential integrity). If validation fails, the import is rejected and every problem is listed with the path to the offending field.',
    'CSP (Content-Security-Policy): GitHub Pages does not allow setting CSP via HTTP headers, so a meta-based approximation remains under consideration. Even today no external resources are loaded and every asset is same-origin, which keeps the injection surface limited (the constraints and their limits are documented in docs/product_spec.md §7).',
  ],
  privacyHeading: 'Privacy',
  privacyItems: {
    noSend: 'Nothing you enter (scripts, configurations) is sent externally. The app performs no network communication.',
    storagePre: 'Data is stored only in this browser’s localStorage (script and configuration slots use the key prefix',
    storagePost: ', and the language choice is stored under cas:locale). Nothing is stored on any server or account.',
    delete:
      'To delete it: use “Delete” on each slot under “localStorage slots” on the Setup screen, or clear this site’s data in your browser to remove everything.',
  },
  copyrightHeading: 'Copyright',
  copyrightItems: {
    original:
      'The bundled sample scripts (“留守番のプロ”, “猫舌”, “新人ウェイター”) are entirely original. They contain no routines by real comedians and no dialogue from TV shows.',
    notice:
      'A note to users: please do not load copyrighted material (routines by real comedians, dialogue from TV shows and the like) and publish or' +
      ' share it without permission. The same notice is shown permanently next to the import controls on the Setup screen.',
  },
  ethicsHeading: 'A note on ethics',
  ethicsBody:
    'Differences in reaction by attribute such as age band, gender or country/region are values set as assumptions within the presets;' +
    ' they make no claim about any real population. They cannot be used to generalise that some attribute “laughs more” or “laughs less”.' +
    ' The same applies to presets named after a country: they do not represent that country’s audiences.',
  licenseHeading: 'License',
  licensePre: 'The source code of this app is published under the MIT license (see',
  licensePost: 'in the repository).',
  versionHistoryHeading: 'Model version history',
  versionHistoryNote:
    'Every coefficient is an arbitrary initial value (uncalibrated). modelVersion is updated whenever a formula or coefficient changes.',
  versionHistory: {
    current: {
      suffix:
        ' (current, S11) — changed the ScriptMetrics criterion from “mean expressed intensity” to' +
        ' “share of laughers (the proportion of the audience laughing)” and calibrated laughThresholdFraction to 0.10 (DV17).',
    },
    v032: {
      code: 'cas-model-0.3.2',
      suffix:
        ' (S7) — calibrated roomLaughThreshold, the room-laughter threshold used only by ScriptMetrics, from' +
        ' 0.15 to 0.02 (metrics only; the simulation dynamics are unchanged. DV17).',
    },
    v031: {
      code: 'cas-model-0.3.1',
      suffix: ' (S6 review) — fixed a coefficient bug in comprehensionLoad accumulation (removed a ×0.5, patch. DV16).',
    },
    v030: {
      code: 'cas-model-0.3.0',
      suffix:
        ' (S6) — added coefficients for the stage 7–10, engine and performer-feedback implementation' +
        ' (soc / venue / state / performer. DV15).',
    },
    v020: {
      code: 'cas-model-0.2.0',
      suffix: ' (S5) — added coefficients for the reaction pipeline implementation (parts of perc / amu / expr. DV13).',
    },
    v010: {
      code: 'cas-model-0.1.0',
      suffix: ' (S2) — initial values (as given in simulation_model.md §9).',
    },
  },
  disclaimerHeading: 'Disclaimer',
  disclaimerBody:
    'This app is a simulator built on a hypothetical model; it does not judge whether material is funny. Its output is' +
    ' for reference only and no outcome of any kind is guaranteed.',
}
