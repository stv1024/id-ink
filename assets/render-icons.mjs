import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'

const svg = readFileSync('assets/icon.svg').toString('base64')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(
      '<body style="margin:0"><img width="100%" src="data:image/svg+xml;base64,' + svg + '">',
    )
    await page.screenshot({ path: 'public/icon-' + size + '.png' })
  }
} finally {
  await browser.close()
}
