import { api, type ParadigmAssetLink } from '@/lib/api'

import { paradigmAssetHref, shortAssetId } from './paradigm-ui'

export type LinkedAsset = {
    link: ParadigmAssetLink
    title: string
    href: string
}

/**
 * 详情页反链面板与空间卡展开区共用；与 react-query key
 * ['paradigms', 'links', paradigmId] 一一对应，保证跨页缓存形状一致。
 */
export async function fetchLinkedAssets(paradigmId: string) {
    const response = await api.paradigms.listLinks(paradigmId)
    const assets = await Promise.all(response.links.map(hydrateLinkedAsset))
    return { ...response, assets }
}

export async function hydrateLinkedAsset(link: ParadigmAssetLink): Promise<LinkedAsset> {
    let title = shortAssetId(link.asset_id)
    try {
        switch (link.asset_kind) {
            case 'codeset': {
                const project = await api.projects.get(link.asset_id)
                title = project.name || title
                break
            }
            case 'document': {
                const document = await api.documents.get(link.asset_id)
                title = document.title || title
                break
            }
            case 'diagram': {
                const diagram = await api.diagramSets.get(link.asset_id)
                title = diagram.name || title
                break
            }
        }
    } catch {
        // 反链本身仍可导航；资产标题水合失败时诚实退化为短 ID。
    }

    return {
        link,
        title,
        href: paradigmAssetHref(link.asset_kind, link.asset_id),
    }
}
