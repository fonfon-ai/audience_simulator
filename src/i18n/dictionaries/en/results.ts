/**
 * English dictionary for the Results screen (docs/ui_design.md §3).
 * Typed against the ja counterpart so missing/extra keys are compile errors (docs/i18n.md §6).
 * The four ⓘ fields (meaning / method / assumption / caution) are kept technically precise:
 * formulas, denominators and thresholds must match the ja text exactly.
 */
import type { results as jaResults } from '../ja/results'

const RATE_ASSUMPTION =
  'The denominator is the total audience. A denominator of 0 (e.g. an audience of 0) yields null (—) rather than 0.'
const FRACTION_NOTE =
  '“The room is laughing” means roughly 10% or more of the audience are laughing at the same time (based on the share of laughers; DV17).'

export const results: typeof jaResults = {
  metricInfoLabels: {
    meaning: 'Meaning',
    method: 'How it is computed',
    assumption: 'Assumption',
    caution: 'Caveat',
  },
  screen: {
    heading: 'Results',
    configError: 'The configuration has errors, so results cannot be computed. Fix them on the Setup screen.',
    buildError: (error: string | undefined): string => `Could not compute results: ${error ?? ''}`,
    computing: 'Computing results.',
    exportHeading: 'Export',
    laughterHeading: 'Laughter over time (dry spell shaded)',
    scriptMetricsHeading: 'Script structure metrics',
    eventMetricsHeading: 'Reactions by event (click a row to filter the reason breakdown)',
    comprehensionExpressionHeading: 'The gap between comprehension and expressed laughter',
    segmentHeading: 'Comparison by audience segment',
    reasonHeading: 'Why people did not laugh',
    /** Event label in the form eventType “text” (the caller passes an already-sliced text) */
    eventLabel: (eventType: string, text: string): string => `${eventType} “${text || 'silence'}”`,
  },
  runHeader: {
    scriptLabel: 'Script',
    audienceLabel: 'Audience',
    audienceValue: (name: string, region: string, size: number): string =>
      `${name} × ${region} / ${size} ${size === 1 ? 'person' : 'people'}`,
    venueLabel: 'Venue',
    coeffHashLabel: 'Coefficient hash',
    consistencyNote: 'These results were computed from the current configuration (reproducible with the same seed).',
  },
  runWarnings: {
    emptyAudience: 'The audience is empty (0 people), so there is nothing to aggregate.',
  },
  eventMetricsTable: {
    expectedColumnHeader: 'Laugh chance',
    expectedColumnInfo:
      'Crowd model: the chance that this line gets a room laugh (the average over many runs). It is not the laugh share of this single run.',
    eventColumnHeader: 'Event',
    crowdNotMeaningfulNote:
      'In the crowd model the crowd decision sets who laughs, so attention, contagion, confusion and offense carry no meaning here (shown as —). In the no-laugh reason breakdown below, everyone who did not laugh is counted as "understood but not amused".',
    flagTitle: 'High confusion or offense',
    flagAriaLabel: 'Needs attention',
  },
  m1Ensemble: {
    heading: 'M-1 ensemble (ranking lines by laugh chance)',
    intro:
      'Averages, as within-script ranks, the per-line predictions of the legacy engine (M-1 length-fitted coefficients, mean of 5 runs) and the crowd engine (mode shown below).',
    caution:
      'Because it is a ranking, it does not say how many lines get a laugh. The audience and venue are fixed to the M-1 validation setting (general theatre crowd × Japan, 180 people, contest preliminary venue); the settings on this screen are not used.',
    coverage: (scored: number, lines: number): string => `Lines with a Claude score: ${scored} / ${lines}`,
    noClaude: 'No Claude scores, so the crowd-engine half ranks lines only by length and time.',
    sourceLgbm:
      'Crowd-engine half: computed from the script-check LightGBM probabilities. On 77 M-1-related acts the within-act AUC was 0.753, above the Claude-score ensemble (0.745). The gain over the LightGBM mode alone (0.749) is not established (second use of those acts).',
    sourceLight:
      'Crowd-engine half: computed by a light LightGBM that runs inside this page (trained on 404 M-1 2026 acts, Japanese scripts only). In cross-validation on those acts the within-act AUC was 0.725, above line length alone (0.657) and below the script-check LightGBM (0.750). It has not been checked on new acts. It learned from transcripts, so it may do worse or better on written scripts.',
    sourceClaude:
      'Crowd-engine half: computed from the Claude scores (on 77 M-1-related acts: 0.745, no better than the crowd engine alone at 0.746). If at least 80% of lines carry a script-check LightGBM probability, that is used instead.',
    lgbmCoverage: (scored: number, lines: number): string => `Lines with a LightGBM probability: ${scored} / ${lines}`,
    run: 'Compute',
    running: 'Computing…',
    stale: 'The script has changed. Compute again.',
    showAll: (n: number): string => `Show all lines (${n})`,
    showTop: (n: number): string => `Show only the top ${n}`,
    colRank: 'Rank',
    colTime: 'Time',
    colLine: 'Line',
    colEnsemble: 'Ensemble',
    colLegacy: 'Legacy engine',
    colCrowd: 'Crowd engine',
    colLgbm: 'LightGBM',
    ensembleInfo: 'Mean of the two within-script percentiles (0–100). Higher = more likely to get a laugh.',
    legacyInfo: 'Legacy engine laugh share (mean of 5 runs) and its within-script percentile.',
    lgbmInfo: 'LightGBM probability that laughter is detected after the line. It is not a funniness score.',
    crowdInfo: 'Crowd engine laugh chance (expected value) and its within-script percentile.',
    error: (message: string): string => `Could not compute: ${message}`,
  },
  scriptMetricsCards: {
    drySpellRange: (duration: string, start: string, end: string): string => `${duration} (${start}–${end})`,
  },
  scriptMetricLabels: {
    timeToFirstLaugh: 'Time to first laugh',
    laughDensity: 'Laughter density',
    maximumLaughPeak: 'Peak',
    sustainedLaughterDuration: 'Longest sustained laugh',
    longestDrySpell: 'Longest dry spell',
    setupEfficiency: 'Setup efficiency',
    callbackLift: 'Callback lift',
    escalationStrength: 'Escalation slope',
    pacingVariation: 'Pacing variation',
    endingLift: 'Ending lift',
  },
  segmentComparison: {
    noAudienceHint: 'No segment data — the audience is empty.',
    axisGroupAriaLabel: 'Segment axis',
    segmentColumnHeader: 'Segment (n)',
    comprehensionColumnHeader: 'Comprehension',
    expressionColumnHeader: 'Expressed',
    intensityColumnHeader: 'Mean intensity',
    refBadgeText: 'indicative',
    refBadgeTitle: 'Small sample — treat as indicative only',
    rowLabel: (segmentKey: string, n: number): string => `${segmentKey} (n=${n})`,
  },
  segmentAxisLabels: {
    ageBand: 'Age band',
    gender: 'Gender',
    comedyExposure: 'Comedy exposure',
    humorPreference: 'Humor preference',
    genrePreference: 'Genre preference',
    performerFamiliarity: 'Performer familiarity',
  },
  noLaughReason: {
    scopeSelected: (eventLabel: string): string => `Breakdown for the selected event “${eventLabel}”`,
    scopeAll: 'Breakdown for the whole show',
    nonExpressedSuffix: (total: number): string => ` (${total} non-laughing reaction${total === 1 ? '' : 's'})`,
    emptyHint: 'There are no non-laughing reactions.',
    stackAriaLabel: 'Breakdown of reasons for not laughing (stacked)',
    segmentTitle: (label: string, count: number): string => `${label}: ${count}`,
    legendLine: (label: string, count: number, percent: number): string => `${label}: ${count} (${percent}%)`,
    reasons: {
      notAttending: { label: 'Not paying attention', hint: 'Their attention was not on the stage in the first place.' },
      notPerceived: { label: 'Not perceived', hint: 'They could not hear or see the delivery.' },
      notUnderstood: { label: 'Not understood', hint: 'They did not understand it (one of the four distinctions).' },
      understoodNotAmused: {
        label: 'Understood, not amused',
        hint: 'They understood it but did not find it funny (one of the four distinctions).',
      },
      offended: { label: 'Offended', hint: 'Offense outweighed amusement.' },
      suppressed: {
        label: 'Suppressed',
        hint: 'They found it funny but did not show it (one of the four distinctions).',
      },
      fatigued: { label: 'Fatigued', hint: 'Fatigue or saturation dulled the reaction.' },
    },
  },
  comprehensionExpressionChart: {
    ariaLabel: 'Comprehension rate versus expressed laughter rate, by event',
    comprehensionLegend: 'Comprehension rate',
    expressionLegend: 'Expressed laughter rate',
    barTitle: (eventLabel: string, comprehensionPct: number, expressionPct: number): string =>
      `${eventLabel}: comprehension ${comprehensionPct}% / expressed ${expressionPct}%`,
  },
  laughterChart: {
    ariaLabel: 'Laughter in the room over time, with the longest dry spell shaded',
  },
  eventMetrics: {
    attentionRate: {
      label: 'Attention',
      info: {
        meaning: 'Share of the audience whose attention was on the stage during this event.',
        method: 'Number of audience members whose attention is at or above the threshold ÷ total audience.',
        assumption: RATE_ASSUMPTION,
        caution: 'When this is low it caps everything downstream — comprehension and expressed laughter cannot rise.',
      },
    },
    comprehensionRate: {
      label: 'Comprehension',
      info: {
        meaning: 'Share of the audience who understood the material.',
        method: 'Number of audience members with understood=true ÷ total audience.',
        assumption: RATE_ASSUMPTION,
        caution:
          'Rows with a low value are the “low comprehension” stretches. Understanding does not imply laughing — expression is a separate metric.',
      },
    },
    amusementRate: {
      label: 'Amusement',
      info: {
        meaning: 'Share of the audience who found it funny internally, before any social influence.',
        method: 'Number of audience members with amusement ≥ θ (0.35 by default) ÷ total audience.',
        assumption: RATE_ASSUMPTION + ' θ is an arbitrary calibration value.',
        caution:
          'This is the internal appraisal; whether it surfaces as an audible or visible laugh depends on inhibition and the social term.',
      },
    },
    expressedLaughRate: {
      label: 'Expressed',
      info: {
        meaning: 'Share of the audience who actually laughed out loud or visibly.',
        method: 'Number of audience members with laughed=true ÷ total audience.',
        assumption: RATE_ASSUMPTION,
        caution: 'The gap between amusement and expression shows suppression — understood but not voiced.',
      },
    },
    averageLaughIntensity: {
      label: 'Mean intensity',
      info: {
        meaning: 'Average strength of laughter among those who expressed it (0–1).',
        method: 'Mean laughIntensity across the audience members who laughed.',
        assumption: 'The denominator is the **number of laughers**, not the total audience. Null when nobody laughed.',
        caution: 'A few people laughing hard pushes this up. Read it together with the expressed rate.',
      },
    },
    socialContagionShare: {
      label: 'Contagion',
      info: {
        meaning: 'Share of the laughers whose laughter leaned on contagion (a large social-term contribution).',
        method: 'Share of laughers with socialContagionContribution > 0.5.',
        assumption:
          'The denominator is the number of laughers. It models how much the room’s laughter pushed the individual into laughing.',
        caution:
          'A higher value reads as laughing with the room rather than spontaneously. The 0.5 boundary is a calibration value.',
      },
    },
    confusionRate: {
      label: 'Confusion',
      info: {
        meaning: 'Share of the audience who did not understand the material.',
        method: 'Number of audience members marked notUnderstood ÷ total audience (equivalent to 1 − comprehension rate).',
        assumption: RATE_ASSUMPTION,
        caution: 'High rows are highlighted. Material with heavy cultural or knowledge dependence tends to raise this.',
      },
    },
    offenseRate: {
      label: 'Offense',
      info: {
        meaning: 'Share of the audience for whom offense outweighed amusement.',
        method: 'Number of audience members marked offended (offense > amusement, etc.) ÷ total audience.',
        assumption: RATE_ASSUMPTION + ' How offense is felt is an assumption baked into the preset.',
        caution: 'High rows are highlighted. Material high in aggression or awkwardness raises this.',
      },
    },
  },
  scriptMetrics: {
    timeToFirstLaugh: {
      meaning: 'How quickly the act lands — the moment the room first laughed.',
      method:
        'The first time laughersFraction (the share of the audience laughing) rises above the threshold (10% by default).',
      assumption: FRACTION_NOTE,
      caution: 'Null if the threshold is never crossed. Shorter means the act landed sooner.',
    },
    laughDensity: {
      meaning: 'How much of the show the room spent laughing (the density of laughter).',
      method: 'Ticks where laughersFraction was above the threshold ÷ total ticks (i.e. a fraction of time).',
      assumption: FRACTION_NOTE + ' Measured over the script span [0, durationSeconds].',
      caution: 'Short bursty laughter reads low here. Typical values are around 0.02–0.05.',
    },
    maximumLaughPeak: {
      meaning: 'The biggest moment — the largest share of the audience laughing at once, and when it happened.',
      method: 'The maximum of laughersFraction and the time at which it occurs.',
      assumption: FRACTION_NOTE,
      caution: 'The value is the share laughing simultaneously — a raw maximum that does not depend on the threshold.',
    },
    sustainedLaughterDuration: {
      meaning: 'Staying power — the longest stretch of continuous laughter.',
      method: 'The longest run (in seconds) during which laughersFraction stayed above the threshold.',
      assumption: FRACTION_NOTE,
      caution: 'This measures whether laughter *lasted*, not how big any single laugh was.',
    },
    longestDrySpell: {
      meaning: 'The longest dry spell — the longest stretch with no laughter in the room.',
      method:
        'The longest run during which laughersFraction stayed below the threshold, within the script span (seconds and interval).',
      assumption: FRACTION_NOTE + ' Measured within the script span (the post-show afterglow is excluded).',
      caution: 'A long dry spell is a candidate structural weak point. The stretch before the first laugh counts too.',
    },
    setupEfficiency: {
      meaning: 'How efficient the setups are — how much laughter each second of setup buys.',
      method: 'Σ(amusement of joke-type events) ÷ Σ(duration of setup-type events).',
      assumption:
        'Joke-type = joke/tsukkomi/callback/reveal/escalation/actOut; setup-type = setup/premise/exposition. Their order in time is not considered.',
      caution: 'Higher reads as more laughter from less setup. Null when the script has no setup events.',
    },
    callbackLift: {
      meaning: 'Estimated boost in laughter produced by callbacks (paying off earlier material).',
      method:
        'A counterfactual comparison: the mean difference in amusement between re-evaluating the script with and without callbacks, on the same seed (A13).',
      assumption:
        'A deterministic estimate of the difference against the no-reference case, from a pure re-evaluation of stages 4–6 (DV14).',
      caution: 'A model estimate, not a measurement. Null when the script has no callback events.',
    },
    escalationStrength: {
      meaning: 'How well escalation works — whether laughter grew through the run of escalating beats.',
      method: 'The slope of mean laughIntensity across the escalation events (last − first ÷ number of intervals).',
      assumption: 'Requires at least two escalation events.',
      caution: 'Positive means it builds, negative means it stalls. Null when the script has no escalation events.',
    },
    pacingVariation: {
      meaning: 'Variation in pacing — how much the laughter curve rises and falls.',
      method: 'Standard deviation of the laughersFraction curve.',
      assumption: 'Only the spread of the laughter curve is considered (the spacing between events is not used).',
      caution: 'Higher means sharper peaks and troughs; a flat show reads low.',
    },
    cognitiveLoadCurve: {
      meaning: 'Average audience processing load over time (for charting).',
      method: 'Mean comprehensionLoad across all audience members at each tick.',
      assumption: 'An average of individual internal state.',
      caution: 'Higher means comprehension is more effortful. Supporting data for display.',
    },
    audienceFatigueCurve: {
      meaning: 'Average audience fatigue over time (for charting).',
      method: 'Mean fatigue across all audience members at each tick.',
      assumption: 'An average of individual internal state.',
      caution: 'Tends to rise toward the end. Supporting data for display.',
    },
    endingLift: {
      meaning: 'Ending lift — whether the show built toward its finish.',
      method: 'Mean laughersFraction over the final 20% (time ≥ 0.8 × length) ÷ the overall mean.',
      assumption: FRACTION_NOTE + ' Measured within the script span.',
      caution: '>1 means it finishes strong, <1 means it fades. Null when the overall mean is 0.',
    },
  },
  segmentMetrics: {
    comprehension: {
      meaning: 'Share of this segment who understood the material.',
      method: 'understood=true within the segment ÷ segment size n.',
      assumption: 'The denominator is the segment size n.',
      caution: 'Unstable when n is small (n<5 is marked “indicative”).',
    },
    expression: {
      meaning: 'Share of this segment who laughed visibly.',
      method: 'laughed=true within the segment ÷ segment size n.',
      assumption: 'The denominator is the segment size n.',
      caution: 'Unstable when n is small (n<5 is marked “indicative”).',
    },
    intensity: {
      meaning: 'Average strength of laughter in this segment.',
      method: 'Mean intensity across the laughers within the segment.',
      assumption:
        'Differences between attributes are assumptions built into the preset, not properties of any real population.',
      caution: 'Unstable when n is small (n<5 is marked “indicative”).',
    },
  },
}
