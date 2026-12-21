import { raster, stamp, renderFile } from './images.js'
import * as vault from './vault.js'

const $ = (id) => document.getElementById(id)
const preview = $('preview')
let photos = [],
  current = 0,
  base,
  fullText = false,
  stored = false,
  unlocked = false
let version = 0,
  selection = 0,
  pending,
  ready = [],
  importing = false
let messageTimer
function notify(message) {
  $('toast').textContent = message
  $('toast').hidden = false
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => ($('toast').hidden = true), 3500)
}

const palette = [
  ['深灰', '#374151'],
  ['黑色', '#000000'],
  ['白色', '#ffffff'],
  ['红色', '#dc2626'],
  ['蓝色', '#2563eb'],
  ['绿色', '#15803d'],
]
const defaults = { color: palette[0][1], opacity: 30, size: 100, density: 3, dated: true }
const densityLabels = ['稀疏', '较疏', '标准', '较密', '密集']
const swatches = palette.map(([name, hex]) => {
  const button = document.createElement('button')
  button.setAttribute('aria-label', name)
  button.style.background = hex
  if (name === '白色') button.className = 'white'
  button.onclick = () => {
    $('custom').value = hex
    update(true)
  }
  $('colors').insertBefore(button, $('custom').parentNode)
  return button
})

function apply(style) {
  $('custom').value = style.color
  $('opacity').value = style.opacity
  $('size').value = style.size
  $('density').value = style.density
  $('date').checked = style.dated
}

function today() {
  const now = new Date()
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')
}

function update(remember = false) {
  const id = ++version
  ready = []
  clearTimeout(pending)
  $('save').disabled = true
  const style = {
    color: $('custom').value,
    opacity: Number($('opacity').value),
    size: Number($('size').value),
    density: Number($('density').value),
    dated: $('date').checked,
  }
  if (remember) {
    try {
      localStorage.setItem('ink-style', JSON.stringify(style))
    } catch {}
  }
  const purpose = $('purpose').value.trim()
  const date = today()
  document.querySelector('time').textContent = date
  const settings = {
    ...style,
    date: style.dated ? date : '',
    text: fullText ? purpose : '仅供' + (purpose || '指定用途') + '使用，他用无效',
  }
  const densityLabel = densityLabels[style.density - 1]
  $('density').setAttribute('aria-valuetext', densityLabel)
  document.querySelector('output[for=density]').value = densityLabel
  for (const key of ['opacity', 'size']) {
    document.querySelector('output[for=' + key + ']').value = style[key] + '%'
  }
  swatches.forEach((b, i) => b.setAttribute('aria-pressed', style.color === palette[i][1]))
  const custom = !palette.some(([, v]) => v === style.color)
  $('custom').parentNode.classList.toggle('active', custom)
  $('custom').parentNode.style.background = custom ? style.color : ''
  for (const b of $('suggest').children) b.classList.toggle('selected', b.textContent === purpose)
  if (base) {
    preview.width = base.width
    preview.height = base.height
    preview.getContext('2d').drawImage(base, 0, 0)
    if (settings.text) stamp(preview, settings)
  }
  const label = $('save').querySelector('span')
  label.textContent = photos.length && !purpose ? '请先填写水印' : '保存或分享'
  if (!photos.length || !purpose || !base || importing) return
  label.textContent = '正在生成…'
  // Prepare files before the tap so Web Share retains transient user activation.
  pending = setTimeout(() => queueExport(id, settings), 240)
}

let rendering = Promise.resolve()
function queueExport(id, settings) {
  rendering = rendering
    .then(async () => {
      const results = []
      for (let i = 0; i < photos.length; i++) {
        if (version !== id) return
        results.push(await renderFile(photos[i], settings, i))
      }
      if (version !== id) return
      ready = results
      $('save').querySelector('span').textContent =
        '保存或分享' + (photos.length > 1 ? ' · ' + photos.length + ' 张' : '')
      $('save').disabled = false
    })
    .catch(() => {
      if (version === id) {
        $('save').querySelector('span').textContent = '生成失败'
        notify('无法生成图片，请尝试较小的照片')
      }
    })
}

