import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'ghost-bus-game',
    compatibilityDate: '2026-06-01',
  },
})
