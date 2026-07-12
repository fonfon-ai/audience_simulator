import type { ReactElement } from 'react'
import type { AgeBand, Gender } from '../../simulation/models/types'
import { classifyReaction, reactionFor, type PlaybackModel } from '../../simulation/playback'
import { REACTION_CLASS_LABEL, REACTION_CLASS_MARKER, whyNotLaugh } from './display'

const AGE_LABELS: Record<AgeBand, string> = {
  '10s': '10代',
  '20s': '20代',
  '30s': '30代',
  '40s': '40代',
  '50s': '50代',
  '60s+': '60代以上',
}

const GENDER_LABELS: Record<Gender, string> = {
  female: '女性',
  male: '男性',
  unspecified: '不明',
}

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
  const agent = selectedId != null ? model.agents.find((a) => a.id === selectedId) : undefined

  if (agent === undefined) {
    return (
      <div className="setup-panel inspector-panel" aria-labelledby="inspector-heading">
        <h3 id="inspector-heading">観客インスペクター</h3>
        <p className="field-hint">会場ビューの座席をクリック（または Enter）で 1 人を選択してください。</p>
      </div>
    )
  }

  const reaction =
    currentEventId != null ? reactionFor(model, currentEventId, agent.id) : undefined
  const cls = reaction !== undefined ? classifyReaction(reaction) : 'none'
  const t = agent.traits

  return (
    <div className="setup-panel inspector-panel" aria-labelledby="inspector-heading">
      <h3 id="inspector-heading">観客インスペクター</h3>
      <p className="inspector-id">
        {agent.id}（座席 {agent.seat.row}-{agent.seat.col}） / {AGE_LABELS[t.ageBand as AgeBand]} /{' '}
        {GENDER_LABELS[t.gender as Gender]}
      </p>

      <h4>traits 要約</h4>
      <div className="trait-bars">
        <TraitBar label="お笑い視聴経験" value={t.comedyExposure} />
        <TraitBar label="新規性選好" value={t.noveltySeeking} />
        <TraitBar label="共感性" value={t.empathy} />
        <TraitBar label="同調性" value={t.conformity} />
        <TraitBar label="表出しやすさ" value={t.expressiveness} />
        <TraitBar label="表出抑制" value={t.inhibition} />
        <TraitBar label="不快感受性" value={t.offenseSensitivity} />
        <TraitBar label="疲労感受性" value={t.fatigueSensitivity} />
        <TraitBar label="注意安定性" value={t.attentionStability} />
      </div>

      <h4>state 各値（最終状態）</h4>
      <div className="trait-bars">
        <TraitBar label="注意 attention" value={agent.finalState.attention} />
        <TraitBar label="疲労 fatigue" value={agent.finalState.fatigue} />
        <TraitBar label="気分 mood" value={agent.finalState.mood} />
        <TraitBar label="緊張 tension" value={agent.finalState.tension} />
        <TraitBar label="engagement" value={agent.finalState.engagement} />
        <TraitBar label="expectation" value={agent.finalState.expectation} />
        <TraitBar label="処理負荷 load" value={agent.finalState.comprehensionLoad} />
        <TraitBar label="笑いやすさ" value={agent.finalState.laughterReadiness} />
      </div>
      <p className="field-hint">
        state は公演終了時点の最終状態です（engine は per-tick 状態を保持しないため。DV21）。
      </p>

      <h4>現在のイベントへの反応</h4>
      {reaction === undefined ? (
        <p className="field-hint">このイベントに対する反応データがありません（開始前など）。</p>
      ) : (
        <div className="reaction-detail">
          <p className="reaction-class">
            <span className="reaction-marker" aria-hidden="true">
              {REACTION_CLASS_MARKER[cls]}
            </span>{' '}
            {REACTION_CLASS_LABEL[cls]}
          </p>
          <ul className="reaction-flow">
            <li>理解: {reaction.understood ? 'できた' : 'できなかった'}</li>
            <li>おかしみ(amusement): {reaction.amusement.toFixed(2)}</li>
            <li>
              表出: {reaction.laughed ? `笑った（強度 ${reaction.laughIntensity.toFixed(2)}）` : '笑わなかった'}
            </li>
            {reaction.laughed ? (
              <li>うち社会項の寄与: {Math.round(reaction.socialContagionContribution * 100)}%</li>
            ) : null}
          </ul>
          {!reaction.laughed ? <p className="why-not-laugh">{whyNotLaugh(cls)}</p> : null}
        </div>
      )}
    </div>
  )
}
