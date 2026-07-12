/**
 * Setup 画面の日本語ラベル・簡易説明辞書（docs/ui_design.md §6: 文言は辞書に集約）。
 * featureVector / delivery / eventType / format の表示名と ⓘ 用の一行説明。
 */
import type { ComedyFormat, Delivery, EventType, FeatureVector } from '../../simulation/models/types'

export const FORMAT_LABELS: Record<ComedyFormat, string> = {
  manzai: '漫才',
  conte: 'コント',
  pin: 'ピン',
  rakugo: '落語調',
  other: 'その他',
}

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  setup: 'setup（振り）',
  premise: 'premise（前提）',
  exposition: 'exposition（説明）',
  joke: 'joke（笑い所）',
  tsukkomi: 'tsukkomi（ツッコミ）',
  callback: 'callback（伏線回収）',
  reveal: 'reveal（種明かし）',
  escalation: 'escalation（畳みかけ）',
  actOut: 'actOut（動きの再現）',
  silence: 'silence（間）',
  transition: 'transition（転換）',
  ending: 'ending（オチ/締め）',
}

export const FEATURE_LABELS: Record<keyof FeatureVector, string> = {
  incongruity: '不調和',
  surprise: '意外性',
  comprehensibility: '分かりやすさ',
  novelty: '目新しさ',
  relatability: 'あるある度',
  absurdity: '不条理度',
  aggression: '攻撃性',
  embarrassment: '気まずさ',
  wordplay: '言葉遊び',
  physicality: '動き',
  culturalDependency: '文化依存',
  knowledgeDependency: '知識依存',
  tensionBuild: '緊張蓄積',
  reliefPotential: '緊張解放',
  callbackStrength: '参照の効き',
  predictability: '先読みされやすさ',
  cognitiveLoad: '処理負荷',
}

export const FEATURE_HINTS: Record<keyof FeatureVector, string> = {
  incongruity: '不調和・ズレの大きさ。amusement の主要ドライバ',
  surprise: '展開としての意外性。expectation との差分の素点',
  comprehensibility: '前提知識なしでの分かりやすさ。理解確率に効く',
  novelty: '目新しさ。noveltySeeking との適合',
  relatability: 'あるある度・共感喚起。empathy 系嗜好との適合',
  absurdity: '不条理度。非嗜好層には理解負荷側にも作用',
  aggression: '攻撃性・毒。offense 計算、攻撃嗜好層には正にも作用',
  embarrassment: '気まずさ・恥。offense / 緊張。嗜好次第で正負',
  wordplay: '言葉遊び度。言語嗜好との適合',
  physicality: '動き・見た目の面白さ。理解負荷を上げずに効く',
  culturalDependency: '文化文脈依存度。knowledgeProfile と照合で理解減衰',
  knowledgeDependency: '特定知識依存度。同上',
  tensionBuild: '緊張の積み上げ。直接は笑いを生まない',
  reliefPotential: '緊張解放の寄与。蓄積 tension × これ で解放ボーナス',
  callbackStrength: '参照の効き（callback 時）。参照先を記憶する観客にボーナス',
  predictability: '先読みされやすさ。surprise 実効値を減衰',
  cognitiveLoad: '処理負荷。comprehensionLoad 蓄積、理解確率減衰',
}

export const DELIVERY_LABELS: Record<keyof Delivery, string> = {
  tempo: 'テンポ',
  pauseBefore: '前の間',
  pauseAfter: '後の間',
  volume: '声量',
  emotionalIntensity: '感情強度',
  facialExpression: '表情',
  gesture: '身振り',
  confidence: '自信',
}

export const DELIVERY_HINTS: Record<keyof Delivery, string> = {
  tempo: '話す速さ。0.5 が標準（速すぎ/遅すぎは理解や間に影響）',
  pauseBefore: '発話前の間',
  pauseAfter: '発話後の間（パンチライン後の「笑い待ち」。DV9）',
  volume: '声量',
  emotionalIntensity: '感情の込め方',
  facialExpression: '表情の豊かさ',
  gesture: '身振り手振り',
  confidence: '自信・堂々とした度合い',
}
