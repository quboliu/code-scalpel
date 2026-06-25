import type { CardsGraphModel, CardsNodeKind } from './cardsModel'
import type { CardsLocale } from './locales'
import type { CardsComplexity, CardsEdgeCategory, CardsFilterState } from './cardsViewTypes'
import { allEdgeCategories } from './cardsVisibleGraph'

export type CardsFilterGroupKey = 'nodeKinds' | 'complexities' | 'layers' | 'edgeCategories'

export type CardsFilterGroupSummary = {
    key: CardsFilterGroupKey
    active: number
    total: number
    filtered: boolean
}

export type CardsFilterSummary = {
    activeGroupCount: number
    groups: CardsFilterGroupSummary[]
    label: string
}

export function buildCardsFilterSummary(filters: CardsFilterState, model: CardsGraphModel, locale: CardsLocale): CardsFilterSummary {
    const groups: CardsFilterGroupSummary[] = [
        recordGroupSummary('nodeKinds', filters.nodeKinds),
        recordGroupSummary('complexities', filters.complexities),
        {
            key: 'layers',
            active: filters.layerIds.size === 0 ? model.layers.length : filters.layerIds.size,
            total: model.layers.length,
            filtered: filters.layerIds.size > 0,
        },
        recordGroupSummary('edgeCategories', filters.edgeCategories),
    ]
    const filteredGroups = groups.filter((group) => group.filtered)
    return {
        activeGroupCount: filteredGroups.length,
        groups,
        label: filteredGroups.length === 0
            ? locale.filterPanel.summaryAll
            : formatSummaryLabel(filteredGroups, locale),
    }
}

export function enableAllCardsFilterGroup(filters: CardsFilterState, group: CardsFilterGroupKey): CardsFilterState {
    if (group === 'nodeKinds') {
        return {
            ...filters,
            nodeKinds: mapRecordValues(filters.nodeKinds, true) as Record<CardsNodeKind, boolean>,
        }
    }
    if (group === 'complexities') {
        return {
            ...filters,
            complexities: mapRecordValues(filters.complexities, true) as Record<CardsComplexity, boolean>,
        }
    }
    if (group === 'layers') {
        return {
            ...filters,
            layerIds: new Set<string>(),
        }
    }
    return {
        ...filters,
        edgeCategories: Object.fromEntries(allEdgeCategories().map((category) => [category, true])) as Record<CardsEdgeCategory, boolean>,
    }
}

export function isCardsFilterGroupFullyEnabled(filters: CardsFilterState, model: CardsGraphModel, group: CardsFilterGroupKey): boolean {
    if (group === 'nodeKinds') return Object.values(filters.nodeKinds).every(Boolean)
    if (group === 'complexities') return Object.values(filters.complexities).every(Boolean)
    if (group === 'layers') return filters.layerIds.size === 0
    return allEdgeCategories().every((category) => filters.edgeCategories[category])
}

function recordGroupSummary<T extends string>(key: CardsFilterGroupKey, record: Record<T, boolean>): CardsFilterGroupSummary {
    const values = Object.values(record)
    const active = values.filter(Boolean).length
    return {
        key,
        active,
        total: values.length,
        filtered: active !== values.length,
    }
}

function mapRecordValues<T extends string>(record: Record<T, boolean>, value: boolean): Record<T, boolean> {
    return Object.fromEntries(Object.keys(record).map((key) => [key, value])) as Record<T, boolean>
}

function formatSummaryLabel(groups: CardsFilterGroupSummary[], locale: CardsLocale): string {
    return groups
        .map((group) => {
            const label = locale.filterPanel.groupLabels[group.key]
            const count = locale.filterPanel.summaryCount
                .replace('{active}', String(group.active))
                .replace('{total}', String(group.total))
            return `${label} ${count}`
        })
        .join(locale.common.listSeparator)
}
