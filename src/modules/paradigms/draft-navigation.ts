/**
 * 起草页导航与选择解析（T4-B / P24）。
 *
 * 发送端（codesets / diagram-sets / doc-collections）统一走 `buildDraftHref`：
 * assets JSON 编码后在 ENCODED_URL_BUDGET 内就用 `?assets=` 深链；超预算则
 * `writeSelection('draft-assets', assets)` 写 sessionStorage，URL 只带
 * `?selection_key=<uuid>`。两种方式都附 `from=<发送端页路径>` 供返回。
 *
 * 接收端（draft-page）统一走 `resolveDraftSelection`：`assets` 参数优先
 * （显式 URL 比临时 storage 更可审计），其次 `selection_key` 读回 storage。
 */
import type { CanvasAssetReference } from '@/components/paradigms/canvas-model'
import { encodedUrlWithinBudget, readSelection, writeSelection } from './selection-handoff'

export type DraftHandoffError = 'empty-selection' | 'storage-unavailable'

export type BuildDraftHrefResult =
    | { ok: true; href: string; via: 'url' | 'selection-key' }
    | { ok: false; error: DraftHandoffError }

/** 逐字段校验条目是否为可信的 CanvasAssetReference（不信任 query/storage 里的任意 JSON）。 */
export function isCanvasAssetReference(item: unknown): item is CanvasAssetReference {
    if (!item || typeof item !== 'object') return false
    const candidate = item as CanvasAssetReference
    return ['codeset', 'document', 'diagram'].includes(candidate.asset_kind)
        && typeof candidate.id === 'string'
        && typeof candidate.name === 'string'
}

/** 过滤出合法资产条目；非数组输入一律返回 []。 */
export function filterCanvasAssets(value: unknown): CanvasAssetReference[] {
    if (!Array.isArray(value)) return []
    return value.filter(isCanvasAssetReference)
}

/** 解析旧版 `?assets=<encoded JSON>` 深链参数；任何解析失败都返回 []。 */
export function parseCanvasAssets(value: string | null): CanvasAssetReference[] {
    if (!value) return []
    try {
        return filterCanvasAssets(JSON.parse(value))
    } catch {
        return []
    }
}

/**
 * 构建去 `/paradigms/draft` 的 href。
 * 返回 { ok: false } 时调用方不得导航、不得清空用户已选项：
 * - 'empty-selection'：没有可发送的资产；
 * - 'storage-unavailable'：超预算但 sessionStorage 不可用或写入失败。
 */
export function buildDraftHref(assets: CanvasAssetReference[], from: string): BuildDraftHrefResult {
    if (assets.length === 0) return { ok: false, error: 'empty-selection' }
    const serialized = JSON.stringify(assets)
    const fromParam = `from=${encodeURIComponent(from)}`
    if (encodedUrlWithinBudget(serialized)) {
        return { ok: true, via: 'url', href: `/paradigms/draft?assets=${encodeURIComponent(serialized)}&${fromParam}` }
    }
    try {
        const selectionKey = writeSelection('draft-assets', assets)
        return { ok: true, via: 'selection-key', href: `/paradigms/draft?selection_key=${selectionKey}&${fromParam}` }
    } catch {
        return { ok: false, error: 'storage-unavailable' }
    }
}

export type ResolvedDraftSelection = {
    assets: CanvasAssetReference[]
    /** 携带了 selection_key 但读不回有效 payload（失效/过期/kind 不符/数据损坏）。 */
    handoffFailed: boolean
}

/**
 * 解析 draft 页 query：`assets` 优先于 `selection_key`。
 * 任何路径失败都不抛出——最坏情况是返回空 assets + handoffFailed 标记，
 * 由画布渲染可恢复的引导/错误态。
 */
export function resolveDraftSelection(params: {
    assets: string | null
    selectionKey: string | null
}): ResolvedDraftSelection {
    const urlAssets = parseCanvasAssets(params.assets)
    if (urlAssets.length > 0) return { assets: urlAssets, handoffFailed: false }

    if (params.selectionKey) {
        const payload = readSelection<unknown>(params.selectionKey, 'draft-assets')
        const storedAssets = payload ? filterCanvasAssets(payload.data) : []
        if (storedAssets.length > 0) return { assets: storedAssets, handoffFailed: false }
        return { assets: [], handoffFailed: true }
    }

    return { assets: [], handoffFailed: false }
}
