/**
 * サンプル台本プリセット（docs/product_spec.md F1、docs/ui_design.md §1）。
 *
 * **完全オリジナルのみ**（実在の芸人のネタ・TV 番組の台詞は含めない。
 * docs/product_spec.md §7 著作権注意）。
 *
 * featureVector / delivery の値は係数と同様 **恣意的な初期値**（作者の主観入力の
 * 見本であり、正解値ではない。A6: featureVector は利用者の手動入力が原則）。
 *
 * S6 時点では R9 退化チェックと engine テストに使う漫才 1 本のみ。
 * 残り（コント / 落語調）は S9〜S13 で追加する。
 */
import type { Delivery, FeatureVector, ScriptEvent, ScriptPreset } from '../models/types'

function fv(overrides: Partial<FeatureVector>): FeatureVector {
  return {
    incongruity: 0.3,
    surprise: 0.3,
    comprehensibility: 0.9,
    novelty: 0.3,
    relatability: 0.4,
    absurdity: 0.2,
    aggression: 0,
    embarrassment: 0.1,
    wordplay: 0.1,
    physicality: 0.1,
    culturalDependency: 0.1,
    knowledgeDependency: 0.05,
    tensionBuild: 0.1,
    reliefPotential: 0.2,
    callbackStrength: 0,
    predictability: 0.3,
    cognitiveLoad: 0.2,
    ...overrides,
  }
}

function dl(overrides: Partial<Delivery>): Delivery {
  return {
    tempo: 0.55,
    pauseBefore: 0.2,
    pauseAfter: 0.4,
    volume: 0.75,
    emotionalIntensity: 0.55,
    facialExpression: 0.5,
    gesture: 0.35,
    confidence: 0.7,
    ...overrides,
  }
}

const BOKE = 'prf_rusuban_boke'
const TSUKKOMI = 'prf_rusuban_tsukkomi'

function ev(
  id: string,
  startTime: number,
  duration: number,
  performerId: string | null,
  eventType: ScriptEvent['eventType'],
  text: string,
  featureVector: Partial<FeatureVector>,
  delivery: Partial<Delivery> = {},
  targetEventIds?: string[],
): ScriptEvent {
  const event: ScriptEvent = {
    id,
    startTime,
    duration,
    performerId,
    text,
    eventType,
    featureVector: fv(featureVector),
    delivery: dl(delivery),
  }
  if (targetEventIds !== undefined) event.targetEventIds = targetEventIds
  return event
}

