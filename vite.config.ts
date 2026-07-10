/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/**
 * GitHub Pages のベースパス。
 * リポジトリ名を変更した場合はここ 1 か所だけ書き換える。
 * （例: リポジトリ名が CAS なら '/CAS/'）
 */
const BASE_PATH = '/comedy-audience-simulator/'

// https://vite.dev/config/
export default defineConfig({
  base: BASE_PATH,
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
