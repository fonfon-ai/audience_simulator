import type { ReactElement } from 'react'
import type { AgeBand, Gender } from '../../simulation/models/types'
import { classifyReaction, reactionFor, type PlaybackModel } from '../../simulation/playback'
import { useT } from '../../i18n/locale'
import { reactionClassLabel, REACTION_CLASS_MARKER, whyNotLaugh } from './display'

function TraitBar({ label, value }: { label: string; value: number }): ReactElement {
  return (
    <div className="trait-bar">
      <span className="trait-label">{label}</span>
      <span className="trait-track" aria-hidden="true">
        <span className="trait-fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      </span>
      <span className="trait-value">{value.toFixed(2)}</span>
    </div>
  )
}

/** Simulation 観客インスペクター（F9、docs/ui_design.md §2） */
export function InspectorPanel({
  model,
  selectedId,
  currentEventId,
}: {
  model: PlaybackModel
  selectedId: string | null
  currentEventId: string | null
}): ReactElement {
  const t = useT()
  const ip = t.simulation.inspector
  const agent = selectedId != null ? model.agents.find((a) => a.id === selectedId) : undefined

  if (agent === undefined) {
    return (
      <div className="setup-panel inspector-panel" aria-labelledby="inspector-heading">
        <h3 id="inspector-heading">{ip.heading}</h3>
        <p className="field-hint">{ip.selectHint}</p>
      </div>
    )
  }

  const reaction =
    currentEventId != null ? reactionFor(model, currentEventId, agent.id) : undefined
  const cls = reaction !== undefined ? classifyReaction(reaction) : 'none'
  const traits = agent.traits

  return (
    <div className="setup-panel inspector-panel" aria-labelledby="inspector-heading">
      <h3 id="inspector-heading">{ip.heading}</h3>
      <p className="inspector-id">
        {ip.idLine(
          agent.id,
          agent.seat.row,
          agent.seat.col,
          ip.ageLabels[traits.ageBand as AgeBand],
          ip.genderLabels[traits.gender as Gender],
        )}
      </p>

      <h4>{ip.traitsHeading}</h4>
      <div className="trait-bars">
        <TraitBar label={ip.traitLabels.comedyExposure} value={traits.comedyExposure} />
        <TraitBar label={ip.traitLabels.noveltySeeking} value={traits.noveltySeeking} />
        <TraitBar label={ip.traitLabels.empathy} value={traits.empathy} />
        <TraitBar label={ip.traitLabels.conformity} value={traits.conformity} />
        <TraitBar label={ip.traitLabels.expressiveness} value={traits.expressiveness} />
        <TraitBar label={ip.traitLabels.inhibition} value={traits.inhibition} />
        <TraitBar label={ip.traitLabels.offenseSensitivity} value={traits.offenseSensitivity} />
        <TraitBar label={ip.traitLabels.fatigueSensitivity} value={traits.fatigueSensitivity} />
        <TraitBar label={ip.traitLabels.attentionStability} value={traits.attentionStability} />
      </div>

      <h4>{ip.stateHeading}</h4>
      <div className="trait-bars">
        <TraitBar label={ip.stateLabels.attention} value={agent.finalState.attention} />
        <TraitBar label={ip.stateLabels.fatigue} value={agent.finalState.fatigue} />
        <TraitBar label={ip.stateLabels.mood} value={agent.finalState.mood} />
        <TraitBar label={ip.stateLabels.tension} value={agent.finalState.tension} />
        <TraitBar label={ip.stateLabels.engagement} value={agent.finalState.engagement} />
        <TraitBar label={ip.stateLabels.expectation} value={agent.finalState.expectation} />
        <TraitBar label={ip.stateLabels.comprehensionLoad} value={agent.finalState.comprehensionLoad} />
        <TraitBar label={ip.stateLabels.laughterReadiness} value={agent.finalState.laughterReadiness} />
      </div>
      <p className="field-hint">{ip.stateHint}</p>

      <h4>{ip.reactionHeading}</h4>
      {reaction === undefined ? (
        <p className="field-hint">{ip.noReactionHint}</p>
      ) : (
        <div className="reaction-detail">
          <p className="reaction-class">
            <span className="reaction-marker" aria-hidden="true">
              {REACTION_CLASS_MARKER[cls]}
            </span>{' '}
            {reactionClassLabel(t, cls)}
          </p>
          <ul className="reaction-flow">
            <li>
              {ip.understoodLabel}
              {reaction.understood ? ip.understoodYes : ip.understoodNo}
            </li>
            <li>
              {ip.amusementLabel}
              {reaction.amusement.toFixed(2)}
            </li>
            <li>
              {ip.expressedLabel}
              {reaction.laughed ? ip.laughedTemplate(reaction.laughIntensity.toFixed(2)) : ip.notLaughed}
            </li>
            {reaction.laughed ? (
              <li>{ip.socialContagionLabel(Math.round(reaction.socialContagionContribution * 100))}</li>
            ) : null}
          </ul>
          {!reaction.laughed ? <p className="why-not-laugh">{whyNotLaugh(t, cls)}</p> : null}
        </div>
      )}
    </div>
  )
}
