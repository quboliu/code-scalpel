/**
 * Selection handoff：跨页选择交接（P24/P25）。
 *
 * 当 URL 参数（如 `?assets=` / `?ids=`）编码后超出 ENCODED_URL_BUDGET 时，
 * 发送端把选择数据写入 sessionStorage，只在 URL 上携带 `?selection_key=<uuid>`；
 * 接收端用 UUID 读回完整数据。TTL 30 分钟惰性过期；正常读取不删除，刷新可恢复。
 */

export const ENCODED_URL_BUDGET = 6000
export const SELECTION_TTL_MS = 30 * 60 * 1000
export const SELECTION_STORAGE_PREFIX = 'cs-paradigm-selection/v1/'

export type SelectionHandoffKind = 'draft-assets' | 'fusion-ids'

export type SelectionHandoffPayload<T = unknown> = {
    kind: SelectionHandoffKind
    data: T
    createdAt: number
}

const SELECTION_KINDS: readonly SelectionHandoffKind[] = ['draft-assets', 'fusion-ids']

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function getSessionStorage(): Storage | null {
    if (typeof window === 'undefined') return null
    try {
        return window.sessionStorage ?? null
    } catch {
        return null
    }
}

/**
 * 写入选择数据，返回 UUID（供 URL `?selection_key=<uuid>` 使用）。
 * 无 sessionStorage（SSR 等）时抛出可预期错误。
 */
export function writeSelection<T>(kind: SelectionHandoffKind, data: T): string {
    const store = getSessionStorage()
    if (!store) {
        throw new Error('selection handoff storage is unavailable')
    }
    const uuid = crypto.randomUUID()
    const payload: SelectionHandoffPayload<T> = { kind, data, createdAt: Date.now() }
    store.setItem(`${SELECTION_STORAGE_PREFIX}${uuid}`, JSON.stringify(payload))
    return uuid
}

/**
 * 按 UUID 读回选择数据。
 *
 * 只接受裸 UUID；拒绝带前缀的完整 storage key、路径、任意字符串、空值。
 * 绝不枚举整个 sessionStorage。JSON 解析失败、kind 不合法、createdAt 非数字、
 * 过期、expectedKind 不匹配都返回 null；过期时惰性删除该 key，正常读取不删除。
 */
export function readSelection<T = unknown>(
    selectionKey: string | null | undefined,
    expectedKind?: SelectionHandoffKind,
): SelectionHandoffPayload<T> | null {
    if (!selectionKey || !UUID_PATTERN.test(selectionKey)) return null
    const store = getSessionStorage()
    if (!store) return null

    const storageKey = `${SELECTION_STORAGE_PREFIX}${selectionKey}`
    const raw = store.getItem(storageKey)
    if (raw === null) return null

    let parsed: unknown
    try {
        parsed = JSON.parse(raw)
    } catch {
        return null
    }
    if (!parsed || typeof parsed !== 'object') return null

    const record = parsed as Record<string, unknown>
    if (!SELECTION_KINDS.includes(record.kind as SelectionHandoffKind)) return null
    if (typeof record.createdAt !== 'number' || !Number.isFinite(record.createdAt)) return null

    if (Date.now() - record.createdAt > SELECTION_TTL_MS) {
        store.removeItem(storageKey)
        return null
    }
    if (expectedKind !== undefined && record.kind !== expectedKind) return null

    return parsed as SelectionHandoffPayload<T>
}

/** 判断值经 URL 编码后是否仍在深链预算内。 */
export function encodedUrlWithinBudget(value: string): boolean {
    return encodeURIComponent(value).length <= ENCODED_URL_BUDGET
}
