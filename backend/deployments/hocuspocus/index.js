import crypto from 'node:crypto'
import { Server } from '@hocuspocus/server'
import { Database } from '@hocuspocus/extension-database'
import pino from 'pino'
import * as Y from 'yjs'

const config = {
  port: parseIntegerEnv('HOCUSPOCUS_PORT', 1234),
  jwtSecret: process.env.HOCUSPOCUS_JWT_SECRET || 'dev-secret-change-me',
  backendUrl: trimTrailingSlash(process.env.BACKEND_URL || 'http://localhost:8080'),
  internalToken: process.env.INTERNAL_TOKEN || 'internal-dev-secret-change-me',
  debounceMs: parseIntegerEnv('DEBOUNCE_MS', 3000),
  debounceBytes: parseIntegerEnv('DEBOUNCE_BYTES', 65536),
}

const logger = pino({
  name: 'hocuspocus-sidecar',
  level: process.env.LOG_LEVEL || 'info',
})

const snapshotRevisionIds = new Map()
const pendingStoreBytes = new Map()
const pendingRevisionTimers = new Map()
const pendingRevisionBytes = new Map()

const server = Server.configure({
  name: 'code-scalpel-hocuspocus',
  port: config.port,
  address: '0.0.0.0',
  quiet: true,
  debounce: config.debounceMs,
  maxDebounce: config.debounceMs,

  extensions: [
    createByteCapStoreExtension(),
    new Database({
      fetch: async ({ documentName }) => {
        const snapshot = await fetchSnapshot(documentName)
        if (!snapshot) {
          return null
        }

        if (snapshot.snapshotRevisionId) {
          snapshotRevisionIds.set(documentName, snapshot.snapshotRevisionId)
        }

        return snapshot.state
      },
      store: async ({ documentName, state }) => {
        const snapshotRevisionId = snapshotRevisionIds.get(documentName) || null
        const response = await postJson('/internal/space/collab/snapshot', {
          item_id: documentName,
          ydoc_base64: Buffer.from(state).toString('base64'),
          snapshot_revision_id: snapshotRevisionId,
        })

        if (response?.snapshot_revision_id) {
          snapshotRevisionIds.set(documentName, response.snapshot_revision_id)
        }

        pendingStoreBytes.set(documentName, 0)
        logger.debug({ item_id: documentName }, 'snapshot stored')
      },
    }),
  ],

  async onAuthenticate({ token, documentName }) {
    const payload = verifyJwt(token, config.jwtSecret)
    const userId = requiredClaim(payload, 'sub')
    const itemId = requiredClaim(payload, 'doc')

    if (String(itemId) !== String(documentName)) {
      throw new Error('token document does not match requested document')
    }

    if (payload.snapshot_revision_id) {
      snapshotRevisionIds.set(documentName, payload.snapshot_revision_id)
    }

    return {
      userId: String(userId),
      itemId: String(itemId),
      snapshotRevisionId: payload.snapshot_revision_id || null,
    }
  },

  async onChange(data) {
    scheduleRevisionPost(data)
  },
})

await server.listen()
logger.info({ port: config.port }, 'hocuspocus sidecar listening')

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    logger.info({ signal }, 'shutting down hocuspocus sidecar')
    await flushRevisionTimers()
    await server.destroy()
    process.exit(0)
  })
}

function createByteCapStoreExtension() {
  return {
    async onChange(data) {
      const updateBytes = data.update?.byteLength || data.update?.length || 0
      const nextBytes = (pendingStoreBytes.get(data.documentName) || 0) + updateBytes
      pendingStoreBytes.set(data.documentName, nextBytes)

      if (nextBytes < config.debounceBytes) {
        return
      }

      try {
        await data.instance.storeDocumentHooks(data.document, data, true)
        pendingStoreBytes.set(data.documentName, 0)
      } catch (error) {
        logger.error(
          { err: error, item_id: data.documentName },
          'forced snapshot store failed; debounced store will retry',
        )
      }
    },
  }
}

async function fetchSnapshot(itemId) {
  const query = new URLSearchParams({ item_id: itemId })
  const response = await internalFetch(`/internal/space/collab/snapshot?${query.toString()}`, {
    method: 'GET',
  })

  if (response.status === 404 || response.status === 204) {
    return null
  }

  await assertOk(response)
  const contentType = response.headers.get('content-type') || ''

  if (contentType.includes('application/json')) {
    const body = await response.json()
    const encoded = body.ydoc_base64 || body.ydocBase64 || body.data
    if (!encoded) {
      return null
    }

    return {
      state: Buffer.from(encoded, 'base64'),
      snapshotRevisionId: body.snapshot_revision_id || body.snapshotRevisionId || null,
    }
  }

  const encoded = (await response.text()).trim()
  if (!encoded) {
    return null
  }

  return {
    state: Buffer.from(encoded, 'base64'),
    snapshotRevisionId: null,
  }
}

