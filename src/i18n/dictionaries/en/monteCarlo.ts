/**
 * English dictionary for the Monte Carlo screen (docs/ui_design.md §4).
 * Typed against the ja counterpart so missing/extra keys are compile errors (docs/i18n.md §6).
 * The word “success rate” is deliberately avoided — results are presented as a distribution.
 */
import type { monteCarlo as jaMonteCarlo } from '../ja/monteCarlo'

export const monteCarlo: typeof jaMonteCarlo = {
  screen: {
    heading: 'Monte Carlo',
    summaryLinePrefix: (title: string, audienceName: string, size: number, venueName: string): string =>
      `Script “${title}” / ${audienceName}, ${size} ${size === 1 ? 'person' : 'people'} / ${venueName} / coefficients `,
    introPre: 'Rather than a single result, metrics are presented as the ',
    introStrong: 'distribution (spread)',
    introPost:
      ' across many runs with different seeds. Conditions A and B are compared as paired differences over the same seed sequence, alongside the width of the uncertainty.',
    configError: 'The configuration has errors, so the run cannot start. Fix them on the Setup screen.',
    resolveError: (error: string): string => `Could not resolve the run conditions: ${error}`,
    modeGroupAriaLabel: 'Monte Carlo mode',
    modeSingleLabel: 'Distribution (single condition)',
    modeAbLabel: 'A/B comparison',
    runsLabel: (min: number, max: number): string => `Number of runs (${min}–${max})`,
    runsAriaLabel: 'Number of runs',
    randomBaseSeedAriaLabel: 'Generate a random base seed',
    runsHint: (min: number, max: number): string =>
      `The number of runs is clamped to ${min}–${max} (values outside are rounded automatically; assumptions A4). Each run’s seed is derived with deriveRunSeed(base seed, i) (A9).`,
    runSingleButton: (n: number): string => `Run distribution (${n} run${n === 1 ? '' : 's'})`,
    progressAriaLabel: (completed: number, total: number): string => `Run progress (${completed} of ${total} run${total === 1 ? '' : 's'})`,
    progressText: (completed: number, total: number): string => `Running ${completed} / ${total} run${total === 1 ? '' : 's'}`,
    abort: 'Stop',
    abHeading: 'A/B comparison',
    abSteps: [
      'Use “Freeze current conditions as A” to snapshot condition A.',
      'Change the configuration on the Setup screen to define B (B is always the current configuration).',
      'Use “Compare A and B” to run both conditions N times over the same seed sequence.',
    ],
    tagAFixed: 'A (frozen)',
    tagBCurrent: 'B (current configuration)',
    notFrozen: 'not frozen',
    freezeAButton: 'Freeze current conditions as A',
    clearAButton: 'Clear A',
    abDiffers: 'A and B are different conditions, so they can be compared.',
    abSame:
      'A and B are currently identical. Change the configuration on Setup to define B (comparing as-is would give a difference of 0).',
    runCompareButton: (n: number): string => `Compare A and B (${n} run${n === 1 ? '' : 's'})`,
    needFreezeAHint: 'Freeze the current conditions as A first.',
    comparisonStaleBanner:
      'This comparison no longer matches the current conditions (B). The differences shown come from the A/B, seed and run count used at execution time. Re-run after changing B.',
    singleStaleBanner:
      'These results no longer match the current conditions. What is shown comes from the configuration, seed and run count used at execution time. Please re-run.',
    abortedNote: (runs: number, requestedRuns: number): string =>
      `Stopped early (halted at ${runs} of ${requestedRuns} run${requestedRuns === 1 ? '' : 's'}; the figures cover the completed runs).`,
    aLabel: 'A: ',
    bLabelSep: ' / B: ',
    baseSeedSep: ' / base seed ',
    pairRunsSuffix: (n: number): string => ` / ${n} paired run${n === 1 ? '' : 's'}`,
    runsSuffix: (n: number): string => ` / ${n} run${n === 1 ? '' : 's'}`,
    distHeading: 'Results aggregated as a distribution',
    histogramMetricLabel: 'Histogram metric',
    runListHeading: 'Individual runs (click a seed to send it to Setup)',
  },
  statsTable: {
    caption: 'Distribution statistics per metric',
    metricColumn: 'Metric',
    meanColumn: 'Mean',
    medianColumn: 'Median',
  },
  histogram: {
    noSamplesHint: (label: string): string => `${label}: no valid samples (null / — in every run).`,
    caption: (label: string, n: number, nullSuffix: string): string =>
      `Distribution of ${label} (${n} valid sample${n === 1 ? '' : 's'}${nullSuffix})`,
    nullExcludedSuffix: (nullCount: number): string => `, ${nullCount} null excluded`,
    ariaLabel: (label: string, min: string, max: string, maxCount: number): string =>
      `Histogram of ${label}. Range ${min} to ${max}; the most frequent bin has a count of ${maxCount}.`,
    binTitle: (lo: string, hi: string, count: number): string => `${lo}–${hi}: ${count} run${count === 1 ? '' : 's'}`,
  },
  runList: {
    caption: 'Individual runs (click a seed to send it to Setup)',
    transferSeedAriaLabel: (seed: number): string => `Send seed ${seed} to Setup to reproduce this single run`,
  },
  comparison: {
    notePre: 'Differences are ',
    noteStrong: 'paired differences over the same seed sequence',
    notePost:
      '. Because A and B use the same random sequence, the spread of the difference is smaller than it would be for independent runs (variance reduction).',
    caption: 'Paired difference comparison of conditions A and B',
    metricColumn: 'Metric',
    aMeanColumn: 'A mean',
    bMeanColumn: 'B mean',
    diffColumn: 'Difference (B−A)',
    diffSdColumn: 'SD of difference',
    diffRangeColumn: 'p10–p90 of difference',
  },
  mcMetricLabels: {
    meanExpressedLaughRate: 'Mean expressed laughter rate',
    laughDensity: 'Laughter density',
    timeToFirstLaugh: 'Time to first laugh',
    maximumLaughPeak: 'Peak',
    sustainedLaughterDuration: 'Longest sustained laugh',
    longestDrySpell: 'Longest dry spell',
    setupEfficiency: 'Setup efficiency',
    callbackLift: 'Callback lift',
    escalationStrength: 'Escalation strength',
    pacingVariation: 'Pacing variation',
    endingLift: 'Ending lift',
  },
  meanExpressedInfo: {
    meaning: 'On average across the show, what share of the audience laughed visibly (the mean expressed rate per event).',
    method: 'The expressed rate of each event (laughed=true ÷ total audience), averaged over all events.',
    assumption: 'The denominator is the total audience. Null (—) for an empty audience or when every event is missing.',
    caution:
      'This is the average level across the show, not the instantaneous peak in the room. Read the spread of the distribution too.',
  },
  abCaveat:
    'Interpret differences together with the width of the uncertainty (the SD and p10–p90 of the paired difference). No statistical test is performed.',
  errors: {
    unknownAudiencePreset: (id: string): string => `Unknown audience preset: ${id}`,
    unknownVenuePreset: (id: string): string => `Unknown venue preset: ${id}`,
  },
}