for (const key of ['custom', 'opacity', 'density', 'size', 'date']) $(key).oninput = () => update(true)
$('reset').onclick = () => {
  apply(defaults)
  update(true)
}
$('purpose').oninput = () => update()
for (const button of $('suggest').children) {
  button.onclick = () => {
    $('purpose').value = button.textContent
    update()
  }
}
let shortPurpose = ''
function setTextMode(custom) {
  fullText = custom
  const field = $('purpose')
  if (fullText) shortPurpose = field.value.trim()
  field.maxLength = fullText ? 64 : 40
  field.value = fullText && shortPurpose ? '仅供' + shortPurpose + '使用，他用无效' : shortPurpose
  field.placeholder = fullText ? '输入完整的水印文字' : '例如，办理宽带'
  $('mode').textContent = fullText ? '按用途填写' : '自定义全文'
  $('prompt').textContent = fullText ? '水印全文' : '证件用途'
  $('suggest').hidden = fullText
}

$('mode').onclick = () => {
  setTextMode(!fullText)
  $('purpose').focus()
  update()
}

async function select(index) {
  const token = ++selection
  current = index
  if (base) base.width = base.height = 0
  base = null
  preview.width = preview.height = 0
  const empty = !photos.length
  $('empty').hidden = !empty
  $('strip').hidden = preview.hidden = empty
  $('stage').classList.toggle('loaded', !empty)
  $('pick').querySelector('span').textContent = empty ? '选择照片' : '添加照片'
  $('tabs').replaceChildren(
    ...photos.map((_, i) => {
      const tab = document.createElement('button')
      tab.textContent = '照片 ' + (i + 1)
      tab.setAttribute('aria-pressed', i === current)
      tab.onclick = () => select(i)
      return tab
    }),
  )
  const active = $('tabs').children[current]
  if (active)
    $('tabs').scrollLeft +=
      active.getBoundingClientRect().left - $('tabs').getBoundingClientRect().left
  update()
  if (empty) return
  try {
    const canvas = await raster(photos[index], 1280)
    if (token !== selection) return
    base = canvas
    update()
  } catch {
    if (token === selection) notify('无法预览这张照片，请移除后重试')
  }
}

function clearEditor() {
  unlocked = false
  photos = []
  if (fullText) setTextMode(false)
  shortPurpose = $('purpose').value = ''
  $('purpose').blur()
  $('downloads').close()
  select(0)
}

async function add(files) {
  if (importing || !files.length) return
  importing = true
  update()
  const token = selection
  const batch = []
  let warning
  try {
    for (const file of files) {
      if (photos.length + batch.length >= 6) {
        warning = '一次最多处理 6 张照片'
        break
      }
      if (
        !/^image\/(jpe?g|png|webp|heic|heif|avif)$/i.test(file.type) ||
        file.size > 25 * 1024 * 1024
      ) {
        warning = '请选用支持的照片格式，每张不超过 25 MB'
        continue
      }
      try {
        const test = await raster(file, 120)
        test.width = test.height = 0
        batch.push(file)
      } catch {
        warning = '有照片无法读取，请尝试 JPG 或 PNG'
      }
      if (token !== selection) return
    }
    if (token !== selection) return
    const first = photos.length
    photos.push(...batch)
    if (batch.length) await select(first)
    if (warning) notify(warning)
  } finally {
    importing = false
    update()
  }
}
for (const [button, input] of [
  ['pick', 'files'],
  ['shoot', 'capture'],
]) {
  $(button).onclick = () => $(input).click()
  $(input).onchange = (event) => {
    const files = Array.from(event.target.files)
    event.target.value = ''
    add(files)
  }
}
$('stage').ondragover = (event) => {
  event.preventDefault()
  $('stage').classList.add('over')
}
$('stage').ondragleave = () => $('stage').classList.remove('over')
$('stage').ondrop = (event) => {
  event.preventDefault()
  $('stage').classList.remove('over')
  add(event.dataTransfer.files)
}
$('remove').onclick = () => {
  photos.splice(current, 1)
  if (photos.length) select(Math.min(current, photos.length - 1))
  else clearEditor()
}
$('clear').onclick = clearEditor

