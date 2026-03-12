'use client'

import { useState, useCallback, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ChevronDown, ChevronRight, Search, ArrowUpDown, Sun, Moon, FileCode2 } from 'lucide-react'
import { api } from '@/lib/api'
import type { CatalogEntity, EntityRelation } from '@/lib/api'
import { useI18n } from '@/lib/i18n'

const PAGE_SIZE = 20

type CatalogTheme = 'dark' | 'light'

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

// Extract clean file path from potentially decorated paths like "pkg/auth/handler.go:42:6"
function cleanFilePath(raw: string): string {
    if (!raw) return ''
    // Match path ending with :<line>:<col> or :<line>
    const match = raw.match(/^(.+?\.\w+):\d+/)
    return match ? match[1] : raw
}

function buildFileLink(projectId: string, file: string, line?: number): string | null {
    const path = cleanFilePath(file)
    if (!path) return null
    const params = new URLSearchParams()
    params.set('path', path)
    if (line && line > 0) params.set('line', String(line))
    return `/projects/${projectId}/files?${params.toString()}`
}

function FileLink({ projectId, file, line, className, children }: {
    projectId: string; file: string; line?: number; className?: string; children?: React.ReactNode
}) {
    const href = buildFileLink(projectId, file, line)
    const display = children || cleanFilePath(file) || file
    if (!href) return <span className={className}>{display}</span>
    return (
        <Link
            href={href}
            className={`inline-flex items-center gap-1 hover:underline ${className || ''}`}
            onClick={e => e.stopPropagation()}
            title={`${cleanFilePath(file)}${line && line > 0 ? `:${line}` : ''}`}
        >
            <FileCode2 className="w-3 h-3 shrink-0 opacity-50" />
            {display}
        </Link>
    )
}

// Theme-aware class helper
function tc(theme: CatalogTheme, dark: string, light: string) {
    return theme === 'dark' ? dark : light
}

function TypeBadge({ type }: { type: string }) {
    const color = TYPE_COLORS[type] || 'bg-slate-600'
    return (
        <span className={`inline-block text-xs px-1.5 py-0.5 rounded text-white ${color}`}>
            {type}
        </span>
    )
}

function FieldsTable({ fields, projectId, theme, locale }: { fields: EntityRelation[]; projectId: string; theme: CatalogTheme; locale: string }) {
    const t = (zh: string, en: string) => locale === 'zh' ? zh : en
    if (fields.length === 0) return null
    return (
        <div className="mb-3">
            <div className={`text-xs font-semibold mb-2 uppercase tracking-wider ${tc(theme, 'text-zinc-400', 'text-muted-foreground')}`}>
                {t('字段', 'Fields')} ({fields.length})
            </div>
            <div className={`rounded-md border overflow-hidden ${tc(theme, 'border-zinc-700', 'border-border')}`}>
                <div className={`grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.5fr)] gap-2 px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold ${tc(theme, 'bg-zinc-800 text-zinc-500 border-b border-zinc-700', 'bg-muted text-muted-foreground border-b border-border')}`}>
                    <div>{t('字段名', 'Field')}</div>
                    <div>{t('全限定名', 'Qualified Name')}</div>
                    <div>{t('文件', 'File')}</div>
                </div>
                <div className={`divide-y ${tc(theme, 'divide-zinc-800/50', 'divide-border/50')}`}>
                    {fields.map((f, i) => (
                        <div key={i} className={`grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1.5fr)] gap-2 px-3 py-1.5 text-xs items-center ${tc(theme, 'hover:bg-zinc-800/40', 'hover:bg-muted/50')}`}>
                            <div className="flex items-center gap-1.5 min-w-0">
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${TYPE_COLORS.Field}`} />
                                <span className={`font-mono truncate ${tc(theme, 'text-zinc-200', 'text-foreground')}`}>{f.target_name}</span>
                            </div>
                            <div className={`font-mono truncate ${tc(theme, 'text-zinc-400', 'text-muted-foreground')}`}>
                                {f.target_qualified_name || f.target_name}
                            </div>
                            <div className="truncate">
                                {f.target_file ? (
                                    <FileLink
                                        projectId={projectId}
                                        file={f.target_file}
                                        className={`${tc(theme, 'text-zinc-500 hover:text-blue-400', 'text-muted-foreground hover:text-primary')}`}
                                    >
                                        {cleanFilePath(f.target_file)}
                                    </FileLink>
                                ) : (
                                    <span className={tc(theme, 'text-zinc-600', 'text-muted-foreground/50')}>-</span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

function MethodsList({ methods, projectId, theme, locale }: { methods: EntityRelation[]; projectId: string; theme: CatalogTheme; locale: string }) {
    const t = (zh: string, en: string) => locale === 'zh' ? zh : en
    if (methods.length === 0) return null
    return (
        <div className="mb-3">
            <div className={`text-xs font-semibold mb-2 uppercase tracking-wider ${tc(theme, 'text-zinc-400', 'text-muted-foreground')}`}>
                {t('方法', 'Methods')} ({methods.length})
            </div>
            <div className="space-y-0.5">
                {methods.map((m, i) => (
                    <div key={i} className={`flex items-center gap-2 text-xs py-1 px-2 rounded ${tc(theme, 'hover:bg-zinc-800/50', 'hover:bg-muted')}`}>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${TYPE_COLORS.Method}`} />
                        <span className={`font-mono truncate ${tc(theme, 'text-zinc-200', 'text-foreground')}`}>{m.target_name}</span>
                        {m.target_file && (
                            <FileLink
                                projectId={projectId}
                                file={m.target_file}
                                className={`truncate ml-auto ${tc(theme, 'text-zinc-500 hover:text-zinc-300', 'text-muted-foreground hover:text-primary')}`}
                            />
                        )}
                    </div>
                ))}
            </div>
        </div>
    )
}

