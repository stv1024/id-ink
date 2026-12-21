// Use a bounded canvas even for high-resolution phone photos.
export async function raster(blob, maxEdge = 4096) {
  const image = new Image()
  const url = URL.createObjectURL(blob)
  try {
    image.src = url
    await image.decode()
    const { naturalWidth: w, naturalHeight: h } = image
    if (!w || !h || Math.max(w / h, h / w) > 8 || Math.min(w, h) < 64)
      throw new Error('Invalid size')
    const scale = Math.min(1, maxEdge / Math.max(w, h), Math.sqrt(12000000 / (w * h)))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    image.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}

export function stamp(canvas, { text, date, color, opacity, size, density = 3 }) {
  const { width: w, height: h } = canvas
  const ctx = canvas.getContext('2d')
  const short = Math.min(w, h)
  const font = (short * 0.06 * size) / 100
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.rotate(-Math.PI / 6)
  ctx.globalAlpha = opacity / 100
  ctx.fillStyle = color
  ctx.font = '600 ' + font + 'px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // Break long statements into centered lines, keeping one whole mark in the middle.
  const lines = ['']
  for (const ch of text) {
    if (ctx.measureText(lines.at(-1) + ch).width > short * 1.02 && lines.at(-1)) lines.push('')
    lines[lines.length - 1] += ch
  }
  const lineHeight = font * 1.24
  const block = lines.length * lineHeight + (date ? font : 0)
  // Scale only the gaps so adjacent text blocks stay separate at every font size.
  const gapScale = [2.8, 1.75, 1, 0.55, 0.2][density - 1] ?? 1
  const dx =
    Math.max(...lines.map((s) => ctx.measureText(s).width), date ? font * 4.8 : font * 3) +
    font * 1.9 * gapScale
  const dy = block + font * 1.65 * gapScale
  const radius = Math.hypot(w, h) / 2
  for (let row = -Math.ceil(radius / dy); row <= Math.ceil(radius / dy); row++) {
    for (let x = -(Math.ceil(radius / dx) + (row % 2 ? 0.5 : 0)) * dx; x <= radius + dx; x += dx) {
      const y = row * dy - block / 2 + lineHeight / 2
      lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight))
      if (date) {
        ctx.save()
        ctx.font = '500 ' + font * 0.78 + 'px sans-serif'
        ctx.fillText(date, x, y + lines.length * lineHeight - 0.12 * font)
        ctx.restore()
      }
    }
  }
  ctx.restore()
}

export async function renderFile(photo, settings, index) {
  const canvas = await raster(photo)
  try {
    stamp(canvas, settings)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94))
    if (!blob) throw new Error('Encoding failed')
    return new File([blob], 'ID-Ink-' + (index + 1) + '.jpg', { type: 'image/jpeg' })
  } finally {
    canvas.width = canvas.height = 0
  }
}
