import { useCallback, useEffect, useMemo, useState } from 'react'

import type { CardsLayer, CardsNodeKind, CardsPackage, CardsSelection } from '../../lib/cardsModel'
import type { CardsLocale } from '../../lib/locales'
import { normalizeSourcePath } from '../../lib/cardsViewUtils'

export interface CardsTrailItem {
    nodeId: string
    kind: CardsNodeKind | 'layer'
    label: string
    detail: string
    accent: string
    visitedAt: number
}

const TRAIL_LIMIT = 30

export function useCardsReadingTrail({
    selection,
    activeLayer,
    activePackage,
    locale,
}: {
    selection: CardsSelection | null
    activeLayer: CardsLayer | null
    activePackage: CardsPackage | null
    locale: CardsLocale
}) {
    const currentItem = useMemo(() => {
        if (selection) return trailItemFromSelection(selection, locale)
        if (activePackage) return trailItemFromPackage(activePackage, locale)
        if (activeLayer) return trailItemFromLayer(activeLayer, locale)
        return null
    }, [activeLayer, activePackage, locale, selection])
    const [items, setItems] = useState<CardsTrailItem[]>([])

    useEffect(() => {
        if (!currentItem) return
        setItems((current) => [
            { ...currentItem, visitedAt: Date.now() },
            ...current.filter((existing) => existing.nodeId !== currentItem.nodeId),
        ].slice(0, TRAIL_LIMIT))
    }, [currentItem])

    const clearTrail = useCallback(() => setItems([]), [])

    return {
        trailItems: items,
        clearTrail,
    }
}

function trailItemFromSelection(selection: CardsSelection, locale: CardsLocale): CardsTrailItem {
    if (selection.kind === 'layer') return trailItemFromLayer(selection.layer, locale)
    if (selection.kind === 'package') return trailItemFromPackage(selection.pkg, locale)
    if (selection.kind === 'file') {
        const file = selection.file
        return {
            nodeId: selection.nodeId,
            kind: 'file',
            label: file.name,
            detail: normalizeSourcePath(file.id),
            accent: file.color,
            visitedAt: Date.now(),
        }
    }
    const symbol = selection.symbol
    return {
        nodeId: selection.nodeId,
        kind: 'symbol',
        label: symbol.name,
        detail: `${symbol.kind} · ${normalizeSourcePath(symbol.fileId)}`,
        accent: selection.file?.color ?? selection.pkg?.color ?? '#d4a574',
        visitedAt: Date.now(),
    }
}

function trailItemFromLayer(layer: CardsLayer, locale: CardsLocale): CardsTrailItem {
    return {
        nodeId: layer.nodeId,
        kind: 'layer',
        label: layer.title,
        detail: `${layer.packageCount} ${locale.common.packages} · ${layer.fileCount} ${locale.common.files}`,
        accent: layer.color,
        visitedAt: Date.now(),
    }
}

function trailItemFromPackage(pkg: CardsPackage, locale: CardsLocale): CardsTrailItem {
    return {
        nodeId: pkg.nodeId,
        kind: 'package',
        label: pkg.title,
        detail: `${pkg.files.length} ${locale.common.files} · ${pkg.files.reduce((sum, file) => sum + file.symbolCount, 0)} ${locale.common.symbols}`,
        accent: pkg.color,
        visitedAt: Date.now(),
    }
}