function EntityRelationsPanel({ projectId, elementId, entityType, theme, locale }: { projectId: string; elementId: string; entityType: string; theme: CatalogTheme; locale: string }) {
    const { data, isLoading, error } = useQuery({
        queryKey: ['entityRelations', projectId, elementId],
        queryFn: () => api.graph.entityRelations(projectId, elementId),
    })
    const t = (zh: string, en: string) => locale === 'zh' ? zh : en

    if (isLoading) return <div className={`p-3 text-sm ${tc(theme, 'text-zinc-400', 'text-muted-foreground')}`}>{t('加载中...', 'Loading...')}</div>
    if (error) return <div className="p-3 text-sm text-red-500">{t('加载关系失败', 'Failed to load relations')}</div>
    if (!data || data.relations.length === 0) return <div className={`p-3 text-sm ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>{t('暂无关系', 'No relations found')}</div>

    const outgoing = data.relations.filter(r => r.direction === 'outgoing')
    const incoming = data.relations.filter(r => r.direction === 'incoming')

    // For Struct/Class: extract fields and methods as dedicated sections
    const isStructLike = entityType === 'Struct' || entityType === 'Class'
    const fields = isStructLike ? outgoing.filter(r => r.relation_type === 'CONTAINS' && r.target_type === 'Field') : []
    const methods = isStructLike ? outgoing.filter(r => (r.relation_type === 'DEFINES' || r.relation_type === 'CONTAINS') && r.target_type === 'Method') : []
    const embeds = isStructLike ? outgoing.filter(r => r.relation_type === 'EMBEDS') : []

    // Remaining relations (exclude fields/methods/embeds already shown)
    const remainingOutgoing = isStructLike
        ? outgoing.filter(r => {
            if (r.relation_type === 'CONTAINS' && r.target_type === 'Field') return false
            if ((r.relation_type === 'DEFINES' || r.relation_type === 'CONTAINS') && r.target_type === 'Method') return false
            if (r.relation_type === 'EMBEDS') return false
            return true
        })
        : outgoing

    const renderGroup = (label: string, relations: EntityRelation[]) => {
        if (relations.length === 0) return null
        const grouped = new Map<string, EntityRelation[]>()
        for (const r of relations) {
            const arr = grouped.get(r.relation_type) || []
            arr.push(r)
            grouped.set(r.relation_type, arr)
        }
        return (
            <div className="mb-3">
                <div className={`text-xs font-semibold mb-1.5 uppercase tracking-wider ${tc(theme, 'text-zinc-400', 'text-muted-foreground')}`}>{label} ({relations.length})</div>
                {Array.from(grouped.entries()).map(([relType, rels]) => (
                    <div key={relType} className="mb-2">
                        <div className={`text-xs mb-1 ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>{REL_TYPE_LABELS[relType] || relType}</div>
                        <div className="space-y-0.5">
                            {rels.map((r, i) => (
                                <div key={i} className={`flex items-center gap-2 text-xs py-0.5 px-2 rounded ${tc(theme, 'hover:bg-zinc-800/50', 'hover:bg-muted')}`}>
                                    <TypeBadge type={r.target_type} />
                                    <span className={`font-mono truncate ${tc(theme, 'text-zinc-200', 'text-foreground')}`}>{r.target_qualified_name || r.target_name}</span>
                                    {r.target_file && (
                                        <FileLink
                                            projectId={projectId}
                                            file={r.target_file}
                                            className={`truncate ml-auto ${tc(theme, 'text-zinc-500 hover:text-zinc-300', 'text-muted-foreground hover:text-primary')}`}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        )
    }

    return (
        <div className={`p-3 border-t ${tc(theme, 'border-zinc-800 bg-zinc-900/50', 'border-border bg-muted/30')}`}>
            {/* Struct-specific: fields table */}
            {fields.length > 0 && <FieldsTable fields={fields} projectId={projectId} theme={theme} locale={locale} />}
            {/* Struct-specific: methods list */}
            {methods.length > 0 && <MethodsList methods={methods} projectId={projectId} theme={theme} locale={locale} />}
            {/* Struct-specific: embeds */}
            {embeds.length > 0 && (
                <div className="mb-3">
                    <div className={`text-xs font-semibold mb-1.5 uppercase tracking-wider ${tc(theme, 'text-zinc-400', 'text-muted-foreground')}`}>
                        {t('嵌入', 'Embeds')} ({embeds.length})
                    </div>
                    <div className="space-y-0.5">
                        {embeds.map((r, i) => (
                            <div key={i} className={`flex items-center gap-2 text-xs py-1 px-2 rounded ${tc(theme, 'hover:bg-zinc-800/50', 'hover:bg-muted')}`}>
                                <TypeBadge type={r.target_type} />
                                <span className={`font-mono truncate ${tc(theme, 'text-zinc-200', 'text-foreground')}`}>{r.target_qualified_name || r.target_name}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
            {/* Remaining outgoing relations */}
            {renderGroup(t('出边', 'Outgoing'), remainingOutgoing)}
            {/* Incoming relations */}
            {renderGroup(t('入边', 'Incoming'), incoming)}
        </div>
    )
}

export default function GraphCatalogPage() {
    const params = useParams()
    const projectId = params.id as string
    const { locale } = useI18n()

    const [theme, setTheme] = useState<CatalogTheme>('light')
    const [selectedType, setSelectedType] = useState<string>('')
    const [page, setPage] = useState(1)
    const [search, setSearch] = useState('')
    const [searchInput, setSearchInput] = useState('')
    const [expandedEntity, setExpandedEntity] = useState<string | null>(null)

    useEffect(() => {
        const stored = typeof window !== 'undefined' ? window.localStorage.getItem('catalog.theme') : null
        if (stored === 'dark' || stored === 'light') setTheme(stored)
    }, [])

    const toggleTheme = useCallback(() => {
        setTheme(prev => {
            const next = prev === 'dark' ? 'light' : 'dark'
            if (typeof window !== 'undefined') window.localStorage.setItem('catalog.theme', next)
            return next
        })
    }, [])

    const { data: summary, isLoading: summaryLoading } = useQuery({
        queryKey: ['catalogSummary', projectId],
        queryFn: () => api.graph.catalogSummary(projectId),
    })

    const activeType = selectedType || (summary?.counts?.[0]?.type ?? '')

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
        <div className={`min-h-screen ${tc(theme, 'bg-zinc-950 text-zinc-100', 'bg-background text-foreground')}`}>
            {/* Header */}
            <div className={`border-b px-6 py-4 ${tc(theme, 'border-zinc-800', 'border-border')}`}>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Link
                            href={`/projects/${projectId}/graph`}
                            className={`flex items-center gap-1 text-sm transition-colors ${tc(theme, 'text-zinc-400 hover:text-zinc-200', 'text-muted-foreground hover:text-foreground')}`}
                        >
                            <ArrowLeft className="w-4 h-4" />
                            {t('返回图谱', 'Back to Graph')}
                        </Link>
                        <span className={tc(theme, 'text-zinc-600', 'text-border')}>/</span>
                        <h1 className="text-lg font-semibold">{t('实体目录', 'Entity Catalog')}</h1>
                        {summary && (
                            <span className={`text-sm ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>
                                ({summary.total} {t('个实体', 'entities')})
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        {/* Theme toggle */}
                        <button
                            onClick={toggleTheme}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-md border transition-colors ${tc(theme,
                                'border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-300',
                                'border-border bg-background hover:bg-muted text-foreground'
                            )}`}
                            title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
                        >
                            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                            {theme === 'dark' ? t('浅色', 'Light') : t('暗色', 'Dark')}
                        </button>
                        {/* Search */}
                        <div className="relative">
                            <Search className={`absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`} />
                            <input
                                type="text"
                                value={searchInput}
                                onChange={e => setSearchInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder={t('搜索名称...', 'Search name...')}
                                className={`pl-8 pr-3 py-1.5 text-sm border rounded-md focus:outline-none w-64 ${tc(theme,
                                    'bg-zinc-900 border-zinc-700 text-zinc-200 placeholder:text-zinc-600 focus:border-zinc-500',
                                    'bg-background border-border text-foreground placeholder:text-muted-foreground focus:border-primary'
                                )}`}
                            />
                        </div>
                        <button
                            onClick={handleSearch}
                            className={`px-3 py-1.5 text-sm rounded-md transition-colors ${tc(theme, 'bg-zinc-800 hover:bg-zinc-700', 'bg-secondary hover:bg-secondary/80 text-secondary-foreground')}`}
                        >
                            {t('搜索', 'Search')}
                        </button>
                        {search && (
                            <button
                                onClick={() => { setSearch(''); setSearchInput(''); setPage(1) }}
                                className={`px-2 py-1.5 text-sm transition-colors ${tc(theme, 'text-zinc-400 hover:text-zinc-200', 'text-muted-foreground hover:text-foreground')}`}
                            >
                                {t('清除', 'Clear')}
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <div className="flex">
                {/* Left sidebar - type tabs */}
                <div className={`w-56 shrink-0 border-r min-h-[calc(100vh-73px)] ${tc(theme, 'border-zinc-800', 'border-border')}`}>
                    <div className="p-3">
                        <div className={`text-xs uppercase tracking-wider mb-2 px-2 ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>
                            {t('实体类型', 'Entity Types')}
                        </div>
                        {summaryLoading ? (
                            <div className={`px-2 py-4 text-sm ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>{t('加载中...', 'Loading...')}</div>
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
                                                    ? tc(theme, 'bg-zinc-800 text-zinc-100', 'bg-accent text-accent-foreground')
                                                    : tc(theme, 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50', 'text-muted-foreground hover:text-foreground hover:bg-muted')
                                            }`}
                                        >
                                            <span className="flex items-center gap-2 truncate">
                                                <span className={`w-2 h-2 rounded-full ${TYPE_COLORS[type] || 'bg-zinc-600'}`} />
                                                {displayName}
                                            </span>
                                            <span className={`text-xs tabular-nums ${isActive ? tc(theme, 'text-zinc-300', 'text-accent-foreground') : tc(theme, 'text-zinc-600', 'text-muted-foreground')}`}>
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
                        <div className={`flex items-center justify-center h-64 ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>
                            {t('请选择实体类型', 'Select an entity type')}
                        </div>
                    ) : entitiesLoading ? (
                        <div className={`flex items-center justify-center h-64 ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>
                            {t('加载中...', 'Loading...')}
                        </div>
                    ) : (
                        <>
                            {/* Table header */}
                            <div className={`sticky top-0 z-10 border-b ${tc(theme, 'bg-zinc-950 border-zinc-800', 'bg-background border-border')}`}>
                                <div className={`grid grid-cols-[1fr_2fr_2fr_80px] gap-2 px-6 py-2 text-xs uppercase tracking-wider ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>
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
                            <div className={`divide-y ${tc(theme, 'divide-zinc-800/50', 'divide-border/50')}`}>
                                {(entities?.items || []).length === 0 ? (
                                    <div className={`px-6 py-12 text-center ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>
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
                                                    className={`grid grid-cols-[1fr_2fr_2fr_80px] gap-2 px-6 py-2.5 text-sm cursor-pointer transition-colors items-center ${tc(theme, 'hover:bg-zinc-900/50', 'hover:bg-muted/50')}`}
                                                    onClick={() => setExpandedEntity(isExpanded ? null : entity.element_id)}
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        {isExpanded
                                                            ? <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`} />
                                                            : <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`} />
                                                        }
                                                        <span className={`font-mono truncate ${tc(theme, 'text-zinc-200', 'text-foreground')}`}>{entity.name}</span>
                                                    </div>
                                                    <div className={`font-mono truncate ${tc(theme, 'text-zinc-400', 'text-muted-foreground')}`}>{entity.qualified_name}</div>
                                                    <div className="truncate">
                                                        {entity.file ? (
                                                            <FileLink
                                                                projectId={projectId}
                                                                file={entity.file}
                                                                line={entity.start_line}
                                                                className={tc(theme, 'text-zinc-400 hover:text-blue-400', 'text-muted-foreground hover:text-primary')}
                                                            >
                                                                {cleanFilePath(entity.file)}
                                                            </FileLink>
                                                        ) : (
                                                            <span className={tc(theme, 'text-zinc-600', 'text-muted-foreground/50')}>-</span>
                                                        )}
                                                    </div>
                                                    <div className={`tabular-nums ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>
                                                        {entity.start_line > 0
                                                            ? entity.end_line > entity.start_line
                                                                ? `${entity.start_line}-${entity.end_line}`
                                                                : `${entity.start_line}`
                                                            : '-'
                                                        }
                                                    </div>
                                                </div>
                                                {isExpanded && (
                                                    <EntityRelationsPanel projectId={projectId} elementId={entity.element_id} entityType={activeType} theme={theme} locale={locale} />
                                                )}
                                            </div>
                                        )
                                    })
                                )}
                            </div>

                            {/* Pagination */}
                            {totalPages > 1 && (
                                <div className={`flex items-center justify-between px-6 py-3 border-t ${tc(theme, 'border-zinc-800', 'border-border')}`}>
                                    <div className={`text-sm ${tc(theme, 'text-zinc-500', 'text-muted-foreground')}`}>
                                        {t(
                                            `共 ${entities?.total || 0} 条，第 ${page}/${totalPages} 页`,
                                            `${entities?.total || 0} total, page ${page} of ${totalPages}`
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <button
                                            onClick={() => setPage(p => Math.max(1, p - 1))}
                                            disabled={page <= 1}
                                            className={`px-3 py-1 text-sm rounded disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${tc(theme, 'bg-zinc-800 hover:bg-zinc-700', 'bg-secondary hover:bg-secondary/80 text-secondary-foreground')}`}
                                        >
                                            {t('上一页', 'Prev')}
                                        </button>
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
                                                            ? tc(theme, 'bg-zinc-700 text-zinc-100', 'bg-primary text-primary-foreground')
                                                            : tc(theme, 'text-zinc-400 hover:bg-zinc-800', 'text-muted-foreground hover:bg-muted')
                                                    }`}
                                                >
                                                    {pageNum}
                                                </button>
                                            )
                                        })}
                                        <button
                                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                            disabled={page >= totalPages}
                                            className={`px-3 py-1 text-sm rounded disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${tc(theme, 'bg-zinc-800 hover:bg-zinc-700', 'bg-secondary hover:bg-secondary/80 text-secondary-foreground')}`}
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
