import type { DocumentItem } from '@/lib/api'
import type { Locale } from '@/lib/i18n'

export type FeedEntry = { kind: 'doc'; key: string; doc: DocumentItem; updatedAt: string; pinned: boolean }
export type DocSortKey = 'updated' | 'created' | 'name_asc' | 'words'
export type DocSource = 'all' | 'builtin' | 'codeset'
export type DocVisibility = 'public' | 'private'

export const PAGE_SIZE = 15
export const TAG_NOISE = new Set(
    ['mindcache', 'mindcache-import', 'clippings', '"clippings', 'wucai', 'obweb', 'weread', '公众号导出', '星标', '有图长文', 'readwise', 'pocket'].map((tag) => tag.toLowerCase()),
)
const TAG_PALETTE: { bg: string; fg: string }[] = [
    { bg: '#eff6ff', fg: '#1e40af' },
    { bg: '#ecfdf5', fg: '#065f46' },
    { bg: '#f5f3ff', fg: '#5b21b6' },
    { bg: '#fff7ed', fg: '#9a3412' },
    { bg: '#ecfeff', fg: '#155e75' },
    { bg: '#f3f4f6', fg: '#4b5563' },
]

export function articleTagColor(name: string): { bg: string; fg: string } {
    let hash = 0
    for (let index = 0; index < name.length; index++) hash = (hash * 31 + name.charCodeAt(index)) >>> 0
    return TAG_PALETTE[hash % TAG_PALETTE.length]
}

export function isProfileCardName(name: string): boolean {
    return name === 'profile-card.md' || name === 'profile-card.en.md'
}

export function countModules(doc: DocumentItem): number {
    const att = doc.attachments || {}
    return ['structure', 'format', 'reasoning'].filter(
        (k) => typeof att[k] === 'string' && (att[k] as string).trim().length > 0,
    ).length
}

export function compactNumber(value: number) {
    if (!Number.isFinite(value)) return '0'
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}m`
    if (value >= 10_000) return `${Math.round(value / 1000)}k`
    if (value >= 1000) return `${(value / 1000).toFixed(1)}k`
    return String(value)
}

export function emptyMessage({ locale, search, activeTags, source }: { locale: Locale; search: string; activeTags: Set<string>; source: DocSource }) {
    if (search.trim()) {
        return locale === 'zh'
            ? `没有匹配「${search.trim()}」的文档。`
            : `No documents match "${search.trim()}".`
    }
    if (source === 'codeset') {
        return locale === 'zh' ? '没有已发布到文档库的 Codeset 笔记。' : 'No published codeset notes in this library.'
    }
    if (activeTags.size > 0) {
        return locale === 'zh' ? '没有含已选标签的文档。' : 'No documents with selected tags.'
    }
    return locale === 'zh' ? '这个文档集还没有文章。' : 'This collection has no articles yet.'
}
