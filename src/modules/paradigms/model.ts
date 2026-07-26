import { api, type Paradigm } from '@/lib/api'
import { currentParadigmVersionNo, shortAssetId } from '@/components/paradigms/paradigm-ui'

import { mapWithConcurrency } from './map-with-concurrency'

export { shortAssetId }

export type ParadigmShelfItem = {
    paradigm: Paradigm
    linkCount: number
    currentVersionNo: number
}

/** 货架页与范式空间页共用的卡片水合：绑定数 + 当前版本号。 */
export async function hydrateShelfItem(paradigm: Paradigm): Promise<ParadigmShelfItem> {
    const [versionResponse, linkResponse] = await Promise.all([
        api.paradigms.listVersions(paradigm.id),
        api.paradigms.listLinks(paradigm.id),
    ])

    return {
        paradigm,
        linkCount: linkResponse.total,
        currentVersionNo: currentParadigmVersionNo(paradigm, versionResponse.versions),
    }
}

/* ------------------------------------------------------------------ */
/* T8-I / P19 #1：货架列表渐进水合（消除 N+1 首屏阻塞）                 */
/* ------------------------------------------------------------------ */

/** 元数据水合状态：pending=请求中；ready=至少一路成功；failed=两路均失败。 */
export type ShelfMetaState = 'pending' | 'ready' | 'failed'

/**
 * 货架列表卡模型。`linkCount` / `currentVersionNo` 未知时保持 `undefined`——
 * 未水合或水合失败都不得捏造成 0 / v0（卡面对未知字段诚实缺省）。
 */
export type ParadigmShelfListItem = {
    paradigm: Paradigm
    linkCount?: number
    currentVersionNo?: number
    metaState: ShelfMetaState
}

/** 单卡元数据水合的并发上限（小常量，避免列表大时请求风暴）。 */
export const SHELF_META_CONCURRENCY = 4

/** 列表响应到达即可渲染的安全初始卡：元数据未知，绝不含伪造值。 */
export function baseShelfListItem(paradigm: Paradigm): ParadigmShelfListItem {
    return { paradigm, metaState: 'pending' }
}

export type ShelfMetaPatch = Pick<ParadigmShelfListItem, 'linkCount' | 'currentVersionNo' | 'metaState'>

/**
 * 单卡元数据：版本与绑定两路独立结算，允许一路成功一路失败的局部已知状态；
 * 仅当两路都失败时标记 `failed`（此时两个字段都保持未知，不显示 0/v0）。
 */
export async function fetchShelfItemMeta(paradigm: Paradigm): Promise<ShelfMetaPatch> {
    const [versionResult, linkResult] = await Promise.allSettled([
        api.paradigms.listVersions(paradigm.id),
        api.paradigms.listLinks(paradigm.id),
    ])

    const patch: ShelfMetaPatch = { metaState: 'ready' }
    if (versionResult.status === 'fulfilled') {
        patch.currentVersionNo = currentParadigmVersionNo(paradigm, versionResult.value.versions)
    }
    if (linkResult.status === 'fulfilled') {
        patch.linkCount = linkResult.value.total
    }
    if (versionResult.status === 'rejected' && linkResult.status === 'rejected') {
        patch.metaState = 'failed'
    }
    return patch
}

/**
 * 渐进水合编排：mapWithConcurrency 有界并发，单卡完成即经 `onPatch` 回调写入，
 * 不等全量；单卡失败只影响该卡。返回的 Promise 在所有卡 settle 后兑现（供测试等待）。
 * 调用方负责竞争安全（旧批次回调须丢弃），本函数不感知组件生命周期。
 */
export function hydrateShelfListItems(
    paradigms: readonly Paradigm[],
    onPatch: (paradigmId: string, patch: ShelfMetaPatch) => void,
    concurrency = SHELF_META_CONCURRENCY,
): Promise<void> {
    return mapWithConcurrency(
        paradigms,
        async (paradigm) => {
            const patch = await fetchShelfItemMeta(paradigm).catch((): ShelfMetaPatch => ({ metaState: 'failed' }))
            onPatch(paradigm.id, patch)
        },
        concurrency,
    ).then(() => undefined)
}

/* ------------------------------------------------------------------ */
/* T8-I / P19 #4/#5：客户端搜索与排序（纯函数，可单测）                 */
/* ------------------------------------------------------------------ */

export type ParadigmShelfSort = 'updated' | 'title' | 'links'

export const PARADIGM_SHELF_SORTS: readonly ParadigmShelfSort[] = ['updated', 'title', 'links']
export const DEFAULT_SHELF_SORT: ParadigmShelfSort = 'updated'

/**
 * 解析 `?sort=`：缺省/非法/显式默认的判定与内存回退分离。
 * `dirty: true` 表示 URL 需要幂等清理（非法值或显式写入默认值 updated）。
 */
export function parseShelfSortParam(raw: string | null): { sort: ParadigmShelfSort; dirty: boolean } {
    if (raw === null) return { sort: DEFAULT_SHELF_SORT, dirty: false }
    if ((PARADIGM_SHELF_SORTS as readonly string[]).includes(raw) && raw !== DEFAULT_SHELF_SORT) {
        return { sort: raw as ParadigmShelfSort, dirty: false }
    }
    return { sort: DEFAULT_SHELF_SORT, dirty: true }
}

/** 标题/摘要的客户端包含匹配：大小写不敏感的普通字符串语义（locale 安全）。 */
export function filterShelfItemsByQuery<T extends { paradigm: Paradigm }>(
    items: readonly T[],
    query: string,
): T[] {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return [...items]
    return items.filter((item) => {
        if (item.paradigm.title.toLowerCase().includes(normalized)) return true
        return (item.paradigm.summary ?? '').toLowerCase().includes(normalized)
    })
}

type ShelfSortableItem = { paradigm: Paradigm; linkCount?: number }

function updatedAtDesc(a: ShelfSortableItem, b: ShelfSortableItem): number {
    return new Date(b.paradigm.updated_at).getTime() - new Date(a.paradigm.updated_at).getTime()
}

/**
 * 货架排序。所有分支在同值时返回 0，依赖 Array.prototype.sort 的稳定性回退到输入序：
 * - `updated`：updated_at 降序；
 * - `title`：locale-aware 比较；
 * - `links`：已知 linkCount 降序优先，未知元数据（未水合/失败）保持原相对顺序垫底——
 *   绝不把未知捏造成 0 参与比较。
 */
export function sortShelfItems<T extends ShelfSortableItem>(
    items: readonly T[],
    sort: ParadigmShelfSort,
    locale: string,
): T[] {
    const sorted = [...items]
    switch (sort) {
        case 'title':
            sorted.sort((a, b) => a.paradigm.title.localeCompare(b.paradigm.title, locale))
            break
        case 'links':
            sorted.sort((a, b) => {
                const aCount = a.linkCount
                const bCount = b.linkCount
                if (aCount != null && bCount != null) return bCount - aCount
                if (aCount != null) return -1
                if (bCount != null) return 1
                return 0
            })
            break
        case 'updated':
        default:
            sorted.sort(updatedAtDesc)
            break
    }
    return sorted
}

export function safeMarkdownFileName(title: string): string {
    const normalized = title
        .trim()
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
        .replace(/\s+/g, ' ')
        .slice(0, 100)
    return `${normalized || 'paradigm'}.md`
}
