/**
 * English dictionary for validation and data I/O messages (docs/product_spec.md §7,
 * docs/ui_design.md §1). Typed against the ja counterpart so missing/extra keys are compile
 * errors (docs/i18n.md §6).
 *
 * Scope is limited to messages the app composes itself (custom zod refine/superRefine
 * messages plus import / localStorage errors). Zod's own per-field defaults are handled by
 * z.config(z.locales.*) in src/main.tsx and are not part of this dictionary.
 */
import type { schemas as jaSchemas } from '../ja/schemas'

export const schemas: typeof jaSchemas = {
  script: {
    duplicatePerformerId: (id: string): string => `Duplicate performer ID: ${id}`,
    duplicateEventId: (id: string): string => `Duplicate event ID: ${id}`,
    performerIdNullNotSilence: (eventType: string): string =>
      `A null performerId is allowed only when eventType is 'silence' (this event is '${eventType}')`,
    performerIdNotFound: (performerId: string): string => `performerId '${performerId}' does not exist in performers`,
    eventExceedsDuration: (endTime: number, durationSeconds: number): string =>
      `The event ends at ${endTime}s, which exceeds durationSeconds (${durationSeconds}s)`,
    targetNotFound: (targetId: string): string => `Referenced event '${targetId}' does not exist`,
    targetNotEarlier: (targetId: string, targetStart: number, eventStart: number): string =>
      `Referenced event '${targetId}' (startTime ${targetStart}) must start before this event (startTime ${eventStart})`,
  },
  simulationConfig: {
    distributionMinMax: (min: number, max: number): string => `min (${min}) must be less than or equal to max (${max})`,
    positiveWeightRequired: 'The category weights must sum to a positive value',
    modelVersionOverrideForbidden:
      'modelVersion cannot be overridden (this protects the convention that it is recorded with every run; simulation_model.md §9)',
    tickSecondsFixed: (tickSeconds: number): string =>
      `tickSeconds is fixed at ${tickSeconds} for the MVP (assumptions.md A1 / decision point D4)`,
  },
  validate: {
    overlapWarning: (performerId: string, eventId: string, previousEventId: string): string =>
      `Event '${eventId}' for performer '${performerId}' overlaps in time with the preceding event '${previousEventId}' (allowed, but please confirm this is intended)`,
    zeroAudienceWarning: 'An audience of 0 is for testing and demos. Aggregate metrics will be null / empty (A10)',
  },
  configIo: {
    jsonParseError: (message: string): string => `Could not parse as JSON: ${message}`,
  },
  storage: {
    unavailable: 'localStorage is not available',
    quotaExceeded: 'The localStorage quota was exceeded. Delete an older slot and try saving again',
    saveFailed: (message: string): string => `Save failed: ${message}`,
  },
}
