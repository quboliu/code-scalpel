import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { AnalysisEntity } from '@/lib/api'
import {
    Box, Braces, CircleDot, Variable, Code2, Hash, Shield,
    ChevronRight, ChevronDown, Loader2, Search,
} from 'lucide-react'

interface SymbolOutlineProps {
    projectId: string
    filePath: string | null
    locale: string
    onGoToLine: (line: number) => void
    onFindReferences?: (entityId: string, entityName: string, entityKind: string) => void
}

/* ─── Kind → icon / color mapping ───────────────────────────── */

const kindConfig: Record<string, { icon: React.ElementType; color: string }> = {
    Function:  { icon: Box, color: '#b180d7' },
    Method:    { icon: Box, color: '#b180d7' },
    Type:      { icon: Braces, color: '#4fc1ff' },
    Struct:    { icon: Braces, color: '#4fc1ff' },
    Interface: { icon: CircleDot, color: '#4ec9b0' },
    Variable:  { icon: Variable, color: '#e2c08d' },
    Constant:  { icon: Hash, color: '#e2c08d' },
    Field:     { icon: Variable, color: '#9cdcfe' },
    Package:   { icon: Shield, color: '#c586c0' },
}

const defaultKindConfig = { icon: Code2, color: '#858585' }

function getKindConfig(kind: string) {
    return kindConfig[kind] || defaultKindConfig
}

/* ─── Group label i18n ──────────────────────────────────────── */

const groupLabels: Record<string, { en: string; zh: string }> = {
    Function:  { en: 'Functions', zh: '函数' },
    Method:    { en: 'Methods', zh: '方法' },
    Type:      { en: 'Types', zh: '类型' },
    Struct:    { en: 'Structs', zh: '结构体' },
    Interface: { en: 'Interfaces', zh: '接口' },
    Variable:  { en: 'Variables', zh: '变量' },
    Constant:  { en: 'Constants', zh: '常量' },
    Field:     { en: 'Fields', zh: '字段' },
    Package:   { en: 'Packages', zh: '包' },
}

function getGroupLabel(kind: string, locale: string): string {
    const labels = groupLabels[kind]
    if (labels) return locale === 'zh' ? labels.zh : labels.en
    return kind
}

/* ─── Group symbols by kind ─────────────────────────────────── */

const kindOrder = ['Package', 'Interface', 'Type', 'Struct', 'Function', 'Method', 'Variable', 'Constant', 'Field']

interface SymbolGroup {
    kind: string
    entities: AnalysisEntity[]
}

function groupByKind(entities: AnalysisEntity[]): SymbolGroup[] {
    const map: Record<string, AnalysisEntity[]> = {}
    for (const e of entities) {
        const kind = e.kind || 'Unknown'
        if (!map[kind]) map[kind] = []
        map[kind].push(e)
    }
    // Sort groups by predefined order, then remaining
    const result: SymbolGroup[] = []
    for (const k of kindOrder) {
        if (map[k]) {
            result.push({ kind: k, entities: map[k] })
            delete map[k]
        }
    }
    // Remaining kinds
    for (const k of Object.keys(map)) {
        result.push({ kind: k, entities: map[k] })
    }
    return result
}

/* ─── Symbol Item ───────────────────────────────────────────── */

const SymbolItem = React.memo(function SymbolItem({
    entity,
    onGoToLine,
    onFindReferences,
}: {
    entity: AnalysisEntity
    onGoToLine: (line: number) => void
    onFindReferences?: (entityId: string, entityName: string, entityKind: string) => void
}) {
    const cfg = getKindConfig(entity.kind)
    const Icon = cfg.icon

    return (
        <div className="flex w-full items-center hover:bg-[var(--fb-bg-hover)] transition-colors group">
            <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1 text-left text-[12px]"
                onClick={() => entity.start_line && onGoToLine(entity.start_line)}
                title={entity.signature || entity.qualified_name || entity.name}
            >
                <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: cfg.color }} strokeWidth={1.5} />
                <span className="truncate text-[var(--fb-text)]">
                    {entity.name}
                </span>
                {entity.exported && (
                    <span className="shrink-0 text-[10px] text-[#4ec9b0] opacity-60">pub</span>
                )}
                {entity.start_line && (
                    <span className="ml-auto shrink-0 text-[10px] text-[var(--fb-text-muted)] opacity-0 group-hover:opacity-100">
                        :{entity.start_line}
                    </span>
                )}
            </button>
            {onFindReferences && (
                <button
                    type="button"
                    className="mr-2 flex h-4 w-4 shrink-0 items-center justify-center rounded opacity-0 hover:bg-[var(--fb-bg-input)] group-hover:opacity-100 text-[var(--fb-text-muted)] hover:text-[var(--fb-text)]"
                    onClick={(e) => { e.stopPropagation(); onFindReferences(entity.id, entity.name, entity.kind) }}
                    title={`Find References: ${entity.name}`}
                >
                    <Search className="h-3 w-3" />
                </button>
            )}
        </div>
    )
})

