import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const shots = process.env.INK_SCREENSHOTS
const errors = new WeakMap()
test.beforeEach(async ({ page }) => {
  errors.set(page, [])
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (!['http:', 'https:'].includes(url.protocol)) return
    const site = new URL(test.info().project.use.baseURL)
    if (request.method() !== 'GET' || url.origin !== site.origin || url.search) {
      errors.get(page).push('Unexpected network request: ' + request.method() + ' ' + url.origin)
    }
  })
  page.on('pageerror', (error) => errors.get(page).push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /content.security.policy|refused to/i.test(msg.text()))
      errors.get(page).push(msg.text())
  })
  await page.goto('/')
  await expect(page.locator('script')).toHaveCount(1)
  await expect(page.locator('script')).toHaveAttribute('src', '/app.js')
  await expect(page.locator('#colors button')).toHaveCount(6)
})
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]))

async function photo(page, count = 1) {
  const data = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1280
    c.height = 800
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#e6ecfa'
    ctx.fillRect(0, 0, 1280, 800)
    ctx.fillStyle = '#7591c2'
    ctx.fillRect(852, 144, 318, 398)
    ctx.fillStyle = '#c1d2ee'
    ctx.beginPath()
    ctx.arc(1011, 282, 81, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(1011, 542, 142, Math.PI, Math.PI * 2)
    ctx.fill()
    ctx.font = 'bold 68px sans-serif'
    ctx.fillStyle = '#415a8b'
    ctx.fillText('SAMPLE', 105, 202)
    for (const y of [292, 392, 492, 642]) ctx.fillRect(105, y, y === 642 ? 980 : 578, 24)
    return c.toDataURL('image/jpeg').split(',')[1]
  })
  const jpg = Buffer.from(data, 'base64')
  const metadata = Buffer.from('Exif\0\0TEST_PRIVATE_METADATA')
  const buffer = Buffer.concat([
    jpg.subarray(0, 2),
    Buffer.from([255, 225, 0, metadata.length + 2]),
    metadata,
    jpg.subarray(2),
  ])
  await page
    .locator('#files')
    .setInputFiles(
      Array.from({ length: count }, (_, i) => ({
        name: 'source' + i + '.jpg',
        mimeType: 'image/jpeg',
        buffer,
      })),
    )
  await expect(page.locator('#tabs button')).toHaveCount(count)
  await expect.poll(() => page.locator('#preview').evaluate((c) => c.width)).toBe(1280)
}

