'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BookOpenText, Braces, ExternalLink, Search, X } from 'lucide-react'

import { AnimatedSegmentedSwitch } from '@/components/codeset-workspace/AnimatedSegmentedSwitch'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type LexiconTerm } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

type EntryKind = 'concept' | 'symbol'
type ScopeFilter = 'all' | 'project' | 'module' | 'file'

const PAGE_SIZE = 80

function termScopeLabel(term: LexiconTerm) {
    if (!term.scope_ref) return term.scope
    return `${term.scope} · ${term.scope_ref}`
}

function EvidenceLinks({ projectId, term }: { projectId: string; term: LexiconTerm }) {
    const { t } = useI18n()
    const evidence = term.evidence.filter((item) => item.file).slice(0, 4)
    if (evidence.length === 0) {
        return <span className="text-[11px] text-muted-foreground">{t('studio.lexicon.noEvidence')}</span>
    }

    return (
        <div className="flex flex-col gap-1.5">
            {evidence.map((item, index) => {
                const file = item.file || ''
                const href = `/codesets/${projectId}/files?path=${encodeURIComponent(file)}${item.start_line ? `&line=${item.start_line}` : ''}`
                return (
                    <Link
                        key={`${file}-${item.start_line || 0}-${index}`}
                        href={href}
                        className="inline-flex min-w-0 items-center gap-1.5 rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-600 transition-colors hover:border-gray-300 hover:bg-gray-50 hover:text-gray-950"
                    >
                        <ExternalLink className="h-3 w-3 shrink-0 text-gray-400" />
                        <span className="truncate">
                            {file}
                            {item.start_line ? `:${item.start_line}` : ''}
                        </span>
                    </Link>
                )
            })}
        </div>
    )
}

function TermCard({ projectId, term }: { projectId: string; term: LexiconTerm }) {
    const { t } = useI18n()
    const isSymbol = term.entry_kind === 'symbol'
    return (
        <article className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-gray-950">{term.term}</h3>
                    <p className="mt-1 truncate text-[11px] text-gray-500">{termScopeLabel(term)}</p>
                </div>
                <span className="shrink-0 rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-[10px] font-medium text-gray-600">
                    {isSymbol ? t('studio.lexicon.symbol') : term.category || t('studio.lexicon.concept')}
                </span>
            </div>

            {term.definition ? (
                <p className="mt-3 text-xs leading-5 text-gray-700">{term.definition}</p>
            ) : null}

            {!isSymbol && term.usage ? (
                <div className="mt-3 rounded-md bg-gray-50 px-2.5 py-2 text-xs leading-5 text-gray-600">
                    {term.usage}
                </div>
            ) : null}

            <div className="mt-3 flex flex-wrap gap-1.5">
                {term.domain ? (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">{term.domain}</span>
                ) : null}
                {term.aliases.slice(0, 3).map((alias) => (
                    <span key={alias} className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-600">
                        {alias}
                    </span>
                ))}
            </div>

            <div className="mt-3 border-t border-gray-100 pt-3">
                <EvidenceLinks projectId={projectId} term={term} />
            </div>
        </article>
    )
}

