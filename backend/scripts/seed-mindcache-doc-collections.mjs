import crypto from 'node:crypto'
import { statSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const BACKEND_ROOT = path.resolve(__dirname, '..')
const WORKSPACE_ROOT = path.resolve(BACKEND_ROOT, '..')

const API_BASE = trimSlash(process.env.CODE_SCALPEL_API_BASE ?? 'http://localhost:8080/api/v1')
const EMAIL = process.env.CODE_SCALPEL_EMAIL ?? 'admin@codescalpel.local'
const PASSWORD = process.env.CODE_SCALPEL_PASSWORD ?? 'Admin123456!'
const MINDCACHE_ROOT = path.resolve(process.env.MINDCACHE_ROOT ?? '/home/quboliu/WorkSpace/Aranya/MindCache')
const FRONTEND_PUBLIC_DIR = path.resolve(
  process.env.FRONTEND_PUBLIC_DIR ?? path.join(WORKSPACE_ROOT, 'code-scalpel', 'public'),
)
const ASSET_PUBLIC_PREFIX = '/mindcache-doc-assets'
const ASSET_ROOT = path.join(FRONTEND_PUBLIC_DIR, ASSET_PUBLIC_PREFIX.slice(1))
const TARGET_COUNT = Number(process.env.TARGET_COUNT ?? 100)
const MIN_MARKDOWN_BYTES = Number(process.env.MIN_MARKDOWN_BYTES ?? 4096)
const MAX_IMAGE_REFS = Number(process.env.MAX_IMAGE_REFS ?? 12)
const MAX_IMAGE_BYTES = Number(process.env.MAX_IMAGE_BYTES ?? 10 * 1024 * 1024)
const IMPORT_TAG = process.env.IMPORT_TAG ?? 'mindcache-import'

const IMAGE_EXT_RE = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i
const MARKDOWN_EXT_RE = /\.(?:md|markdown)$/i
const OBSIDIAN_IMAGE_RE = /!\[\[([^\]\n]+?)\]\]/g
const MARKDOWN_IMAGE_RE = /!\[([^\]\n]*)\]\(([^)\n]+)\)/g

const copiedAssets = new Map()

async function main() {
  console.log(`[mindcache] scanning ${MINDCACHE_ROOT}`)
  await fs.mkdir(ASSET_ROOT, { recursive: true })

  const [markdownFiles, imageFiles] = await Promise.all([
    walkFiles(MINDCACHE_ROOT, (file) => MARKDOWN_EXT_RE.test(file)),
    walkFiles(MINDCACHE_ROOT, (file) => IMAGE_EXT_RE.test(file)),
  ])
  const imageIndex = await buildImageIndex(imageFiles)
  console.log(`[mindcache] found ${markdownFiles.length} markdown files and ${imageFiles.length} images`)

  const candidates = await collectCandidates(markdownFiles, imageIndex)
  if (candidates.length < TARGET_COUNT) {
    throw new Error(`only ${candidates.length} image-rich long markdown files found; need ${TARGET_COUNT}`)
  }
  console.log(`[mindcache] selected from ${candidates.length} candidates`)

  const token = await login()
  const collection = await defaultCollection(token)
  const existing = await api(token, `/document-collections/${collection.id}/documents`)
  const existingDocs = existing.documents ?? []
  const importedSources = new Set(
    existingDocs
      .map((doc) => doc.attachments?.mindcache?.source_path)
      .filter((value) => typeof value === 'string'),
  )
  const importedCount = existingDocs.filter((doc) => Array.isArray(doc.tags) && doc.tags.includes(IMPORT_TAG)).length
  const needed = Math.max(0, TARGET_COUNT - importedCount)

  console.log(`[mindcache] collection=${collection.name} existing_imported=${importedCount} need_create=${needed}`)
  if (needed === 0) {
    console.log('[mindcache] target already satisfied')
    return
  }

  let created = 0
  const selected = []
  for (const candidate of candidates) {
    if (selected.length >= needed) break
    if (importedSources.has(candidate.relativePath)) continue
    selected.push(candidate)
  }

  for (const candidate of selected) {
    const prepared = await prepareDocument(candidate, imageIndex)
    const createdDoc = await api(token, `/document-collections/${collection.id}/documents`, {
      method: 'POST',
      body: {
        title: prepared.title,
        markdown: prepared.markdown,
        content: {},
        tags: prepared.tags,
        framework: 'MindCache',
      },
      expect: [201],
    })

    await api(token, `/documents/${createdDoc.id}`, {
      method: 'PATCH',
      body: {
        attachments: {
          mindcache: {
            source_path: candidate.relativePath,
            source_bytes: candidate.bytes,
            resolved_image_count: candidate.resolvedImages.length,
            copied_image_count: prepared.copiedImageCount,
            imported_at: new Date().toISOString(),
          },
        },
      },
    })

    created += 1
    console.log(`[mindcache] ${created}/${needed} ${createdDoc.id} ${prepared.title}`)
  }

  const after = await api(token, `/document-collections/${collection.id}/documents`)
  const afterImported = (after.documents ?? []).filter((doc) => Array.isArray(doc.tags) && doc.tags.includes(IMPORT_TAG))
  console.log(`[mindcache] done created=${created} imported_total=${afterImported.length}`)
}

