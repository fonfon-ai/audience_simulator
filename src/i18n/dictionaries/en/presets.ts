/**
 * English dictionary for audience/venue preset display names and descriptions
 * (P2-5). Typed against the ja counterpart so missing/extra keys are compile
 * errors (docs/i18n.md §6). Translations are natural English, not literal;
 * internal parameter names (intimacy, wordplay, wordSense, empathy, absurdity,
 * familiarity, A19) are kept as in the ja source since they name concrete
 * model fields / assumption codes, matching the convention used in
 * en/results.ts.
 */
import type { presets as jaPresets } from '../ja/presets'

export const presets: typeof jaPresets = {
  audience: {
    aud_young_heavy: {
      name: 'Young heavy viewers',
      description:
        'Mostly teens and twenty-somethings with a lot of comedy-watching experience. Quick to follow the material and drawn to novelty, but harder to surprise since they tend to see the twist coming.',
    },
    aud_general_theater: {
      name: 'General theatergoers',
      description:
        'A broad mix of ages and tastes — the standard theater crowd. Used as the baseline the other presets are compared against.',
    },
    aud_performer_fans: {
      name: 'Performer’s fans',
      description:
        'Mostly fans who already know the performers well. High expectations going in, plus more conformity and more willingness to show it, so the room tends to laugh more easily (A19: expressed as a high mean for familiarity).',
    },
    aud_light: {
      name: 'Casual viewers',
      description:
        'Light comedy-watching experience. Responds well to clear, visual humor, but material that leans on shared context lands less easily.',
    },
    aud_wordplay_lovers: {
      name: 'Wordplay fans',
      description:
        'A strong taste for language-based humor (wordplay) paired with a sharp ear for language (wordSense).',
    },
    aud_relatability_lovers: {
      name: 'Relatable-humor fans',
      description: 'High relatability and empathy, with little appetite for aggressive humor.',
    },
    aud_absurdity_lovers: {
      name: 'Absurdist-humor fans',
      description:
        'A strong taste for absurdity and novelty, with comparatively deep contextual knowledge as well.',
    },
    aud_tired_weeknight: {
      name: 'Tired weeknight crowd',
      description:
        'Mostly people straight from work — more sensitive to fatigue and prone to losing attention. Expression runs a bit more subdued too.',
    },
  },
  region: {
    rgn_jp: {
      name: 'Japan (native speakers)',
      description:
        'Assumes an audience that shares Japanese wordplay and cultural context. The baseline for the region presets. Arbitrary initial values.',
    },
    rgn_us: {
      name: 'United States',
      description:
        'Assumes a preference for observational, ironic and self-deprecating humour, and a readiness to laugh out loud. Thin knowledge of Japan-local context. Arbitrary initial values.',
    },
    rgn_gb: {
      name: 'United Kingdom',
      description:
        'Assumes a preference for irony, absurdity and self-deprecation, expressed as a stifled laugh rather than a loud one. Thin knowledge of Japan-local context. Arbitrary initial values.',
    },
    rgn_cn: {
      name: 'China',
      description:
        'Assumes familiarity with xiangsheng (a paired form close to manzai) and a taste for wordplay, but little appetite for aggressive or cringe humour. Thin knowledge of Japan-local context. Arbitrary initial values.',
    },
    rgn_in: {
      name: 'India',
      description:
        'Assumes a strong response to physical and broad performance, and large outward expression. Family-oriented norms make crude or cringe humour less welcome. Thin knowledge of Japan-local context. Arbitrary initial values.',
    },
  },
  venue: {
    ven_small_warm: {
      name: 'Small, warm regulars’ room',
      description:
        'A small 40-seat room. Close quarters (high intimacy), the room starts already warmed up, and permission to laugh is there from the start.',
    },
    ven_large_hall: {
      name: 'Large hall',
      description:
        'A big 300-seat hall. Distant (low intimacy), so a laugh in one corner doesn’t easily reach the whole room. The room’s mood starts neutral.',
    },
    ven_contest_prelim: {
      name: 'Competition preliminary',
      description:
        'A 180-seat room. The judging atmosphere makes the room stiff, so permission to laugh starts weak and tension starts a bit high.',
    },
    ven_midnight_live: {
      name: 'Late-night show',
      description:
        'A 60-seat late-night show. The crowd is warm and close, but there’s already a little fatigue from the hour.',
    },
    ven_fan_event: {
      name: 'Fan event',
      description:
        'A 120-seat room that’s already warmed up, with strong permission to laugh — a friendly environment from the start.',
    },
    ven_first_timers: {
      name: 'First-timers-heavy show',
      description:
        'A 100-seat room where most of the crowd doesn’t know the performers or the venue well, so the room starts cold (the audience’s own unfamiliarity is expressed via the audience preset. A19).',
    },
  },
}
