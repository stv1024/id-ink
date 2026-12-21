import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
}
const headers = Object.fromEntries(
  readFileSync('public/_headers', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const i = line.indexOf(':')
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
    }),
)
const files = readdirSync('public').filter((f) => types[extname(f)])
createServer((req, res) => {
  const path = req.url.split('?')[0]
  const file = path === '/' ? 'index.html' : path.slice(1)
  if (!files.includes(file) || req.method !== 'GET') return res.writeHead(404).end()
  res.writeHead(200, { ...headers, 'Content-Type': types[extname(file)] })
  res.end(readFileSync('public/' + file))
}).listen(41987, '127.0.0.1', () => console.log('ID Ink · http://127.0.0.1:41987'))
