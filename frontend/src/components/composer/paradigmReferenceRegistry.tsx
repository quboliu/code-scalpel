'use client'

import { Package, Sparkles } from 'lucide-react'
import {
    fetchParadigmAssetCandidates,
    fetchParadigmCandidates,
} from './candidateCatalog'
import type {
    ReferenceBrowserConfig,
    ReferenceKindConfig,
} from './types'

export type ParadigmReferenceRegistryOptions = {
    labels: {
        paradigmKind: string
        assetKind: string
        paradigmSection: string
        assetSection: string
        paradigmBrowseTab: string
        assetBrowseTab: string
    }
    /** i18n caller 例如 `(count) => t('...', { count })`。 */
    formatAssetSubtitle: (count: number) => string
}

export type ParadigmReferenceRegistryExtension = {
    referenceKinds: ReferenceKindConfig[]
    referenceBrowser: ReferenceBrowserConfig
}

const iconClassName = 'h-3.5 w-3.5 text-muted-foreground'

/** 为 doc / draw surface 构建同一份 S4b 双链候选与发现面配置。 */
export function buildParadigmReferenceRegistry(
    options: ParadigmReferenceRegistryOptions,
): ParadigmReferenceRegistryExtension {
    const paradigm: ReferenceKindConfig = {
        kind: 'paradigm',
        label: options.labels.paradigmKind,
        icon: <Sparkles className={iconClassName} />,
        section: {
            key: 'bilink-paradigms',
            label: options.labels.paradigmSection,
        },
        browseLabel: options.labels.paradigmBrowseTab,
        fetch: fetchParadigmCandidates,
    }
    const asset: ReferenceKindConfig = {
        kind: 'asset',
        label: options.labels.assetKind,
        icon: <Package className={iconClassName} />,
        section: {
            key: 'bilink-assets',
            label: options.labels.assetSection,
        },
        browseLabel: options.labels.assetBrowseTab,
        formatReferenceSubtitle: (reference) =>
            reference.kind === 'asset'
                ? options.formatAssetSubtitle(reference.paradigmCount)
                : undefined,
        fetch: fetchParadigmAssetCandidates,
    }
    const referenceKinds = [paradigm, asset]
    return {
        referenceKinds,
        referenceBrowser: { referenceKinds },
    }
}
