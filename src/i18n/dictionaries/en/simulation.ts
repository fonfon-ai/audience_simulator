/**
 * English dictionary for the Simulation screen (docs/ui_design.md §2).
 * Typed against the ja counterpart so missing/extra keys are compile errors (docs/i18n.md §6).
 * Marker glyphs (●◐？etc.) stay in display.ts because they are language-independent.
 */
import type { simulation as jaSimulation } from '../ja/simulation'

export const simulation: typeof jaSimulation = {
  /** Shown by VenueView / EventLog when an event has no spoken line */
  silenceFallback: '(silence)',
  screen: {
    heading: 'Simulation',
    configError: 'The configuration has errors, so the simulation cannot run. Fix them on the Setup screen.',
    buildError: (error: string | undefined): string => `Could not build the simulation: ${error ?? ''}`,
    togglesGroupAriaLabel: 'Audience display toggles',
    toggleNotUnderstood: 'Did not understand (？)',
    toggleOffended: 'Offended (▲)',
    toggleNotAttending: 'Not paying attention (×)',
    preparing: 'Preparing the simulation.',
  },
  venueView: {
    beforeStart: '(before the show)',
    emptyAudienceHint: 'The seating view is empty because the audience is 0 (demo / testing).',
    venueAriaLabel: (n: number): string =>
      `Seating view of the venue (${n} people). Circle size and color show the strength of laughter.`,
    laughIntensityStatus: (level: number): string => `laughing, intensity ${level}/8`,
    seatAriaLabel: (row: number, col: number, id: string, status: string): string =>
      `Seat ${row}-${col} (${id}): ${status}. Select`,
    legendPre:
      'Circle size and color = strength of laughter (white to warm). Markers are a redundant, color-independent cue: ？= did not understand / ▲ = offended / × = not attending.',
    legendStepSuffix: ' (Step: full precision)',
    legendPlaySuffix: ' (Playback: 8 levels, sampled once per second)',
  },
  timeline: {
    heading: 'Timeline',
    laughterLabel: 'Laughter in the room (share of the audience laughing)',
    laughterAriaLabel: 'Laughter in the room over time',
    sparklineAriaLabel: (label: string): string => `${label} over time`,
  },
  inspector: {
    heading: 'Audience inspector',
    selectHint: 'Click a seat in the venue view (or press Enter) to select one audience member.',
    idLine: (id: string, row: number, col: number, ageLabel: string, genderLabel: string): string =>
      `${id} (seat ${row}-${col}) / ${ageLabel} / ${genderLabel}`,
    traitsHeading: 'Traits summary',
    stateHeading: 'State values (final)',
    stateHint:
      'State is captured at the end of the show (the engine does not retain per-tick state; DV21).',
    reactionHeading: 'Reaction to the current event',
    noReactionHint: 'No reaction data for this event (e.g. before the show starts).',
    understoodLabel: 'Understood: ',
    understoodYes: 'yes',
    understoodNo: 'no',
    amusementLabel: 'Amusement: ',
    expressedLabel: 'Expressed: ',
    laughedTemplate: (intensity: string): string => `laughed (intensity ${intensity})`,
    notLaughed: 'did not laugh',
    socialContagionLabel: (percent: number): string => `of which the social term contributed: ${percent}%`,
    ageLabels: {
      '10s': 'Teens',
      '20s': '20s',
      '30s': '30s',
      '40s': '40s',
      '50s': '50s',
      '60s+': '60s and over',
    },
    genderLabels: {
      female: 'Female',
      male: 'Male',
      unspecified: 'Unspecified',
    },
    traitLabels: {
      comedyExposure: 'Comedy exposure',
      noveltySeeking: 'Novelty seeking',
      empathy: 'Empathy',
      conformity: 'Conformity',
      expressiveness: 'Expressiveness',
      inhibition: 'Inhibition',
      offenseSensitivity: 'Offense sensitivity',
      fatigueSensitivity: 'Fatigue sensitivity',
      attentionStability: 'Attention stability',
    },
    stateLabels: {
      attention: 'Attention',
      fatigue: 'Fatigue',
      mood: 'Mood',
      tension: 'Tension',
      engagement: 'Engagement',
      expectation: 'Expectation',
      comprehensionLoad: 'Processing load',
      laughterReadiness: 'Laughter readiness',
    },
  },
  eventLog: {
    heading: 'Event log',
    filterGroupAriaLabel: 'Log filter',
    emptyHint: 'No events match this filter.',
    logMetricsLine: (expressedPct: string, comprehensionPct: string): string =>
      `expressed ${expressedPct} / understood ${comprehensionPct}`,
    offenseSuffix: (pct: string): string => ` / offended ${pct}`,
    performerChangeSuffix: ' / performer state changed',
    filterLabels: {
      all: 'All',
      laughed: 'Laughter',
      lowComprehension: 'Low comprehension',
      offended: 'Offense',
      performerChange: 'Performer change',
    },
  },
  controlBar: {
    speedGroupAriaLabel: 'Playback speed',
    timeAriaLabel: 'Playback time',
  },
  reactionClassLabel: {
    spontaneousLaugh: 'Laughed (spontaneous)',
    contagionLaugh: 'Laughed along',
    notUnderstood: 'Did not understand',
    understoodNotAmused: 'Understood but not amused',
    suppressed: 'Amused but stayed quiet',
    notAttending: 'Was not paying attention',
    notPerceived: 'Could not hear it',
    offended: 'Offense outweighed amusement',
    fatigued: 'Fatigued / saturated',
    none: '—',
  },
  whyNotLaugh: {
    notUnderstood: 'They could not follow the material, so it never turned into a laugh.',
    understoodNotAmused: 'They understood it but did not find it funny.',
    suppressed: 'They found it funny but did not let it out (suppression).',
    notAttending: 'At that moment their attention was not on the stage.',
    notPerceived: 'They could not hear or see the delivery.',
    offended: 'Offense outweighed amusement.',
    fatigued: 'Fatigue and saturation dulled the reaction.',
  },
}