async function collectCandidates(markdownFiles, imageIndex) {
  const candidates = []
  for (const file of markdownFiles) {
    const stat = await fs.stat(file)
    if (stat.size < MIN_MARKDOWN_BYTES) continue

    const raw = await fs.readFile(file, 'utf8')
    const refs = extractImageRefs(raw)
    if (refs.length === 0) continue

    const resolvedImages = []
    const seen = new Set()
    for (const ref of refs) {
      if (isRemoteImage(ref.target)) continue
      const resolved = resolveLocalImage(ref.target, file, imageIndex)
      if (!resolved || seen.has(resolved.path)) continue
      seen.add(resolved.path)
      resolvedImages.push(resolved)
    }
    if (resolvedImages.length === 0) continue

    const relativePath = path.relative(MINDCACHE_ROOT, file)
    candidates.push({
      path: file,
      relativePath,
      bytes: stat.size,
      refs,
      resolvedImages,
      score: stat.size + Math.min(resolvedImages.length, 8) * 3000,
    })
  }

  const preferred = candidates
    .filter((candidate) => candidate.resolvedImages.length <= MAX_IMAGE_REFS)
    .sort((a, b) => b.score - a.score)
  const overflow = candidates
    .filter((candidate) => candidate.resolvedImages.length > MAX_IMAGE_REFS)
    .sort((a, b) => b.score - a.score)
  return [...preferred, ...overflow]
}

function extractImageRefs(markdown) {
  const refs = []
  for (const match of markdown.matchAll(OBSIDIAN_IMAGE_RE)) {
    refs.push({ kind: 'obsidian', raw: match[0], target: parseObsidianTarget(match[1]).target })
  }
  for (const match of markdown.matchAll(MARKDOWN_IMAGE_RE)) {
    refs.push({ kind: 'markdown', raw: match[0], target: parseMarkdownImageTarget(match[2]) })
  }
  return refs.filter((ref) => ref.target && looksLikeImageTarget(ref.target))
}

async function prepareDocument(candidate, imageIndex) {
  const raw = await fs.readFile(candidate.path, 'utf8')
  const metadata = parseFrontmatter(raw)
  const body = stripFrontmatter(raw).trim()
  const docKey = shortHash(candidate.relativePath, 12)
  const assetDir = path.join(ASSET_ROOT, docKey)
  await fs.mkdir(assetDir, { recursive: true })

  let copiedImageCount = 0
  const toPublicUrl = async (target) => {
    if (isRemoteImage(target)) return target
    const resolved = resolveLocalImage(target, candidate.path, imageIndex)
    if (!resolved) return null
    const copied = await copyAsset(resolved.path, assetDir, docKey)
    copiedImageCount += copied.didCopy ? 1 : 0
    return copied.url
  }

  let markdown = await replaceAsync(body, OBSIDIAN_IMAGE_RE, async (_match, rawTarget) => {
    const parsed = parseObsidianTarget(rawTarget)
    const url = await toPublicUrl(parsed.target)
    if (!url) return _match
    const alt = escapeMarkdownAlt(parsed.caption || imageAltFromTarget(parsed.target))
    return `![${alt}](${url})`
  })

  markdown = await replaceAsync(markdown, MARKDOWN_IMAGE_RE, async (match, alt, rawTarget) => {
    const target = parseMarkdownImageTarget(rawTarget)
    if (isRemoteImage(target) || target.startsWith(ASSET_PUBLIC_PREFIX)) return match
    const url = await toPublicUrl(target)
    if (!url) return match
    return `![${escapeMarkdownAlt(alt || imageAltFromTarget(target))}](${url})`
  })

  const fallbackTitle = path.basename(candidate.path).replace(MARKDOWN_EXT_RE, '')
  const heading = firstHeading(body)
  const title = metadata.title || (heading && !isGenericHeadingTitle(heading) ? heading : fallbackTitle)
  const tags = tagsForPath(candidate.relativePath, metadata.tags)
  return {
    title: title.slice(0, 160),
    markdown: `${markdown}\n\n---\n\n> Imported from MindCache: \`${candidate.relativePath}\`\n`,
    tags,
    copiedImageCount,
  }
}

