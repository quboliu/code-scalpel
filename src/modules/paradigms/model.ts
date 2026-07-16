import { api, type Paradigm } from '@/lib/api'
import { currentParadigmVersionNo, shortAssetId } from '@/components/paradigms/paradigm-ui'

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

export function safeMarkdownFileName(title: string): string {
    const normalized = title
        .trim()
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-')
        .replace(/\s+/g, ' ')
        .slice(0, 100)
    return `${normalized || 'paradigm'}.md`
}
