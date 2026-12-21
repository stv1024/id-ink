// One atomic record. Keys and passphrases are never persisted.
const store = 'documents'
function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('id-ink', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(store)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

async function transact(mode, action) {
  const db = await database()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode)
      const request = action(tx.objectStore(store))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export const exists = () => transact('readonly', (s) => s.count('photos'))
export const erase = () => transact('readwrite', (s) => s.delete('photos'))

const random = (n) => crypto.getRandomValues(new Uint8Array(n))
async function derive(password, salt) {
  const input = new TextEncoder().encode(password)
  const base = await crypto.subtle.importKey('raw', input, 'PBKDF2', false, ['deriveKey'])
  input.fill(0)
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function save(photos, password) {
  const salt = random(16)
  const key = await derive(password, salt)
  const entries = []
  for (const photo of photos) {
    const iv = random(12)
    const data = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      await photo.arrayBuffer(),
    )
    entries.push({ iv, data })
  }
  await transact('readwrite', (s) => s.add({ salt, entries }, 'photos'))
}

export async function unlock(password) {
  const record = await transact('readonly', (s) => s.get('photos'))
  const key = await derive(password, record.salt)
  const photos = []
  for (const { iv, data } of record.entries) {
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)
    photos.push(new Blob([bytes]))
  }
  return photos
}