/** 漫才「留守番のプロ」（約 155 秒、完全オリジナル） */
export const SCRIPT_PRESET_RUSUBAN: ScriptPreset = {
  id: 'scrp_rusuban_no_pro',
  name: '漫才「留守番のプロ」',
  script: {
    schemaVersion: 1,
    id: 'scr_rusuban_no_pro',
    title: '留守番のプロ',
    format: 'manzai',
    durationSeconds: 155,
    performers: [
      { id: BOKE, name: 'いえもり', role: 'boke', basePopularity: 0.4 },
      { id: TSUKKOMI, name: 'そとやま', role: 'tsukkomi', basePopularity: 0.4 },
    ],
    events: [
      ev('evt_r01', 0, 8, TSUKKOMI, 'setup', 'どうもー、お願いします。最近こいつが変な特技に目覚めまして。', {
        comprehensibility: 1,
        relatability: 0.3,
      }),
      ev('evt_r02', 8, 6, BOKE, 'premise', '僕ね、留守番が得意になってきたんですよ。', {
        incongruity: 0.5,
        surprise: 0.4,
        comprehensibility: 1,
      }),
      ev(
        'evt_r03',
        14,
        6,
        TSUKKOMI,
        'tsukkomi',
        '大人が留守番極めてどうすんねん。誰でもできるわ。',
        { incongruity: 0.4, surprise: 0.3, comprehensibility: 1, aggression: 0.15 },
        { volume: 0.85, emotionalIntensity: 0.7 },
        ['evt_r02'],
      ),
      ev('evt_r04', 20, 10, BOKE, 'exposition', 'でも留守番って奥が深いんですよ。まず宅配便。あれをいかに一瞬で受け取るか。', {
        comprehensibility: 0.95,
        relatability: 0.6,
        cognitiveLoad: 0.3,
        tensionBuild: 0.2,
      }),
      ev(
        'evt_r05',
        30,
        8,
        BOKE,
        'joke',
        'この前なんか、インターホン鳴る前にドア開けたら、配達員さんが二度見して伝票確認し直してました。',
        { incongruity: 0.7, surprise: 0.65, comprehensibility: 0.9, relatability: 0.5, novelty: 0.5 },
        { emotionalIntensity: 0.65, pauseAfter: 0.6 },
      ),
      ev(
        'evt_r06',
        38,
        6,
        TSUKKOMI,
        'tsukkomi',
        '怖いわ！お化け屋敷やと思われとるやろ。',
        { incongruity: 0.6, surprise: 0.4, comprehensibility: 1, reliefPotential: 0.5 },
        { volume: 0.9, emotionalIntensity: 0.8, pauseAfter: 0.6 },
        ['evt_r05'],
      ),
      ev(
        'evt_r07',
        44,
        10,
        BOKE,
        'escalation',
        '次の日は玄関の前で待って、その次は門の前、昨日はもう営業所におりました。',
        { incongruity: 0.75, surprise: 0.6, comprehensibility: 0.9, absurdity: 0.5, novelty: 0.5, tensionBuild: 0.3 },
        { tempo: 0.6, emotionalIntensity: 0.6 },
      ),
      ev(
        'evt_r08',
        54,
        6,
        TSUKKOMI,
        'tsukkomi',
        'それ受け取りに行っとるだけやないか！留守番どこいってん。',
        { incongruity: 0.7, surprise: 0.5, comprehensibility: 1, reliefPotential: 0.6 },
        { volume: 0.9, emotionalIntensity: 0.85, pauseAfter: 0.65 },
        ['evt_r07'],
      ),
      ev(
        'evt_r09',
        60,
        10,
        BOKE,
        'actOut',
        '（営業所の再現）「あ、僕の荷物それです。あ、僕が僕の宛先です。」',
        { incongruity: 0.6, surprise: 0.4, comprehensibility: 0.85, physicality: 0.7, absurdity: 0.5 },
        { gesture: 0.85, facialExpression: 0.8, emotionalIntensity: 0.7 },
      ),
      ev(
        'evt_r10',
        70,
        6,
        TSUKKOMI,
        'tsukkomi',
        '宛先は喋らんのよ。',
        { incongruity: 0.55, surprise: 0.4, comprehensibility: 1, reliefPotential: 0.4 },
        { volume: 0.85, emotionalIntensity: 0.7, pauseAfter: 0.55 },
        ['evt_r09'],
      ),
      ev('evt_r11', 76, 2, null, 'silence', '（間）', {
        incongruity: 0,
        surprise: 0,
        comprehensibility: 1,
        cognitiveLoad: 0,
      }),
      ev('evt_r12', 78, 10, BOKE, 'premise', 'そしたらこの前、留守番のプロとして講演の依頼が来まして。', {
        incongruity: 0.6,
        surprise: 0.55,
        comprehensibility: 0.95,
        absurdity: 0.45,
        tensionBuild: 0.25,
      }),
      ev(
        'evt_r13',
        88,
        6,
        TSUKKOMI,
        'tsukkomi',
        '来るわけないやろ。どこの誰がプロに頼むねん。',
        { incongruity: 0.5, surprise: 0.35, comprehensibility: 1 },
        { volume: 0.85, emotionalIntensity: 0.7 },
        ['evt_r12'],
      ),
      ev(
        'evt_r14',
        94,
        10,
        BOKE,
        'joke',
        '講演でお伝えしたのはひとつだけです。「まず、家にいることです」。',
        { incongruity: 0.75, surprise: 0.6, comprehensibility: 1, predictability: 0.25, reliefPotential: 0.4 },
        { tempo: 0.45, pauseBefore: 0.5, pauseAfter: 0.7, emotionalIntensity: 0.6 },
      ),
      ev(
        'evt_r15',
        104,
        6,
        TSUKKOMI,
        'tsukkomi',
        '当たり前すぎる。90 分それで持つか。',
        { incongruity: 0.6, surprise: 0.4, comprehensibility: 1, reliefPotential: 0.5 },
        { volume: 0.9, emotionalIntensity: 0.8, pauseAfter: 0.6 },
        ['evt_r14'],
      ),
      ev(
        'evt_r16',
        110,
        12,
        BOKE,
        'escalation',
        '配った資料も自信作です。全 30 ページ、全部のページに「いる」って書いてあります。',
        { incongruity: 0.85, surprise: 0.7, comprehensibility: 0.95, absurdity: 0.7, novelty: 0.6, wordplay: 0.2 },
        { tempo: 0.5, pauseAfter: 0.65, emotionalIntensity: 0.65 },
      ),
      ev(
        'evt_r17',
        122,
        6,
        TSUKKOMI,
        'tsukkomi',
        '資料の意味よ。1 ページでええわ、それ。',
        { incongruity: 0.65, surprise: 0.45, comprehensibility: 1, reliefPotential: 0.6 },
        { volume: 0.9, emotionalIntensity: 0.85, pauseAfter: 0.6 },
        ['evt_r16'],
      ),
      ev(
        'evt_r18',
        128,
        12,
        BOKE,
        'callback',
        '質疑応答で最初に手を挙げた方、よく見たら、あの二度見の配達員さんでした。',
        {
          incongruity: 0.8,
          surprise: 0.75,
          comprehensibility: 0.9,
          callbackStrength: 0.8,
          novelty: 0.5,
          reliefPotential: 0.5,
        },
        { tempo: 0.5, pauseBefore: 0.4, pauseAfter: 0.75, emotionalIntensity: 0.7 },
        ['evt_r05'],
      ),
      ev(
        'evt_r19',
        140,
        8,
        TSUKKOMI,
        'reveal',
        'ちゃんと家まで届けてもらえ！もうええわ。',
        { incongruity: 0.7, surprise: 0.5, comprehensibility: 1, reliefPotential: 0.7 },
        { volume: 0.95, emotionalIntensity: 0.9, pauseAfter: 0.7 },
        ['evt_r18'],
      ),
      ev('evt_r20', 148, 7, TSUKKOMI, 'ending', 'ありがとうございましたー。', {
        incongruity: 0.1,
        surprise: 0.1,
        comprehensibility: 1,
        reliefPotential: 0.3,
      }),
    ],
  },
}

/** サンプル台本一覧（S9〜S13 で 3 本以上へ拡充する） */
export const SCRIPT_PRESETS: readonly ScriptPreset[] = [SCRIPT_PRESET_RUSUBAN]

export function findScriptPreset(id: string): ScriptPreset | undefined {
  return SCRIPT_PRESETS.find((preset) => preset.id === id)
}