function download(files) {
  const links = files.map((file) => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = link.textContent = file.name
    return link
  })
  $('links').replaceChildren(...links)
  $('downloads').showModal()
}
$('downloads').onclose = () => {
  for (const link of $('links').children) URL.revokeObjectURL(link.href)
  $('links').replaceChildren()
}
$('save').onclick = async () => {
  if ($('date').checked && document.querySelector('time').textContent !== today()) {
    update()
    return notify('日期已更新，请确认后再分享')
  }
  const files = ready
  if (!files.length) return
  try {
    if (navigator.canShare?.({ files })) return await navigator.share({ files })
  } catch (error) {
    if (error.name === 'AbortError') return
  }
  if (files === ready) download(files)
}
for (const b of document.querySelectorAll('.close')) b.onclick = () => b.closest('dialog').close()

async function refreshVault() {
  stored = Boolean(await vault.exists())
  $('vault').classList.toggle('stored', stored)
  $('vault').querySelector('span').textContent = stored ? '已存证件' : '本机证件'
}
const safe = $('safe')
$('vault').onclick = async () => {
  try {
    await refreshVault()
  } catch {
    return notify('浏览器未允许本机存储')
  }
  if (!stored && !photos.length) return notify('先选择照片，再点这里加密保存')
  $('heading').textContent = stored ? '解锁本机证件' : '加密保存到本机'
  $('hint').textContent = stored
    ? '解锁后将载入已保存的照片，替换当前预览。忘记口令只能删除后重新导入。'
    : '加密保存当前 ' +
      photos.length +
      ' 张原图。请使用独立的长口令。口令无法找回，清除网站数据会删除照片，请保留原件。'
  $('password').autocomplete = stored ? 'current-password' : 'new-password'
  $('confirm').hidden = stored
  $('confirm').required = !stored
  $('erase').hidden = !stored
  $('submit').textContent = stored ? '解锁' : '加密保存'
  $('error').textContent = ''
  safe.showModal()
}
safe.onclose = () => $('vaultForm').reset()
safe.oncancel = (event) => {
  if ($('submit').disabled) event.preventDefault()
}
$('vaultForm').onsubmit = async (event) => {
  event.preventDefault()
  const password = $('password').value
  if (!stored && password !== $('confirm').value) {
    $('error').textContent = '两次输入的口令不一致'
    return
  }
  safe.querySelector('.close').disabled = $('submit').disabled = $('erase').disabled = true
  try {
    if (stored) {
      const loaded = await vault.unlock(password)
      if (!safe.open || document.hidden) return
      photos = loaded
      unlocked = true
      await select(0)
    } else {
      await vault.save([...photos], password)
      unlocked = true
      await refreshVault()
      notify('已加密保存在本机')
    }
    safe.close()
  } catch {
    $('error').textContent = stored ? '口令错误或数据无法读取' : '未能保存，请检查浏览器存储空间'
  } finally {
    safe.querySelector('.close').disabled = $('submit').disabled = $('erase').disabled = false
  }
}
$('erase').onclick = async () => {
  if (!confirm('删除本机加密保存的全部证件并清空编辑区？相册原图不受影响。')) return
  try {
    await vault.erase()
    clearEditor()
    safe.close()
    await refreshVault()
    notify('已删除本机证件')
  } catch {
    $('error').textContent = '删除失败，请重试'
  }
}
let hiddenAt
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('obscured', document.hidden)
  if (document.hidden) hiddenAt = Date.now()
  else {
    if (unlocked && Date.now() - hiddenAt > 60000) clearEditor()
    if (document.querySelector('time').textContent !== today()) update()
  }
})
window.addEventListener('pagehide', () => {
  safe.close()
  clearEditor()
})
apply(defaults)
try {
  apply({ ...defaults, ...JSON.parse(localStorage.getItem('ink-style')) })
} catch {}
update()
refreshVault().catch(() => {})
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => notify('离线功能暂不可用'))
