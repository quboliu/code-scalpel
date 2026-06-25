import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { CatalogEntitiesResponse } from '@/lib/api'

// Augmented type with kind from the query type
interface SearchResult {
    element_id: string
    name: string
    qualified_name: string
    file: string
    start_line: number
    kind: string
}
import { Search, Loader2 } from 'lucide-react'
import { FileIcon } from './file-icon'

interface SearchPanelProps {
    projectId: string
    locale: string
    onNavigate: (file: string, line: number, name: string) => void
}

/* ─── Kind badge colors ─────────────────────────────────────── */

const kindColors: Record<string, string> = {
    Function: '#b180d7',
    Method: '#b180d7',
    Type: '#4fc1ff',
    Struct: '#4fc1ff',
    Interface: '#4ec9b0',
    Variable: '#e2c08d',
    Constant: '#e2c08d',
    Field: '#9cdcfe',
    Package: '#c586c0',
}

/* ─── Search types to query in parallel ─────────────────────── */

const searchTypes = ['Function', 'Method', 'Type', 'Struct', 'Interface', 'Variable', 'Constant', 'Field', 'Package'] as const

export const SearchPanel = React.memo(function SearchPanel({
    projectId,
    locale,
    onNavigate,
}: SearchPanelProps) {
    const [query, setQuery] = useState('')
    const [debouncedQuery, setDebouncedQuery] = useState('')
    const inputRef = useRef<HTMLInputElement>(null)

    // Debounce input
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300)
        return () => clearTimeout(timer)
    }, [query])

    // Auto-focus input on mount
    useEffect(() => {
        inputRef.current?.focus()
    }, [])

    // Query all entity types in parallel
    const enabled = debouncedQuery.length >= 2
    const staleTime = 3 * 60 * 1000
    const rFunction = useQuery({ queryKey: ['search-entities', projectId, 'Function', debouncedQuery], queryFn: () => api.graph.catalogEntities(projectId, { type: 'Function', search: debouncedQuery, page_size: 20 }), enabled, staleTime })
    const rMethod = useQuery({ queryKey: ['search-entities', projectId, 'Method', debouncedQuery], queryFn: () => api.graph.catalogEntities(projectId, { type: 'Method', search: debouncedQuery, page_size: 20 }), enabled, staleTime })
    const rType = useQuery({ queryKey: ['search-entities', projectId, 'Type', debouncedQuery], queryFn: () => api.graph.catalogEntities(projectId, { type: 'Type', search: debouncedQuery, page_size: 20 }), enabled, staleTime })
    const rStruct = useQuery({ queryKey: ['search-entities', projectId, 'Struct', debouncedQuery], queryFn: () => api.graph.catalogEntities(projectId, { type: 'Struct', search: debouncedQuery, page_size: 20 }), enabled, staleTime })
    const rInterface = useQuery({ queryKey: ['search-entities', projectId, 'Interface', debouncedQuery], queryFn: () => api.graph.catalogEntities(projectId, { type: 'Interface', search: debouncedQuery, page_size: 20 }), enabled, staleTime })
    const rVariable = useQuery({ queryKey: ['search-entities', projectId, 'Variable', debouncedQuery], queryFn: () => api.graph.catalogEntities(projectId, { type: 'Variable', search: debouncedQuery, page_size: 20 }), enabled, staleTime })
    const rConstant = useQuery({ queryKey: ['search-entities', projectId, 'Constant', debouncedQuery], queryFn: () => api.graph.catalogEntities(projectId, { type: 'Constant', search: debouncedQuery, page_size: 20 }), enabled, staleTime })
    const rField = useQuery({ queryKey: ['search-entities', projectId, 'Field', debouncedQuery], queryFn: () => api.graph.catalogEntities(projectId, { type: 'Field', search: debouncedQuery, page_size: 20 }), enabled, staleTime })
    const rPackage = useQuery({ queryKey: ['search-entities', projectId, 'Package', debouncedQuery], queryFn: () => api.graph.catalogEntities(projectId, { type: 'Package', search: debouncedQuery, page_size: 20 }), enabled, staleTime })

    const queryResults: { data: CatalogEntitiesResponse | undefined; isLoading: boolean; type: string }[] = [
        { data: rFunction.data, isLoading: rFunction.isLoading, type: 'Function' },
        { data: rMethod.data, isLoading: rMethod.isLoading, type: 'Method' },
        { data: rType.data, isLoading: rType.isLoading, type: 'Type' },
        { data: rStruct.data, isLoading: rStruct.isLoading, type: 'Struct' },
        { data: rInterface.data, isLoading: rInterface.isLoading, type: 'Interface' },
        { data: rVariable.data, isLoading: rVariable.isLoading, type: 'Variable' },
        { data: rConstant.data, isLoading: rConstant.isLoading, type: 'Constant' },
        { data: rField.data, isLoading: rField.isLoading, type: 'Field' },
        { data: rPackage.data, isLoading: rPackage.isLoading, type: 'Package' },
    ]

    const isLoading = queryResults.some(r => r.isLoading) && debouncedQuery.length >= 2
    const hasSearched = debouncedQuery.length >= 2

    // Merge and sort results
    const items: SearchResult[] = []
    for (const r of queryResults) {
        if (r.data?.items) {
            for (const item of r.data.items) {
                items.push({
                    element_id: item.element_id,
                    name: item.name,
                    qualified_name: item.qualified_name,
                    file: item.file,
                    start_line: item.start_line,
                    kind: r.type,
                })
            }
        }
    }
    // Sort by relevance: exact name match first, then alphabetical
    items.sort((a, b) => {
        const aExact = a.name.toLowerCase() === debouncedQuery.toLowerCase() ? 0 : 1
        const bExact = b.name.toLowerCase() === debouncedQuery.toLowerCase() ? 0 : 1
        if (aExact !== bExact) return aExact - bExact
        return a.name.localeCompare(b.name)
    })

    const totalCount = queryResults.reduce((sum, r) => sum + (r.data?.total || 0), 0)

    const handleSelect = useCallback((item: SearchResult) => {
        if (item.file && item.start_line) {
            onNavigate(item.file, item.start_line, item.name)
        }
    }, [onNavigate])

    return (
        <div className="flex h-full flex-col bg-[var(--fb-bg-secondary)] overflow-hidden">
            {/* Search input */}
            <div className="shrink-0 px-3 pt-3 pb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--fb-text-heading)] mb-2 block">
                    {locale === 'zh' ? '搜索' : 'Search'}
                </span>
                <label className="flex items-center gap-1.5 rounded bg-[var(--fb-bg-input)] px-2 py-1.5 border border-transparent focus-within:border-[var(--fb-border-focus)]">
                    <Search className="h-3.5 w-3.5 shrink-0 text-[var(--fb-text-muted)]" />
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="w-full bg-transparent text-[13px] text-[var(--fb-text)] outline-none placeholder:text-[var(--fb-text-muted)]"
                        placeholder={locale === 'zh' ? '搜索函数、类型、接口...' : 'Search functions, types, interfaces...'}
                    />
                </label>
                {hasSearched && !isLoading && (
                    <div className="mt-1.5 text-[10px] text-[var(--fb-text-muted)]">
                        {locale === 'zh' ? `找到 ${totalCount} 个结果` : `${totalCount} results found`}
                    </div>
                )}
            </div>

            {/* Results */}
            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
                {!hasSearched ? (
                    <div className="px-3 py-3 text-[12px] text-[var(--fb-text-muted)]">
                        {locale === 'zh' ? '输入至少 2 个字符开始搜索' : 'Type at least 2 characters to search'}
                    </div>
                ) : isLoading ? (
                    <div className="flex items-center gap-2 px-3 py-4 text-[12px] text-[var(--fb-text-muted)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {locale === 'zh' ? '搜索中...' : 'Searching...'}
                    </div>
                ) : items.length === 0 ? (
                    <div className="px-3 py-4 text-[12px] text-[var(--fb-text-muted)]">
                        {locale === 'zh' ? '未找到匹配结果' : 'No matches found'}
                    </div>
                ) : (
                    items.map(item => (
                        <button
                            key={item.element_id}
                            type="button"
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-[var(--fb-bg-hover)] transition-colors group"
                            onClick={() => handleSelect(item)}
                        >
                            <FileIcon name={item.file?.split('/').pop() || ''} className="h-3.5 w-3.5 shrink-0" />
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                    <span className="truncate text-[12px] text-[var(--fb-text)]">{item.name}</span>
                                    <span
                                        className="shrink-0 rounded px-1 py-0.5 text-[9px] font-medium"
                                        style={{
                                            color: kindColors[item.kind] || '#858585',
                                            backgroundColor: `${kindColors[item.kind] || '#858585'}20`,
                                        }}
                                    >
                                        {item.kind}
                                    </span>
                                </div>
                                {item.file && (
                                    <div className="truncate text-[10px] text-[var(--fb-text-muted)]">
                                        {item.file}{item.start_line ? `:${item.start_line}` : ''}
                                    </div>
                                )}
                            </div>
                        </button>
                    ))
                )}
            </div>
        </div>
    )
})
