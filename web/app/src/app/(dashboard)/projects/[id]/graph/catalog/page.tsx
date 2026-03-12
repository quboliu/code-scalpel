'use client'

import { useState, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ChevronDown, ChevronRight, Search, ArrowUpDown } from 'lucide-react'
import { api } from '@/lib/api'
import type { CatalogEntity, EntityRelation } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

const PAGE_SIZE = 20

const TYPE_LABELS: Record<string, { zh: string; en: string }> = {
    Package:   { zh: '包',     en: 'Package' },
    File:      { zh: '文件',   en: 'File' },
    Class:     { zh: '类',     en: 'Class' },
    Struct:    { zh: '结构体', en: 'Struct' },
    Interface: { zh: '接口',   en: 'Interface' },
    Function:  { zh: '函数',   en: 'Function' },
    Method:    { zh: '方法',   en: 'Method' },
    Variable:  { zh: '变量',   en: 'Variable' },
    Constant:  { zh: '常量',   en: 'Constant' },
    Enum:      { zh: '枚举',   en: 'Enum' },
    TypeAlias: { zh: '类型别名', en: 'TypeAlias' },
    Field:     { zh: '字段',   en: 'Field' },
    Parameter: { zh: '参数',   en: 'Parameter' },
}

const TYPE_COLORS: Record<string, string> = {
    Package: 'bg-violet-600', File: 'bg-slate-500', Class: 'bg-blue-600',
    Struct: 'bg-cyan-600', Interface: 'bg-purple-500', Function: 'bg-emerald-600',
    Method: 'bg-green-600', Variable: 'bg-amber-600', Constant: 'bg-orange-600',
    Enum: 'bg-red-600', TypeAlias: 'bg-indigo-500', Field: 'bg-yellow-500',
    Parameter: 'bg-stone-500',
}

const REL_TYPE_LABELS: Record<string, string> = {
    CALLS: 'CALLS', CONTAINS: 'CONTAINS', DEFINES: 'DEFINES',
    IMPORTS: 'IMPORTS', IMPLEMENTS: 'IMPLEMENTS', EXTENDS: 'EXTENDS',
    EMBEDS: 'EMBEDS', REFERENCES: 'REFERENCES', RETURNS: 'RETURNS',
    ACCEPTS: 'ACCEPTS', READS: 'READS', WRITES: 'WRITES',
    INSTANTIATES: 'INSTANTIATES',
}

function RelationBadge({ direction, relType }: { direction: string; relType: string }) {
    const isOut = direction === 'outgoing'
    return (
        <span className={`inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded font-mono ${isOut ? 'bg-blue-900/40 text-blue-300' : 'bg-amber-900/40 text-amber-300'}`}>
            {isOut ? '→' : '←'} {REL_TYPE_LABELS[relType] || relType}
        </span>
    )
}

function TypeBadge({ type }: { type: string }) {
    const color = TYPE_COLORS[type] || 'bg-slate-600'
    return (
        <span className={`inline-block text-xs px-1.5 py-0.5 rounded text-white ${color}`}>
            {type}
        </span>
    )
}

