/**
 * バリデーション・データ入出力の辞書（docs/product_spec.md §7、docs/ui_design.md §1）。
 *
 * 対象は **アプリが自前で組み立てるメッセージ**（zod の superRefine/refine のカスタム
 * message、および import/localStorage のエラーメッセージ）のみ。zod のフィールド単位の
 * 既定メッセージ（Required 等）は z.locales.ja()（src/main.tsx）が担当し、この辞書には含めない
 * （両者の役割分担は docs/i18n.md 参照）。
 * script.ts / simulationConfig.ts / validate.ts / configIo.ts / storage.ts は React コンポーネント
 * ではないため、useT() ではなくこのモジュール（ja 固定）を直接 import して使う。
 */
export const schemas = {
  script: {
    duplicatePerformerId: (id: string): string => `performer ID が重複しています: ${id}`,
    duplicateEventId: (id: string): string => `event ID が重複しています: ${id}`,
    performerIdNullNotSilence: (eventType: string): string =>
      `performerId の null は eventType='silence' の場合のみ許可されます（このイベントは '${eventType}'）`,
    performerIdNotFound: (performerId: string): string => `performerId '${performerId}' が performers に存在しません`,
    eventExceedsDuration: (endTime: number, durationSeconds: number): string =>
      `イベント終了時刻 ${endTime} 秒が durationSeconds（${durationSeconds} 秒）を超えています`,
    targetNotFound: (targetId: string): string => `参照先イベント '${targetId}' が存在しません`,
    targetNotEarlier: (targetId: string, targetStart: number, eventStart: number): string =>
      `参照先イベント '${targetId}'（startTime ${targetStart}）は自イベント（startTime ${eventStart}）より前に開始していなければなりません`,
  },
  simulationConfig: {
    distributionMinMax: (min: number, max: number): string => `min（${min}）は max（${max}）以下でなければなりません`,
    positiveWeightRequired: 'カテゴリ重みの合計は正である必要があります',
    modelVersionOverrideForbidden: 'modelVersion は上書きできません（実行結果への記録規約を保護するため。simulation_model.md §9）',
    tickSecondsFixed: (tickSeconds: number): string => `tickSeconds は MVP では ${tickSeconds} 固定です（assumptions.md A1 / 判断点 D4）`,
  },
  validate: {
    overlapWarning: (performerId: string, eventId: string, previousEventId: string): string =>
      `performer '${performerId}' のイベント '${eventId}' が直前のイベント '${previousEventId}' と時間重複しています（許可されますが意図を確認してください）`,
    zeroAudienceWarning: '観客 0 人はテスト・デモ用です。集計指標は null / 空になります（A10）',
  },
  configIo: {
    jsonParseError: (message: string): string => `JSON として解析できません: ${message}`,
  },
  storage: {
    unavailable: 'localStorage が利用できません',
    quotaExceeded: 'localStorage の容量上限を超えました。古いスロットを削除してから再度保存してください',
    saveFailed: (message: string): string => `保存に失敗しました: ${message}`,
  },
} as const