/* ─── Symbol Group ──────────────────────────────────────────── */

const SymbolGroupView = React.memo(function SymbolGroupView({
    kind,
    entities,
    locale,
    onGoToLine,
    onFindReferences,
}: {
    kind: string
    entities: AnalysisEntity[]
    locale: string
    onGoToLine: (line: number) => void
    onFindReferences?: (entityId: string, entityName: string, entityKind: string) => void
}) {
    const [collapsed, setCollapsed] = React.useState(false)
    const cfg = getKindConfig(kind)

    return (
        <div className="mb-1">
            <button
                type="button"
                className="flex w-full items-center gap-1.5 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--fb-text-heading)] hover:bg-[var(--fb-bg-hover)]"
                onClick={() => setCollapsed(c => !c)}
            >
                {collapsed
                    ? <ChevronRight className="h-3 w-3 shrink-0" />
                    : <ChevronDown className="h-3 w-3 shrink-0" />
                }
                <span style={{ color: cfg.color }}>{getGroupLabel(kind, locale)}</span>
                <span className="ml-auto text-[10px] font-normal text-[var(--fb-text-muted)]">{entities.length}</span>
            </button>
            {!collapsed && entities.map(e => (
                <SymbolItem key={e.id} entity={e} onGoToLine={onGoToLine} onFindReferences={onFindReferences} />
            ))}
        </div>
    )
})

/* ─── Symbol Outline ────────────────────────────────────────── */

export const SymbolOutline = React.memo(function SymbolOutline({
    projectId,
    filePath,
    locale,
    onGoToLine,
    onFindReferences,
}: SymbolOutlineProps) {
    const { data: declarations, isLoading, error } = useQuery({
        queryKey: ['file-declarations', projectId, filePath],
        queryFn: () => api.graph.analysis.fileDeclarations(projectId, filePath!),
        enabled: !!filePath,
        staleTime: 5 * 60 * 1000,
    })

    const groups = useMemo(() => {
        if (!declarations || declarations.length === 0) return []
        return groupByKind(declarations)
    }, [declarations])

    if (!filePath) {
        return (
            <div className="flex h-full flex-col bg-[var(--fb-bg-secondary)] px-3 pt-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fb-text-heading)] mb-2">
                    {locale === 'zh' ? '大纲' : 'Outline'}
                </span>
                <p className="text-[12px] text-[var(--fb-text-muted)]">
                    {locale === 'zh' ? '选择文件以查看符号大纲' : 'Select a file to view its outline'}
                </p>
            </div>
        )
    }

    return (
        <div className="flex h-full flex-col bg-[var(--fb-bg-secondary)] overflow-hidden">
            <div className="shrink-0 px-3 pt-3 pb-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fb-text-heading)]">
                    {locale === 'zh' ? '大纲' : 'Outline'}
                </span>
            </div>

            {isLoading ? (
                <div className="flex items-center gap-2 px-3 py-4 text-[12px] text-[var(--fb-text-muted)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {locale === 'zh' ? '加载中...' : 'Loading...'}
                </div>
            ) : error ? (
                <div className="px-3 py-4 text-[12px] text-red-400">
                    {locale === 'zh' ? '加载符号失败' : 'Failed to load symbols'}
                </div>
            ) : groups.length === 0 ? (
                <div className="px-3 py-4 text-[12px] text-[var(--fb-text-muted)]">
                    {locale === 'zh' ? '未找到符号。请确保文件已被分析。' : 'No symbols found. Make sure the file has been analyzed.'}
                </div>
            ) : (
                <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
                    {groups.map(g => (
                        <SymbolGroupView
                            key={g.kind}
                            kind={g.kind}
                            entities={g.entities}
                            locale={locale}
                            onGoToLine={onGoToLine}
                            onFindReferences={onFindReferences}
                        />
                    ))}
                </div>
            )}
        </div>
    )
})
