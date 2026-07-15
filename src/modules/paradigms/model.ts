import type { Paradigm } from '@/lib/api'

export type ParadigmShelfItem = {
    paradigm: Paradigm
    linkCount: number
    currentVersionNo: number
}

export function shortAssetId(id: string): string {
    return id.length > 12 ? `${id.slice(0, 8)}…` : id
}

export function safeMarkdownFileName(title: string): string {
    const normalized = title
        .trim()
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
        .replace(/\s+/g, ' ')
        .slice(0, 100)
    return `${normalized || 'paradigm'}.md`
}