async function copyAsset(sourcePath, assetDir, docKey) {
  const cacheKey = `${docKey}:${sourcePath}`
  const cached = copiedAssets.get(cacheKey)
  if (cached) return { url: cached, didCopy: false }

  const ext = path.extname(sourcePath).toLowerCase()
  const filename = `${shortHash(sourcePath, 16)}${ext}`
  const dest = path.join(assetDir, filename)
  await fs.copyFile(sourcePath, dest)
  const url = `${ASSET_PUBLIC_PREFIX}/${docKey}/${filename}`
  copiedAssets.set(cacheKey, url)
  return { url, didCopy: true }
}

async function buildImageIndex(imageFiles) {
  const index = new Map()
  for (const imagePath of imageFiles) {
    const stat = await fs.stat(imagePath)
    if (stat.size > MAX_IMAGE_BYTES) continue
    const key = path.basename(imagePath).toLowerCase()
    const list = index.get(key) ?? []
    list.push({ path: imagePath, size: stat.size })
    index.set(key, list)
  }
  return index
}

function resolveLocalImage(target, markdownPath, imageIndex) {
  const cleaned = cleanLocalImageTarget(target)
  if (!cleaned || isRemoteImage(cleaned)) return null

  const directCandidates = []
  if (path.isAbsolute(cleaned)) {
    directCandidates.push(cleaned)
  } else {
    directCandidates.push(
      path.resolve(path.dirname(markdownPath), cleaned),
      path.resolve(MINDCACHE_ROOT, cleaned),
      path.resolve(path.dirname(markdownPath), 'assets', cleaned),
      path.resolve(path.dirname(markdownPath), 'attachment', cleaned),
    )
  }

  for (const candidate of directCandidates) {
    const normalized = path.normalize(candidate)
    try {
      if (!normalized.startsWith(MINDCACHE_ROOT)) continue
      const stat = statSync(normalized)
      if (stat?.isFile() && stat.size <= MAX_IMAGE_BYTES) return { path: normalized, size: stat.size }
    } catch {
      // ignore and fall through to basename index
    }
  }

  const byName = imageIndex.get(path.basename(cleaned).toLowerCase()) ?? []
  if (byName.length === 0) return null
  const markdownDir = path.dirname(markdownPath)
  return byName
    .slice()
    .sort((a, b) => commonPrefixLength(markdownDir, b.path) - commonPrefixLength(markdownDir, a.path))[0]
}

async function walkFiles(root, predicate) {
  const out = []
  async function visit(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        await visit(full)
      } else if (entry.isFile() && predicate(full)) {
        out.push(full)
      }
    }
  }
  await visit(root)
  return out
}

async function login() {
  const payload = await api(null, '/auth/login', {
    method: 'POST',
    body: { email: EMAIL, password: PASSWORD },
    expect: [200],
  })
  if (!payload.token) throw new Error('login response did not include token')
  return payload.token
}

async function defaultCollection(token) {
  const payload = await api(token, '/document-collections')
  const collections = payload.collections ?? []
  const collection = collections.find((item) => item.slug === 'default') ?? collections[0]
  if (!collection?.id) throw new Error('default document collection not found')
  return collection
}