export function SpaceLexiconPanel({
    projectId,
    onClose,
    variant = 'sidebar',
    id,
}: {
    projectId: string
    onClose: () => void
    /** T5-D：sidebar = 桌面右侧栏（自带定宽与边框）；drawer = 移动端 ResponsivePaneDrawer
        内容（宽度/滚动由抽屉容器控制，标题与关闭由 Dialog 头承担）。 */
    variant?: 'sidebar' | 'drawer'
    /** Lexicon 触发器的 aria-controls 目标。 */
    id?: string
}) {
    const { t } = useI18n()
    const [entryKind, setEntryKind] = useState<EntryKind>('concept')
    const [query, setQuery] = useState('')
    const [scope, setScope] = useState<ScopeFilter>('all')
    const [domain, setDomain] = useState('')

    const scopeOptions: Array<{ key: ScopeFilter; label: string }> = [
        { key: 'all', label: t('studio.lexicon.scopeAll') },
        { key: 'project', label: t('studio.lexicon.scopeProject') },
        { key: 'module', label: t('studio.lexicon.scopeModule') },
        { key: 'file', label: t('studio.lexicon.scopeFile') },
    ]

    const lexiconQuery = useQuery({
        queryKey: ['space-lexicon', projectId, entryKind, query, scope, domain],
        queryFn: () => api.lexicon.list(projectId, {
            page: 1,
            page_size: PAGE_SIZE,
            entry_kind: entryKind,
            scope: scope === 'all' ? undefined : scope,
            q: query.trim() || undefined,
            domain: entryKind === 'concept' ? domain || undefined : undefined,
        }),
    })

    const terms = lexiconQuery.data?.terms || []
    const domains = useMemo(
        () => (lexiconQuery.data?.facets.domains || []).filter(Boolean).sort((a, b) => a.localeCompare(b)),
        [lexiconQuery.data?.facets.domains],
    )
    const availableScopes = lexiconQuery.data?.facets.scopes || []
    const total = lexiconQuery.data?.total || 0

    return (
        <aside
            id={id}
            className={cn(
                'flex min-h-0 flex-col',
                variant === 'sidebar'
                    ? 'w-[380px] shrink-0 border-l border-border bg-gray-50/80'
                    : 'h-full w-full bg-gray-50/80',
            )}
        >
            <div className="border-b border-border bg-white px-3 py-3">
                {variant === 'sidebar' ? (
                    <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <BookOpenText className="h-4 w-4 text-gray-700" />
                                <h2 className="text-sm font-semibold text-gray-950">{t('studio.lexicon.title')}</h2>
                            </div>
                            <p className="mt-1 text-[11px] text-gray-500">{t('studio.lexicon.termsCount', { count: total.toLocaleString() })}</p>
                        </div>
                        <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={onClose}
                            aria-label={t('studio.lexicon.closeLabel')}
                            title={t('studio.lexicon.closeLabel')}
                            className="h-7 w-7 shrink-0"
                        >
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                ) : (
                    <p className="text-[11px] text-gray-500">{t('studio.lexicon.termsCount', { count: total.toLocaleString() })}</p>
                )}

                <div className="mt-3">
                    <AnimatedSegmentedSwitch
                        items={[
                            { key: 'concept', label: t('studio.lexicon.concept'), icon: BookOpenText },
                            { key: 'symbol', label: t('studio.lexicon.symbol'), icon: Braces },
                        ]}
                        activeKey={entryKind}
                        onChange={(key) => {
                            setEntryKind(key as EntryKind)
                            setDomain('')
                        }}
                        ariaLabel={t('studio.lexicon.entryTypeLabel')}
                        variant="label"
                        className="w-full"
                    />
                </div>

                <div className="relative mt-3">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                    <Input
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        className="h-9 rounded-lg border-gray-200 bg-gray-50 pl-9 text-xs"
                        placeholder={entryKind === 'concept' ? t('studio.lexicon.searchConceptPlaceholder') : t('studio.lexicon.searchSymbolPlaceholder')}
                    />
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                    {scopeOptions.map((item) => {
                        const disabled = item.key !== 'all' && availableScopes.length > 0 && !availableScopes.includes(item.key)
                        const active = scope === item.key
                        return (
                            <button
                                key={item.key}
                                type="button"
                                disabled={disabled}
                                onClick={() => setScope(item.key)}
                                className={cn(
                                    'h-7 rounded-full border px-2.5 text-[11px] font-medium transition-colors',
                                    active
                                        ? 'border-gray-950 bg-gray-950 text-white'
                                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-950',
                                    disabled && 'cursor-not-allowed opacity-40',
                                )}
                            >
                                {item.label}
                            </button>
                        )
                    })}
                </div>

                {entryKind === 'concept' && domains.length > 0 ? (
                    <select
                        value={domain}
                        onChange={(event) => setDomain(event.target.value)}
                        className="mt-3 h-8 w-full rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-700 outline-none focus:border-gray-300"
                    >
                        <option value="">{t('studio.lexicon.allDomains')}</option>
                        {domains.map((item) => (
                            <option key={item} value={item}>{item}</option>
                        ))}
                    </select>
                ) : null}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {lexiconQuery.isLoading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 5 }).map((_, index) => (
                            <Skeleton key={index} className="h-28 rounded-lg bg-gray-200/80" />
                        ))}
                    </div>
                ) : lexiconQuery.error ? (
                    <div className="rounded-lg border border-red-100 bg-red-50 p-3 text-xs leading-5 text-red-700">
                        {lexiconQuery.error instanceof Error ? lexiconQuery.error.message : t('studio.lexicon.loadFailed')}
                    </div>
                ) : terms.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-gray-200 bg-white px-4 py-10 text-center">
                        <BookOpenText className="mx-auto h-8 w-8 text-gray-300" />
                        <p className="mt-3 text-sm font-medium text-gray-900">{t('studio.lexicon.emptyTitle')}</p>
                        <p className="mt-1 text-xs leading-5 text-gray-500">{t('studio.lexicon.emptyHint')}</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {terms.map((term) => (
                            <TermCard key={term.id} projectId={projectId} term={term} />
                        ))}
                    </div>
                )}
            </div>
        </aside>
    )
}