function scheduleRevisionPost(data) {
  const updateBytes = data.update?.byteLength || data.update?.length || 0
  const itemId = data.documentName
  pendingRevisionBytes.set(itemId, (pendingRevisionBytes.get(itemId) || 0) + updateBytes)

  const existingTimer = pendingRevisionTimers.get(itemId)
  if (existingTimer) {
    clearTimeout(existingTimer)
  }

  const flush = () => flushRevision(data).catch((error) => {
    logger.error({ err: error, item_id: itemId }, 'revision webhook failed')
  })

  if ((pendingRevisionBytes.get(itemId) || 0) >= config.debounceBytes) {
    pendingRevisionTimers.delete(itemId)
    flush()
    return
  }

  pendingRevisionTimers.set(itemId, setTimeout(() => {
    pendingRevisionTimers.delete(itemId)
    flush()
  }, config.debounceMs))
}

async function flushRevision(data) {
  const itemId = data.documentName
  pendingRevisionBytes.set(itemId, 0)

  const response = await postJson('/internal/space/collab/snapshot', {
    item_id: itemId,
    ydoc_base64: Buffer.from(Y.encodeStateAsUpdate(data.document)).toString('base64'),
    markdown: deriveMarkdown(data.document),
    snapshot_revision_id: snapshotRevisionIds.get(itemId) || null,
  })

  if (response?.snapshot_revision_id) {
    snapshotRevisionIds.set(itemId, response.snapshot_revision_id)
  }

  logger.debug({ item_id: itemId }, 'revision webhook posted')
}

async function flushRevisionTimers() {
  for (const timer of pendingRevisionTimers.values()) {
    clearTimeout(timer)
  }
  pendingRevisionTimers.clear()
}

function deriveMarkdown(document) {
  for (const fieldName of ['markdown', 'content', 'default']) {
    try {
      const text = document.getText(fieldName).toString()
      if (text) {
        return text
      }
    } catch {
      // Not all Yjs document shapes expose every field as Y.Text.
    }
  }

  const json = document.toJSON()
  for (const fieldName of ['markdown', 'content', 'default']) {
    if (typeof json[fieldName] === 'string') {
      return json[fieldName]
    }
  }

  return ''
}

async function postJson(path, body) {
  const response = await internalFetch(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  await assertOk(response)
  if (response.status === 204) {
    return null
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    return null
  }

  return response.json()
}

function internalFetch(path, init) {
  return fetch(`${config.backendUrl}${path}`, {
    ...init,
    headers: {
      'X-Internal-Token': config.internalToken,
      ...(init.headers || {}),
    },
  })
}

async function assertOk(response) {
  if (response.ok) {
    return
  }

  const detail = await response.text().catch(() => '')
  throw new Error(`backend request failed: ${response.status} ${truncate(detail, 512)}`)
}

function verifyJwt(token, secret) {
  if (!token) {
    throw new Error('missing token')
  }

  const parts = token.split('.')
  if (parts.length !== 3) {
    throw new Error('invalid token format')
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts
  const header = parseBase64UrlJson(encodedHeader)
  const payload = parseBase64UrlJson(encodedPayload)

  if (header.alg !== 'HS256') {
    throw new Error('unsupported jwt alg')
  }

  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest()
  const actualSignature = base64UrlToBuffer(encodedSignature)

  if (
    actualSignature.length !== expectedSignature.length ||
    !crypto.timingSafeEqual(actualSignature, expectedSignature)
  ) {
    throw new Error('invalid token signature')
  }

  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error('token expired')
  }

  return payload
}

function requiredClaim(payload, claimName) {
  const value = payload[claimName]
  if (value === undefined || value === null || value === '') {
    throw new Error(`missing required claim: ${claimName}`)
  }

  return value
}

function parseBase64UrlJson(encoded) {
  return JSON.parse(base64UrlToBuffer(encoded).toString('utf8'))
}

function base64UrlToBuffer(encoded) {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=')
  return Buffer.from(padded, 'base64')
}

function parseIntegerEnv(name, fallback) {
  const raw = process.env[name]
  if (!raw) {
    return fallback
  }

  const parsed = Number.parseInt(raw, 10)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`)
  }

  return parsed
}

function trimTrailingSlash(value) {
  return value.replace(/\/+$/, '')
}

function truncate(value, maxLength) {
  if (value.length <= maxLength) {
    return value
  }

  return `${value.slice(0, maxLength)}...`
}
