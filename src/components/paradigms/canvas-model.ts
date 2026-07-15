import type {
    Paradigm,
    ParadigmAssetKind,
    ParadigmCreateRequest,
    ParadigmDraft,
    ParadigmDraftAssetReference,
    ParadigmTargetKind,
} from '@/lib/api'

export type CanvasAssetReference = ParadigmDraftAssetReference & {
    name: string
    description?: string
}

export function targetKindForAssets(assets: CanvasAssetReference[]): ParadigmTargetKind {
    return assets[0]?.asset_kind === 'codeset' ? 'codeset'
        : assets[0]?.asset_kind === 'diagram' ? 'diagram'
            : 'document'
}

function editableDraftFields(draft: ParadigmDraft) {
    return {
        title: draft.title,
        summary: draft.summary,
        body_markdown: draft.body_markdown,
        applicability: draft.applicability,
        ...(draft.engine === undefined ? {} : { engine: draft.engine }),
    }
}

export function serializeHandmadeCreate({
    draft,
    targetKind,
    assets,
}: {
    draft: ParadigmDraft
    targetKind: ParadigmTargetKind
    assets: CanvasAssetReference[]
}): ParadigmCreateRequest {
    return {
        ...editableDraftFields(draft),
        target_kind: targetKind,
        origin: 'user',
        asset_links: assets.map(({ asset_kind, id }) => ({ asset_kind, id, link_origin: 'manual' })),
    }
}

export function serializeFusionCreate({
    draft,
    paradigms,
    inheritedAssets,
}: {
    draft: ParadigmDraft & { source_paradigm_ids: string[] }
    paradigms: Paradigm[]
    inheritedAssets: ParadigmDraftAssetReference[]
}): ParadigmCreateRequest {
    return {
        ...editableDraftFields(draft),
        target_kind: paradigms[0].target_kind,
        origin: 'fusion',
        asset_links: inheritedAssets.map(({ asset_kind, id }) => ({ asset_kind, id, link_origin: 'fusion-inherit' })),
        source_paradigm_ids: draft.source_paradigm_ids,
    }
}

export function isConflictLine(line: string) {
    return /(?:⚠|\bconflict\b|冲突)/i.test(line)
}
