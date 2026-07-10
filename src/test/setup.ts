import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// vitest の globals を無効にしているため、Testing Library の自動 cleanup は
// 効かない。テストごとに明示的に DOM を破棄する。
afterEach(() => {
  cleanup()
})