test('mobile, desktop, style preferences and batch JPEG export', async ({ page, browserName }) => {
  const shot = async (name) => {
    // WebKit screenshots inject a stylesheet that conflicts with the site's CSP.
    if (shots && browserName === 'chromium')
      await page.screenshot({
        path: resolve(shots, browserName + '-' + name + '.png'),
        fullPage: true,
        caret: 'initial',
      })
  }
  await shot('empty')
  await page.setViewportSize({ width: 1240, height: 800 })
  await shot('desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false }))
  await photo(page, 2)
  await expect(page.locator('#save')).toBeDisabled()
  await page.getByText('办理宽带', { exact: true }).click()
  await expect(page.locator('#save')).toBeEnabled()
  await shot('preview')
  await page.locator('#tabs button').last().click()
  await page.getByLabel('红色', { exact: true }).click()
  await page.locator('#opacity').fill('65')
  await page.locator('#size').fill('120')
  await page.locator('#date').click()
  await page.locator('#save').click()
  await expect(page.locator('#links a')).toHaveCount(2)
  const downloading = page.waitForEvent('download')
  await page.locator('#links a').first().click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('ID-Ink-1.jpg')
  const output = readFileSync(await download.path())
  expect(output.includes(Buffer.from('TEST_PRIVATE_METADATA'))).toBe(false)
  const pixels = await page.evaluate(async () => {
    const image = new Image()
    image.src = document.querySelector('#links a').href
    await image.decode()
    const c = document.createElement('canvas')
    c.width = image.width
    c.height = image.height
    const ctx = c.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const data = ctx.getImageData(0, 0, c.width, c.height).data
    let red = 0
    for (let i = 0; i < data.length; i += 4) if (data[i] > data[i + 2] + 40) red++
    return { w: c.width, h: c.height, red }
  })
  expect(pixels.w).toBe(1280)
  expect(pixels.h).toBe(800)
  expect(pixels.red).toBeGreaterThan(2000)
  await page.reload()
  await expect(page.locator('#opacity')).toHaveValue('65')
  await expect(page.locator('#purpose')).toHaveValue('')
  await expect(page.locator('#empty')).toBeVisible()
  await expect(page.locator('#vault')).toHaveText('本机证件')
  await page.locator('#reset').click()
  await expect(page.locator('#opacity')).toHaveValue('30')
})

test('opt-in vault: ciphertext only, incorrect and correct passwords, removal', async ({
  page,
}) => {
  await photo(page, 2)
  await page.locator('#vault').click()
  const password = 'test-only-passphrase'
  await page.locator('#password').fill(password)
  await page.locator('#confirm').fill(password)
  await page.locator('#submit').click()
  await expect(page.locator('#vault')).toHaveText('已存证件')
  expect(
    await page.evaluate(async () => {
      const db = await new Promise((resolve) => {
        const req = indexedDB.open('id-ink')
        req.onsuccess = () => resolve(req.result)
      })
      const result = await new Promise((resolve) => {
        const req = db.transaction('documents').objectStore('documents').get('photos')
        req.onsuccess = () => resolve(req.result)
      })
      db.close()
      return (
        Object.keys(result).sort().join() === 'entries,salt' &&
        result.entries.every(
          (e) =>
            e.iv.length === 12 &&
            e.data.byteLength > 1000 &&
            !new TextDecoder().decode(e.data).includes('TEST_PRIVATE_METADATA'),
        )
      )
    }),
  ).toBe(true)
  await page.reload()
  await expect(page.locator('#preview')).toBeHidden()
  await page.locator('#vault').click()
  await page.locator('#password').fill('incorrect')
  await page.locator('#submit').click()
  await expect(page.locator('#error')).toContainText('口令错误')
  await page.locator('#password').fill(password)
  await page.locator('#submit').click()
  await expect(page.locator('#tabs button')).toHaveCount(2)
  await expect(page.locator('#safe')).toBeHidden()
  await page.locator('#vault').click()
  page.once('dialog', (dialog) => dialog.accept())
  await page.locator('#erase').click()
  await expect(page.locator('#vault')).toHaveText('本机证件')
  await page.reload()
  await expect(page.locator('#vault')).toHaveText('本机证件')
  await expect(page.locator('#empty')).toBeVisible()
})

test('offline reload and local editing with Web Share file handoff', async ({ page, context }) => {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  const cached = await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find((k) => k.startsWith('id-ink-')))
    return (await cache.keys()).map((req) => new URL(req.url).pathname).sort()
  })
  expect(cached).toEqual([
    '/',
    '/app.js',
    '/app.webmanifest',
    '/cards.svg',
    '/icon-180.png',
    '/icon-192.png',
    '/icon-512.png',
    '/images.js',
    '/style.css',
    '/vault.js',
  ])
  await context.setOffline(true)
  await page.reload()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => true })
    Object.defineProperty(navigator, 'share', {
      value: async ({ files }) => {
        window.shared = files.map((f) => f.type)
      },
    })
  })
  await photo(page)
  await page.locator('#mode').click()
  await page.locator('#purpose').fill('仅供示例')
  await page.locator('#save').click()
  expect(await page.evaluate(() => window.shared)).toEqual(['image/jpeg'])
  await page.locator('#clear').click()
  await expect(page.locator('#prompt')).toHaveText('证件用途')
  await expect(page.locator('#mode')).toHaveText('自定义全文')
  await expect(page.locator('#purpose')).toHaveValue('')
  await expect(page.locator('#preview')).toBeHidden()
})

test('density changes both preview and export without changing type size', async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => true })
    Object.defineProperty(navigator, 'share', {
      value: async ({ files }) => {
        const image = await createImageBitmap(files[0])
        const c = document.createElement('canvas')
        c.width = image.width
        c.height = image.height
        c.getContext('2d').drawImage(image, 0, 0)
        image.close()
        window.exportCoverage = window.coverage(c)
      },
    })
    window.coverage = (canvas) => {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
      let red = 0
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > pixels[i + 2] + 40) red++
      return red
    }
  })
  await photo(page)
  await page.getByText('办理宽带', { exact: true }).click()
  await page.getByLabel('红色', { exact: true }).click()
  await page.locator('#opacity').fill('60')
  const density = page.locator('#density')
  await expect(density).toHaveValue('3')
  let last = 0
  for (const level of ['1', '2', '3', '4', '5']) {
    await density.fill(level)
    const coverage = await page.locator('#preview').evaluate((c) => window.coverage(c))
    expect(coverage).toBeGreaterThan(last)
    last = coverage
    if (level === '1' || level === '5') {
      await page.evaluate(() => (window.exportCoverage = 0))
      await page.locator('#save').click()
      await expect.poll(() => page.evaluate(() => window.exportCoverage)).toBeGreaterThan(0)
      const exported = await page.evaluate(() => window.exportCoverage)
      expect(Math.abs(exported / coverage - 1)).toBeLessThan(0.12)
    }
  }
  await expect(page.locator('#size')).toHaveValue('100')
  await expect(page.locator('#opacity')).toHaveValue('60')
  await page.reload()
  await expect(density).toHaveValue('5')
  await expect(density).toHaveAttribute('aria-valuetext', '密集')
  await page.locator('#reset').click()
  await expect(density).toHaveValue('3')
  await expect(page.locator('output[for=density]')).toHaveText('标准')
})
