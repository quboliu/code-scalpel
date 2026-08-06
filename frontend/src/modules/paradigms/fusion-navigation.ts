/**
 * Fusion navigation：融合页（/paradigms/fuse）的选择交接与来源解析（P25）。
 *
 * 与 draft-navigation 同一套双通道模式：
 * - 短选择直接走 `?ids=<comma-encoded>` 深链，可审计、可分享；
 * - 超预算时写 sessionStorage（kind=`fusion-ids`），URL 只带 `?selection_key=<uuid>`；
 * - storage 不可用时 fail-closed：返回错误结果，调用方不得导航、不得清空选择。
 *
 * 另含 `partitionFusionSources`：把 mapWithConcurrency 的 settled 结果拆成
 * 成功源范式与失败项（保留原 id + 安全错误文本），供融合页部分失败展示。
 */

import type { Paradigm } from '@/lib/api'

import type { MapWithConcurrencyResult } from './map-with-concurrency'
import { encodedUrlWithinBudget, readSelection, writeSelection } from './selection-handoff'

export const FUSION_PAGE_PATH = '/paradigms/fuse'

export type FusionSourceError = {
    id: string
    message: string
}

export type BuildFusionHrefResult =
    | { ok: true; href: string; via: 'url' | 'selection-key' }
    | { ok: false; error: 'empty-selection' | 'storage-unavailable' }

export type ResolveFusionSelectionResult = {
    ids: string[]
    handoffFailed: boolean
}

/** 数组通道的 id 归一化：只收非空 string，trim、去重、保持顺序。 */
function normalizeIds(values: unknown): string[] {
    if (!Array.isArray(values)) return []
    const seen = new Set<string>()
    const ids: string[] = []
    for (const value of values) {
        if (typeof value !== 'string') continue
        const id = value.trim()
        if (!id || seen.has(id)) continue
        seen.add(id)
        ids.push(id)
    }
    return ids
}

/** 解析 `?ids=` 逗号分隔参数：取非空 string，trim、去重、保持顺序。 */
export function parseFusionIds(value: string | null): string[] {
    if (!value) return []
    return normalizeIds(value.split(','))
}

/**
 * 构建融合页跳转目标。
 *
 * - 有效 id 少于 2 个 → `empty-selection`（fail-closed，不产生任何 URL/storage 副作用）。
 * - ids payload 在 URL 预算内 → `?ids=...&from=...`，完全不触碰 sessionStorage。
 * - 超预算 → `writeSelection('fusion-ids', ids)`，改走 `?selection_key=<uuid>&from=...`。
 * - storage 写入抛错 → `storage-unavailable`，结果不携带 href。
 */
export function buildFusionHref(ids: string[], from: string): BuildFusionHrefResult {
    const valid = normalizeIds(ids)
    if (valid.length < 2) {
        return { ok: false, error: 'empty-selection' }
    }

    const joined = valid.join(',')
    if (encodedUrlWithinBudget(joined)) {
        return {
            ok: true,
            via: 'url',
            href: `${FUSION_PAGE_PATH}?ids=${encodeURIComponent(joined)}&from=${encodeURIComponent(from)}`,
        }
    }

    try {
        const selectionKey = writeSelection('fusion-ids', valid)
        return {
            ok: true,
            via: 'selection-key',
            href: `${FUSION_PAGE_PATH}?selection_key=${encodeURIComponent(selectionKey)}&from=${encodeURIComponent(from)}`,
        }
    } catch {
        return { ok: false, error: 'storage-unavailable' }
    }
}

/**
 * 融合页选择解析。`ids` 参数优先于 `selection_key`（显式 URL 比临时 storage 更可审计）。
 *
 * selection_key 非裸 UUID、不存在、过期、kind 不匹配、payload 非 string 数组
 * 或过滤后无任何可用 id —— 一律落为 `handoffFailed: true`，可恢复、不抛出。
 * 两个通道都不存在时返回空选择且 `handoffFailed: false`（纯空态，不算交接失败）。
 */
export function resolveFusionSelection({
    ids,
    selectionKey,
}: {
    ids: string | null
    selectionKey: string | null
}): ResolveFusionSelectionResult {
    const fromUrl = parseFusionIds(ids)
    if (fromUrl.length > 0) {
        return { ids: fromUrl, handoffFailed: false }
    }

    if (selectionKey) {
        const payload = readSelection<unknown>(selectionKey, 'fusion-ids')
        if (!payload) return { ids: [], handoffFailed: true }
        const stored = normalizeIds(payload.data)
        if (stored.length === 0) return { ids: [], handoffFailed: true }
        return { ids: stored, handoffFailed: false }
    }

    return { ids: [], handoffFailed: false }
}

/** 把单项失败原因收敛成可安全渲染的文本；非 Error/非 string 落为空串，由 UI 补通用文案。 */
export function toSourceErrorMessage(reason: unknown): string {
    if (reason instanceof Error) return reason.message
    if (typeof reason === 'string') return reason
    return ''
}

/**
 * 拆分 mapWithConcurrency 的 settled 结果：fulfilled 保留为源范式（顺序与输入一致），
 * rejected 保留原 id 与安全错误文本，供 `role="alert"` 部分失败列表渲染。
 */
export function partitionFusionSources(
    ids: readonly string[],
    results: ReadonlyArray<MapWithConcurrencyResult<Paradigm>>,
): { paradigms: Paradigm[]; sourceErrors: FusionSourceError[] } {
    const paradigms: Paradigm[] = []
    const sourceErrors: FusionSourceError[] = []
    results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
            paradigms.push(result.value)
        } else {
            sourceErrors.push({ id: ids[index] ?? '', message: toSourceErrorMessage(result.reason) })
        }
    })
    return { paradigms, sourceErrors }
}
