import { defineConfig } from '@playwright/test'
const local = 'http://127.0.0.1:41987'
export default defineConfig({
  testDir: 'tests',
  timeout: 30000,
  expect: { timeout: 8000 },
  use: {
    baseURL: process.env.TEST_URL || local,
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: process.env.TEST_URL ? undefined : { command: 'node server.mjs', url: local },
})