async function api(token, pathName, options = {}) {
  const response = await fetch(`${API_BASE}${pathName}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  const text = await response.text()
  const expected = options.expect ?? [200]
  if (!expected.includes(response.status)) {
    throw new Error(`${options.method ?? 'GET'} ${pathName} failed: HTTP ${response.status} ${text.slice(0, 500)}`)
  }
  return text ? JSON.parse(text) : {}
}

async function replaceAsync(input, re, replacer) {
  const matches = [...input.matchAll(re)]
  if (matches.length === 0) return input
  let output = ''
  let lastIndex = 0
  for (const match of matches) {
    output += input.slice(lastIndex, match.index)
    output += await replacer(...match)
    lastIndex = match.index + match[0].length
  }
  return output + input.slice(lastIndex)
}

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/)
  if (!match) return {}
  const body = match[1]
  const title = body.match(/^title:\s*["']?(.+?)["']?\s*$/m)?.[1]?.trim()
  const rawTags = body.match(/^tags:\s*(.+?)\s*$/m)?.[1]?.trim()
  const tags = rawTags
    ? rawTags.replace(/^\[/, '').replace(/\]$/, '').split(',').map((tag) => tag.replace(/^["']|["']$/g, '').trim()).filter(Boolean)
    : []
  return { title, tags }
}

function stripFrontmatter(markdown) {
  return markdown.replace(/^---\s*\n[\s\S]*?\n---\s*\n?/, '')
}

function firstHeading(markdown) {
  return markdown.match(/^#\s+(.+?)\s*$/m)?.[1]?.replace(/[#*`[\]()]/g, '').trim()
}

function isGenericHeadingTitle(title) {
  return new Set(['metadata', '元数据', '目录', 'table of contents']).has(title.trim().toLowerCase())
}

function tagsForPath(relativePath, metadataTags) {
  const parts = relativePath.split(path.sep).filter(Boolean)
  return unique([
    IMPORT_TAG,
    '有图长文',
    'MindCache',
    ...parts.slice(0, 2).map(cleanTag),
    ...metadataTags.map(cleanTag),
  ]).filter(Boolean).slice(0, 8)
}

function cleanTag(tag) {
  return tag.replace(/^[-_\d\s]+/, '').replace(/\.(md|markdown)$/i, '').trim().slice(0, 32)
}

function parseObsidianTarget(rawTarget) {
  const [target, ...parts] = rawTarget.split('|').map((part) => part.trim())
  const caption = parts.find((part) => part && !/^\d{2,5}(?:x\d{2,5})?$/.test(part)) ?? ''
  return { target, caption }
}

function parseMarkdownImageTarget(rawTarget) {
  const trimmed = rawTarget.trim().replace(/^<|>$/g, '')
  return trimmed.replace(/\s+["'][^"']+["']\s*$/, '').trim()
}

function cleanLocalImageTarget(target) {
  return safeDecodeURIComponent(target)
    .replace(/^file:\/\//i, '')
    .split(/[?#]/)[0]
    .trim()
}

function safeDecodeURIComponent(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function looksLikeImageTarget(target) {
  return isRemoteImage(target) || IMAGE_EXT_RE.test(cleanLocalImageTarget(target))
}

function isRemoteImage(target) {
  return /^(?:https?:)?\/\//i.test(target) || /^data:image\//i.test(target) || target.startsWith(ASSET_PUBLIC_PREFIX)
}

function imageAltFromTarget(target) {
  return path.basename(cleanLocalImageTarget(target)).replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'image'
}

function escapeMarkdownAlt(value) {
  return value.replace(/[\[\]\n\r]/g, ' ').trim()
}

function commonPrefixLength(a, b) {
  const left = a.split(path.sep)
  const right = b.split(path.sep)
  let count = 0
  while (count < left.length && count < right.length && left[count] === right[count]) count += 1
  return count
}

function shortHash(input, len = 10) {
  return crypto.createHash('sha1').update(input).digest('hex').slice(0, len)
}

function unique(values) {
  return [...new Set(values)]
}

function trimSlash(value) {
  return value.replace(/\/+$/, '')
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
