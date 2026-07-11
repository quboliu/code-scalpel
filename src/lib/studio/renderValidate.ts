/* 画布产物渲染校验（AI 行动-反馈闭环的信号源）：AI final 落画布后与用户发问时
   对源码做引擎级可渲染性判定，供「诚实宣称 / 自愈重试 / 状态注入」三层消费。

   判定策略按引擎分档：
   - mermaid / graphviz：仓内引擎真实 parse/render（零网络）；
   - excalidraw / drawio：骨架校验（renderable snapshot + 坐标规范化 dropped 计数）；
   - d2 / plantuml：打真实渲染服务（仅 final 校验用；网络失败返回 'unknown'——
     连不上渲染服务是环境问题，不能误报成产物错误）；
   - markmap：渲染库极宽容、崩点少，恒 'unknown' 不拦。 */

import { fetchCsResponse } from '@/lib/api'
import { renderMermaid } from '@/lib/mermaid/render'
import { normalizeExcalidrawElements } from './excalidrawNormalize'
import { renderableStreamingSnapshot } from './streamingSnapshot'
import type { FileType } from './store'

export type RenderCheck = {
    ok: boolean | 'unknown'
    error?: string
}

const OK: RenderCheck = { ok: true }
const UNKNOWN: RenderCheck = { ok: 'unknown' }

function fail(error: string): RenderCheck {
    return { ok: false, error: error.slice(0, 500) }
}

/** 本地零成本引擎（send 时可现场校验注入状态）；服务端引擎只在 final 时校验。 */
export function isLocallyValidatable(engine: FileType): boolean {
    return engine === 'mermaid' || engine === 'graphviz' || engine === 'excalidraw' || engine === 'drawio'
}

export async function validateRenderable(engine: FileType, source: string): Promise<RenderCheck> {
    const body = source.trim()
    if (!body) return fail('source is empty')

    switch (engine) {
        case 'mermaid': {
            const result = await renderMermaid(body, { theme: 'light' })
            return result.ok ? OK : fail(result.error)
        }
        case 'graphviz': {
            try {
                const { instance } = await import('@viz-js/viz')
                const viz = await instance()
                viz.renderString(body, { format: 'svg' })
                return OK
            } catch (e) {
                return fail(e instanceof Error ? e.message : String(e))
            }
        }
        case 'excalidraw': {
            // 对原文判定（不走 snapshot——它内部会静默修复/丢弃坏元素，掩盖 dropped 信号）。
            try {
                const parsed = JSON.parse(body) as { elements?: unknown[] }
                if (!parsed || !Array.isArray(parsed.elements)) {
                    return fail('not a renderable Excalidraw scene (missing elements)')
                }
                const { dropped } = normalizeExcalidrawElements(parsed.elements)
                if (dropped > 0) return fail(`${dropped} element(s) have unrecoverable invalid coordinates`)
                return OK
            } catch {
                return fail('not a renderable Excalidraw scene (invalid JSON)')
            }
        }
        case 'drawio': {
            const snapshot = renderableStreamingSnapshot('drawio', body)
            return snapshot == null ? fail('not renderable Draw.io mxXML (invalid/truncated)') : OK
        }
        case 'd2':
        case 'plantuml': {
            try {
                const controller = new AbortController()
                const timer = setTimeout(() => controller.abort(), 8000)
                const res = await fetchCsResponse(`/api/cs/render/${engine}`, {
                    method: 'POST',
                    body: JSON.stringify({ source: body }),
                    headers: { 'Content-Type': 'application/json' },
                    signal: controller.signal,
                })
                clearTimeout(timer)
                if (res.ok) return OK
                const text = await res.text().catch(() => '')
                // 5xx 无法区分「渲染服务挂了」与「源码坏」——保守 unknown；4xx 视为产物错误。
                if (res.status >= 500) return UNKNOWN
                return fail(text.slice(0, 300) || `render ${res.status}`)
            } catch {
                return UNKNOWN
            }
        }
        default:
            return UNKNOWN
    }
}

export const MAX_RENDER_RETRIES = 2

/** 自愈重试指令：把引擎错误作为环境反馈喂回（明确要求输出完整修正源码）。 */
export function buildRenderRetryMessage(engine: FileType, error: string): string {
    return (
        `[Render feedback] The ${engine} source you produced failed render validation with:\n` +
        `${error.slice(0, 500)}\n\n` +
        `Fix this error and output the complete corrected ${engine} source.`
    )
}

/** 状态注入块：用户发问时把画布渲染状态作为事实上下文附带（AI 不再对渲染态盲飞）。 */
export function renderStatusBlock(engine: FileType, check: RenderCheck | null): string {
    if (!check || check.ok === 'unknown') return ''
    return check.ok
        ? `\n\n[Canvas render status] engine=${engine} last_check=ok`
        : `\n\n[Canvas render status] engine=${engine} last_check=FAILED error=${(check.error || '').slice(0, 300)}`
}
