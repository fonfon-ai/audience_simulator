/** 軽い LightGBM のモデル（1.4.0、DV50）。大きい JSON の型推論を避けるため文字列で読み、最初に使うときだけ開く */
import raw from './lightLgbmModel.json?raw'
import type { LightLgbmModel } from './lightLgbm'

let model: LightLgbmModel | undefined

export function lightLgbmModel(): LightLgbmModel {
  model ??= JSON.parse(raw) as LightLgbmModel
  return model
}
