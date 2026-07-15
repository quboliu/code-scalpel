'use client'

import { useSearchParams } from 'next/navigation'
import { ParadigmDraftCanvas } from '@/components/paradigms/ParadigmDraftCanvas'
import type { CanvasAssetReference } from '@/components/paradigms/canvas-model'

export function parseCanvasAssets(value: string | null): CanvasAssetReference[] {
    if (!value) return []
    try {
        const parsed: unknown = JSON.parse(value)
        if (!Array.isArray(parsed)) return []
        return parsed.filter((item): item is CanvasAssetReference => Boolean(
            item && typeof item === 'object'
            && ['codeset', 'document', 'diagram'].includes((item as CanvasAssetReference).asset_kind)
            && typeof (item as CanvasAssetReference).id === 'string'
            && typeof (item as CanvasAssetReference).name === 'string',
        ))
    } catch {
        return []
    }
}

export default function ParadigmDraftPage() {
    const searchParams = useSearchParams()
    return <ParadigmDraftCanvas assets={parseCanvasAssets(searchParams.get('assets'))} />
}
