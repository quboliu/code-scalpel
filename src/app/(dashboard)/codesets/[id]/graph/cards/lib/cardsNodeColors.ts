import type { CardsSelection } from './cardsModel'

export type CardsFileCategoryKey = 'code' | 'config' | 'docs' | 'infra' | 'data' | 'domain'

export const CARDS_NODE_TYPE_COLORS = {
    container: 'var(--color-node-service)',
    package: 'var(--color-node-module)',
    file: 'var(--color-node-file)',
    symbol: 'var(--color-node-function)',
    portal: 'var(--color-node-service)',
} as const

export const CARDS_FILE_CATEGORY_COLORS: Record<CardsFileCategoryKey, string> = {
    code: 'var(--color-node-function)',
    config: 'var(--color-node-config)',
    docs: 'var(--color-node-document)',
    infra: 'var(--color-node-endpoint)',
    data: 'var(--color-node-table)',
    domain: 'var(--color-node-schema)',
}

export function cardsSymbolKindColor(kind: string | null | undefined): string {
    const normalized = normalizeKind(kind)
    if (!normalized) return CARDS_NODE_TYPE_COLORS.symbol

    if (matches(normalized, ['method', 'function', 'func', 'constructor'])) return 'var(--color-node-function)'
    if (matches(normalized, ['class', 'struct', 'interface', 'trait', 'impl'])) return 'var(--color-node-class)'
    if (matches(normalized, ['module', 'package', 'namespace'])) return 'var(--color-node-module)'
    if (matches(normalized, ['enum', 'type', 'schema', 'typedef', 'alias'])) return 'var(--color-node-schema)'
    if (matches(normalized, ['const', 'constant', 'var', 'variable', 'field', 'property'])) return 'var(--color-node-resource)'
    if (matches(normalized, ['service', 'component', 'provider'])) return 'var(--color-node-service)'
    if (matches(normalized, ['endpoint', 'route', 'handler', 'controller'])) return 'var(--color-node-endpoint)'
    if (matches(normalized, ['pipeline', 'job', 'worker', 'task'])) return 'var(--color-node-pipeline)'

    return CARDS_NODE_TYPE_COLORS.symbol
}

export function cardsIdentityAccent(selection: CardsSelection): string {
    if (selection.kind === 'layer') return selection.layer.color
    if (selection.kind === 'package') return selection.pkg.color
    if (selection.kind === 'file') return selection.file.color
    return cardsSymbolKindColor(selection.symbol.kind)
}

function normalizeKind(kind: string | null | undefined): string {
    return (kind ?? '').trim().toLowerCase().replace(/[_\s-]+/g, '')
}

function matches(value: string, candidates: string[]): boolean {
    return candidates.some((candidate) => value.includes(candidate))
}