function EntityRelationsPanel({ projectId, elementId }: { projectId: string; elementId: string }) {
    const { data, isLoading, error } = useQuery({
        queryKey: ['entityRelations', projectId, elementId],
        queryFn: () => api.graph.entityRelations(projectId, elementId),
    })

    if (isLoading) return <div className="p-3 text-sm text-zinc-400">Loading relations...</div>
    if (error) return <div className="p-3 text-sm text-red-400">Failed to load relations</div>
    if (!data || data.relations.length === 0) return <div className="p-3 text-sm text-zinc-500">No relations found</div>

    // Group by direction then relation_type
    const outgoing = data.relations.filter(r => r.direction === 'outgoing')
    const incoming = data.relations.filter(r => r.direction === 'incoming')

    const renderGroup = (label: string, relations: EntityRelation[]) => {
        if (relations.length === 0) return null
        // Group by relation_type
        const grouped = new Map<string, EntityRelation[]>()
        for (const r of relations) {
            const arr = grouped.get(r.relation_type) || []
            arr.push(r)
            grouped.set(r.relation_type, arr)
        }
        return (
            <div className="mb-3">
                <div className="text-xs font-semibold text-zinc-400 mb-1.5 uppercase tracking-wider">{label} ({relations.length})</div>
                {Array.from(grouped.entries()).map(([relType, rels]) => (
                    <div key={relType} className="mb-2">
                        <div className="text-xs text-zinc-500 mb-1">{REL_TYPE_LABELS[relType] || relType}</div>
                        <div className="space-y-0.5">
                            {rels.map((r, i) => (
                                <div key={i} className="flex items-center gap-2 text-xs py-0.5 px-2 rounded hover:bg-zinc-800/50">
                                    <TypeBadge type={r.target_type} />
                                    <span className="text-zinc-200 font-mono truncate">{r.target_qualified_name || r.target_name}</span>
                                    {r.target_file && <span className="text-zinc-500 truncate ml-auto">{r.target_file}</span>}
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        )
    }

    return (
        <div className="p-3 border-t border-zinc-800 bg-zinc-900/50">
            {renderGroup('Outgoing', outgoing)}
            {renderGroup('Incoming', incoming)}
        </div>
    )
}

export default function GraphCatalogPage() {
    const params = useParams()
    const projectId = params.id as string
    const { locale } = useI18n()

    const [selectedType, setSelectedType] = useState<string>('')
    const [page, setPage] = useState(1)
    const [search, setSearch] = useState('')
    const [searchInput, setSearchInput] = useState('')
    const [expandedEntity, setExpandedEntity] = useState<string | null>(null)

    // Summary query (type counts)
    const { data: summary, isLoading: summaryLoading } = useQuery({
        queryKey: ['catalogSummary', projectId],
        queryFn: () => api.graph.catalogSummary(projectId),
    })

    // Auto-select first type when summary loads
    const activeType = selectedType || (summary?.counts?.[0]?.type ?? '')

    // Entities query
    const { data: entities, isLoading: entitiesLoading } = useQuery({
        queryKey: ['catalogEntities', projectId, activeType, page, search],
        queryFn: () => api.graph.catalogEntities(projectId, { type: activeType, page, page_size: PAGE_SIZE, search: search || undefined }),
        enabled: !!activeType,
    })

    const totalPages = entities ? Math.ceil(entities.total / PAGE_SIZE) : 0

    const handleTypeSelect = useCallback((type: string) => {
        setSelectedType(type)
        setPage(1)
        setExpandedEntity(null)
    }, [])

    const handleSearch = useCallback(() => {
        setSearch(searchInput)
        setPage(1)
        setExpandedEntity(null)
    }, [searchInput])

    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (e.key === 'Enter') handleSearch()
    }, [handleSearch])

    const t = (zh: string, en: string) => locale === 'zh' ? zh : en

    return (
        <div className="min-h-screen bg-zinc-950 text-zinc-100">
            {/* Header */}
            <div className="border-b border-zinc-800 px-6 py-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Link
                            href={`/projects/${projectId}/graph`}
                            className="flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            {t('返回图谱', 'Back to Graph')}
                        </Link>
                        <span className="text-zinc-600">/</span>
                        <h1 className="text-lg font-semibold">{t('实体目录', 'Entity Catalog')}</h1>
                        {summary && (
                            <span className="text-sm text-zinc-500">
                                ({summary.total} {t('个实体', 'entities')})
                            </span>
                        )}
                    </div>
                    {/* Search */}
                    <div className="flex items-center gap-2">
                        <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                            <input
                                type="text"
                                value={searchInput}
                                onChange={e => setSearchInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder={t('搜索名称...', 'Search name...')}
                                className="pl-8 pr-3 py-1.5 text-sm bg-zinc-900 border border-zinc-700 rounded-md text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500 w-64"
                            />
                        </div>
                        <button
                            onClick={handleSearch}
                            className="px-3 py-1.5 text-sm bg-zinc-800 hover:bg-zinc-700 rounded-md transition-colors"
                        >
                            {t('搜索', 'Search')}
                        </button>
                        {search && (
                            <button
                                onClick={() => { setSearch(''); setSearchInput(''); setPage(1) }}
                                className="px-2 py-1.5 text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
                            >
                                {t('清除', 'Clear')}
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex">
                {/* Left sidebar - type tabs */}
                <div className="w-56 shrink-0 border-r border-zinc-800 min-h-[calc(100vh-73px)]">
                    <div className="p-3">
                        <div className="text-xs text-zinc-500 uppercase tracking-wider mb-2 px-2">
                            {t('实体类型', 'Entity Types')}
                        </div>
                        {summaryLoading ? (
                            <div className="px-2 py-4 text-sm text-zinc-500">{t('加载中...', 'Loading...')}</div>
                        ) : (
                            <div className="space-y-0.5">
                                {(summary?.counts || []).map(({ type, count }) => {
                                    const label = TYPE_LABELS[type]
                                    const displayName = label ? (locale === 'zh' ? `${label.zh} ${type}` : type) : type
                                    const isActive = type === activeType
                                    return (
                                        <button
                                            key={type}
                                            onClick={() => handleTypeSelect(type)}
                                            className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-sm transition-colors ${
                                                isActive
                                                    ? 'bg-zinc-800 text-zinc-100'
                                                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2 truncate">
                                                <span className={`w-2 h-2 rounded-full ${TYPE_COLORS[type] || 'bg-zinc-600'}`} />
                                                {displayName}
                                            </span>
                                            <span className={`text-xs tabular-nums ${isActive ? 'text-zinc-300' : 'text-zinc-600'}`}>
                                                {count}
                                            </span>
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Main content - entity table */}
                <div className="flex-1 min-w-0">
                    {!activeType ? (
                        <div className="flex items-center justify-center h-64 text-zinc-500">
                            {t('请选择实体类型', 'Select an entity type')}
                        </div>
                    ) : entitiesLoading ? (
                        <div className="flex items-center justify-center h-64 text-zinc-500">
                            {t('加载中...', 'Loading...')}
                        </div>
                    ) : (
                        <>
                            {/* Table header */}
                            <div className="sticky top-0 z-10 bg-zinc-950 border-b border-zinc-800">
                                <div className="grid grid-cols-[1fr_2fr_2fr_80px] gap-2 px-6 py-2 text-xs text-zinc-500 uppercase tracking-wider">
                                    <div className="flex items-center gap-1">
                                        {t('名称', 'Name')}
                                        <ArrowUpDown className="w-3 h-3" />
                                    </div>
                                    <div>{t('全限定名', 'Qualified Name')}</div>
                                    <div>{t('文件', 'File')}</div>
                                    <div>{t('行号', 'Lines')}</div>
                                </div>
                            </div>

                            {/* Table body */}
                            <div className="divide-y divide-zinc-800/50">
                                {(entities?.items || []).length === 0 ? (
                                    <div className="px-6 py-12 text-center text-zinc-500">
                                        {search
                                            ? t(`未找到匹配 "${search}" 的结果`, `No results matching "${search}"`)
                                            : t('暂无数据', 'No data')
                                        }
                                    </div>
                                ) : (
                                    (entities?.items || []).map((entity: CatalogEntity) => {
                                        const isExpanded = expandedEntity === entity.element_id
                                        return (
                                            <div key={entity.element_id}>
                                                <div
                                                    className="grid grid-cols-[1fr_2fr_2fr_80px] gap-2 px-6 py-2.5 text-sm cursor-pointer hover:bg-zinc-900/50 transition-colors items-center"
                                                    onClick={() => setExpandedEntity(isExpanded ? null : entity.element_id)}
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        {isExpanded
                                                            ? <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                                                            : <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                                                        }
                                                        <span className="font-mono text-zinc-200 truncate">{entity.name}</span>
                                                    </div>
                                                    <div className="font-mono text-zinc-400 truncate">{entity.qualified_name}</div>
                                                    <div className="text-zinc-500 truncate">{entity.file}</div>
                                                    <div className="text-zinc-500 tabular-nums">
                                                        {entity.start_line > 0
                                                            ? entity.end_line > entity.start_line
                                                                ? `${entity.start_line}-${entity.end_line}`
                                                                : `${entity.start_line}`
                                                            : '-'
                                                        }
                                                    </div>
                                                </div>
                                                {isExpanded && (
                                                    <EntityRelationsPanel projectId={projectId} elementId={entity.element_id} />
                                                )}
                                            </div>
                                        )
                                    })
                                )}
                            </div>

                            {/* Pagination */}
                            {totalPages > 1 && (
                                <div className="flex items-center justify-between px-6 py-3 border-t border-zinc-800">
                                    <div className="text-sm text-zinc-500">
                                        {t(
                                            `共 ${entities?.total || 0} 条，第 ${page}/${totalPages} 页`,
                                            `${entities?.total || 0} total, page ${page} of ${totalPages}`
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <button
                                            onClick={() => setPage(p => Math.max(1, p - 1))}
                                            disabled={page <= 1}
                                            className="px-3 py-1 text-sm rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                        >
                                            {t('上一页', 'Prev')}
                                        </button>
                                        {/* Page numbers */}
                                        {Array.from({ length: Math.min(7, totalPages) }, (_, i) => {
                                            let pageNum: number
                                            if (totalPages <= 7) {
                                                pageNum = i + 1
                                            } else if (page <= 4) {
                                                pageNum = i + 1
                                            } else if (page >= totalPages - 3) {
                                                pageNum = totalPages - 6 + i
                                            } else {
                                                pageNum = page - 3 + i
                                            }
                                            return (
                                                <button
                                                    key={pageNum}
                                                    onClick={() => setPage(pageNum)}
                                                    className={`w-8 h-8 text-sm rounded transition-colors ${
                                                        page === pageNum
                                                            ? 'bg-zinc-700 text-zinc-100'
                                                            : 'text-zinc-400 hover:bg-zinc-800'
                                                    }`}
                                                >
                                                    {pageNum}
                                                </button>
                                            )
                                        })}
                                        <button
                                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                            disabled={page >= totalPages}
                                            className="px-3 py-1 text-sm rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                        >
                                            {t('下一页', 'Next')}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    )
}
