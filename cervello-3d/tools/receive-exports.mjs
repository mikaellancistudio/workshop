// Mini server locale per salvare le immagini esportate (nessuna dipendenza).
// Uso: node tools/receive-exports.mjs [porta]   (default 5399)
// Accetta solo POST /save?name=archetipo-<id>.png con il PNG nel corpo; salva in export-output/.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PORT = Number(process.argv[2]) || 5399
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'export-output')
fs.mkdirSync(OUT, { recursive: true })

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
http.createServer((req, res) => {
  const origin = req.headers.origin
  if (origin && LOCAL.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', '*')
  }
  const url = new URL(req.url, 'http://localhost')
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
  if (req.method !== 'POST' || url.pathname !== '/save') { res.writeHead(404); return res.end() }
  // nome ripulito: solo [a-z0-9._-], niente percorsi
  const name = (url.searchParams.get('name') || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').replace(/^\.+/, '')
  if (!name) { res.writeHead(400); return res.end('nome non valido') }
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => {
    const buf = Buffer.concat(chunks)
    fs.writeFileSync(path.join(OUT, name), buf)
    console.log('salvato', name, buf.length, 'byte')
    res.writeHead(200); res.end('ok')
  })
}).listen(PORT, '127.0.0.1', () => console.log(`In ascolto su http://localhost:${PORT} -> ${OUT}`))
