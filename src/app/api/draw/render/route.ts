/**
 * /api/draw/render —— 服务端渲染代理。
 *
 * 当前支持的引擎：
 *   - plantuml: POST {engine, source, format=svg} → 代理到 PLANTUML_BASE_URL（默认 http://localhost:8180）
 *
 * 未来可扩展给 D2 fallback（D2_RENDERER_URL :3003）或加 Kroki（KROKI_BASE_URL）。
 *
 * 设计简化：
 *   - 当前 Phase 3 只支持 SVG 格式
 *   - 进程内 LRU 缓存（同 source 不重复请求）
 *   - 失败时返回 502 + JSON error，前端 PreviewPanel 渲染为错误提示
 */

import { NextRequest } from 'next/server'

import { validateCsrf } from '@/lib/server/csrf'
import { errorEnvelopeResponse, requestIdFromHeaders } from '@/lib/server/errorEnvelope'
import { readSessionToken } from '@/lib/server/session'

type Engine = 'plantuml'

const PLANTUML_BASE = process.env.PLANTUML_BASE_URL || 'http://localhost:8180'

export const dynamic = 'force-dynamic'

const unauthorized = (requestId: string) =>
    errorEnvelopeResponse(401, 'unauthorized', 'unauthenticated', requestId)

// 进程内简单 LRU（最多 50 条；同 (engine, source) hash 共享）
const cache = new Map<string, { svg: string; ts: number }>()
const CACHE_MAX = 50
const CACHE_TTL_MS = 5 * 60 * 1000

async function hashKey(engine: Engine, source: string): Promise<string> {
    const data = new TextEncoder().encode(`${engine}:${source}`)
    const hash = await crypto.subtle.digest('SHA-256', data)
    const bytes = new Uint8Array(hash)
    return Array.from(bytes.slice(0, 12))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
}

function getCache(key: string): string | null {
    const hit = cache.get(key)
    if (!hit) return null
    if (Date.now() - hit.ts > CACHE_TTL_MS) {
        cache.delete(key)
        return null
    }
    return hit.svg
}

function setCache(key: string, svg: string) {
    if (cache.size >= CACHE_MAX) {
        const firstKey = cache.keys().next().value
        if (firstKey) cache.delete(firstKey)
    }
    cache.set(key, { svg, ts: Date.now() })
}

async function renderPlantUML(source: string): Promise<string> {
    const url = `${PLANTUML_BASE.replace(/\/$/, '')}/svg`
    const res = await fetch(url, {
        method: 'POST',
        // ⚠️ 必须显式 charset=UTF-8：plantuml-server (jetty) 默认按 ISO-8859-1 解码 POST body，
        // 中文 actor / participant 名会变 mojibake，触发 "Syntax Error?" 400
        headers: { 'Content-Type': 'text/plain; charset=UTF-8' },
        body: source,
        cache: 'no-store',
    })
    if (!res.ok) {
        const text = await res.text().catch(() => '')
        throw new Error(`PlantUML server ${res.status}: ${text.slice(0, 200)}`)
    }
    return res.text()
}

export async function POST(req: NextRequest) {
    const requestId = requestIdFromHeaders(req.headers)
    if (!readSessionToken(req)) return unauthorized(requestId)

    const csrfError = validateCsrf(req, requestId)
    if (csrfError) return csrfError

    let body: { engine?: string; source?: string; format?: string }
    try {
        body = await req.json()
    } catch {
        return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        })
    }

    const engine = body.engine as Engine
    const source = body.source ?? ''
    const format = body.format ?? 'svg'

    if (engine !== 'plantuml') {
        return new Response(JSON.stringify({ error: `Unsupported engine: ${engine}` }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        })
    }
    if (format !== 'svg') {
        return new Response(JSON.stringify({ error: `Only svg format supported in Phase 3, got ${format}` }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        })
    }
    if (!source.trim()) {
        return new Response(JSON.stringify({ error: 'Empty source' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
        })
    }

    const key = await hashKey(engine, source)
    const cached = getCache(key)
    if (cached) {
        return new Response(cached, {
            headers: {
                'Content-Type': 'image/svg+xml',
                'X-Render-Cache': 'hit',
            },
        })
    }

    try {
        const svg = await renderPlantUML(source)
        setCache(key, svg)
        return new Response(svg, {
            headers: {
                'Content-Type': 'image/svg+xml',
                'X-Render-Cache': 'miss',
            },
        })
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err)
        return new Response(JSON.stringify({ error: msg, engine, hint: `Check ${PLANTUML_BASE} is reachable` }), {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
        })
    }
}
