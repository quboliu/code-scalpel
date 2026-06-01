'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AtSign, Check, ChevronDown, FileText, Search, Tag, X } from 'lucide-react'
import { api, type SourceDocumentItem } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { MarkdownView } from './MarkdownView'

type SortMode = 'updated_at' | 'word_count'

const FREQUENT_TAG_LIMIT = 8

export function SourceDocumentPickerDialog({
    value,
    onChange,
}: {
    value: SourceDocumentItem[]
    onChange: (documents: SourceDocumentItem[]) => void
}) {
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState('')
    const [selectedTags, setSelectedTags] = useState<string[]>([])
    const [sortMode, setSortMode] = useState<SortMode>('updated_at')
    const [previewId, setPreviewId] = useState<string | null>(null)
    const [draftDocuments, setDraftDocuments] = useState<SourceDocumentItem[]>(value)
    const [tagPopoverOpen, setTagPopoverOpen] = useState(false)
    const [tagSearch, setTagSearch] = useState('')
    const tagPopoverRef = useRef<HTMLDivElement | null>(null)

    const documentsQuery = useQuery({
        queryKey: ['doc-creation-source-documents'],
        queryFn: () => api.docCreation.listSourceDocuments(),
    })
    const documents = documentsQuery.data?.documents ?? []

    const draftIds = useMemo(() => new Set(draftDocuments.map((document) => document.id)), [draftDocuments])
    // 标签按出现频次降序排（同频次按名称稳定）。抗爆炸：top-N 作快捷 chip，长尾进可搜索 popover。
    const rankedTags = useMemo(() => {
        const counts = new Map<string, number>()
        documents.forEach((document) =>
            document.tags?.forEach((tag) => {
                if (tag) counts.set(tag, (counts.get(tag) ?? 0) + 1)
            }),
        )
        return Array.from(counts.entries())
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
    }, [documents])
    const frequentTags = useMemo(() => rankedTags.slice(0, FREQUENT_TAG_LIMIT), [rankedTags])
    const popoverTags = useMemo(() => {
        const q = tagSearch.trim().toLowerCase()
        if (!q) return rankedTags
        return rankedTags.filter((tag) => tag.name.toLowerCase().includes(q))
    }, [rankedTags, tagSearch])

    useEffect(() => {
        if (!tagPopoverOpen) return
        const onMouseDown = (event: MouseEvent) => {
            if (tagPopoverRef.current && !tagPopoverRef.current.contains(event.target as Node)) {
                setTagPopoverOpen(false)
            }
        }
        document.addEventListener('mousedown', onMouseDown)
        return () => document.removeEventListener('mousedown', onMouseDown)
    }, [tagPopoverOpen])

    const filteredDocuments = useMemo(() => {
        const q = search.trim().toLowerCase()
        return documents
            .filter((document) => {
                const tags = document.tags ?? []
                const matchesSearch =
                    !q ||
                    document.title.toLowerCase().includes(q) ||
                    document.summary.toLowerCase().includes(q) ||
                    tags.some((tag) => tag.toLowerCase().includes(q))
                const matchesTags =
                    selectedTags.length === 0 || selectedTags.some((tag) => tags.includes(tag))
                return matchesSearch && matchesTags
            })
            .sort((left, right) => {
                if (sortMode === 'word_count') {
                    return (right.word_count ?? 0) - (left.word_count ?? 0)
                }
                return toTimestamp(right.updated_at) - toTimestamp(left.updated_at)
            })
    }, [documents, search, selectedTags, sortMode])

    const previewDocument = useMemo(() => {
        if (filteredDocuments.length === 0) return null
        return filteredDocuments.find((document) => document.id === previewId) ?? filteredDocuments[0]
    }, [filteredDocuments, previewId])
    const previewDocumentId = previewDocument?.id ?? null

    const fullDocumentQuery = useQuery({
        enabled: open && Boolean(previewDocumentId),
        queryKey: ['source-doc-full', previewDocumentId],
        queryFn: () => api.docCreation.getDocument(previewDocumentId!),
    })
    const bindingQuery = useQuery({
        enabled: open && Boolean(previewDocumentId),
        queryKey: ['doc-binding', previewDocumentId],
        queryFn: () => api.documents.getTemplateBinding(previewDocumentId!),
        retry: false,
    })

    const fullDocument = fullDocumentQuery.data?.document
    const previewTitle = fullDocument?.title ?? previewDocument?.title ?? ''
    const previewTags = fullDocument ? fullDocument.tags : previewDocument?.tags ?? []
    const previewWordCount = fullDocument?.word_count ?? previewDocument?.word_count
    const previewUpdatedAt = fullDocument?.updated_at ?? previewDocument?.updated_at
    const previewMarkdown = fullDocument?.markdown ?? ''
    const previewSummary = previewDocument?.summary?.trim() ?? ''
    const binding = bindingQuery.data
    const bindingLabel = bindingQuery.isError
        ? '绑定状态未知'
        : binding?.bound
            ? binding.template?.name ?? '已绑定范式'
            : '未绑定'

    const openDialog = () => {
        setDraftDocuments(value)
        setSearch('')
        setSelectedTags([])
        setSortMode('updated_at')
        setPreviewId(value[0]?.id ?? null)
        setTagPopoverOpen(false)
        setTagSearch('')
        void documentsQuery.refetch()
        setOpen(true)
    }

    const toggleTag = (tag: string) => {
        setSelectedTags((current) =>
            current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
        )
    }

    const toggleDraftDocument = (document: SourceDocumentItem) => {
        setDraftDocuments((current) => {
            if (current.some((item) => item.id === document.id)) {
                return current.filter((item) => item.id !== document.id)
            }
            return [...current, document]
        })
    }

    const removeDraftDocument = (id: string) => {
        setDraftDocuments((current) => current.filter((document) => document.id !== id))
    }

    const confirm = () => {
        onChange(draftDocuments)
        setOpen(false)
    }

    return (
        <div>
            {value.length > 0 ? (
                <div className="mb-2 flex flex-wrap gap-1.5">
                    {value.map((document) => (
                        <Badge key={document.id} variant="secondary" className="max-w-[180px] gap-1 pr-1">
                            <FileText className="h-3 w-3 shrink-0" />
                            <span className="truncate" title={document.title}>
                                {document.title}
                            </span>
                            <button
                                type="button"
                                onClick={() => onChange(value.filter((item) => item.id !== document.id))}
                                className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-background/80 hover:text-foreground"
                                aria-label={`移除 ${document.title}`}
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </Badge>
                    ))}
                </div>
            ) : null}

            <Button type="button" variant="outline" size="sm" onClick={openDialog} className="gap-1.5">
                <AtSign className="h-3.5 w-3.5" />
                浏览文档
            </Button>

            <Dialog open={open} onOpenChange={(nextOpen) => (nextOpen ? openDialog() : setOpen(false))}>
                <DialogContent className="flex h-[80vh] max-h-[760px] w-[92vw] max-w-[1040px] flex-col gap-0 overflow-hidden p-0">
                    <DialogHeader className="border-b border-border px-5 py-4 text-left">
                        <div className="flex items-center gap-3 pr-8">
                            <DialogTitle className="w-[170px] shrink-0 text-base">选择蒸馏源文章</DialogTitle>
                            <DialogDescription className="sr-only">
                                搜索、筛选并预览文档，确认后作为范式蒸馏源文章。
                            </DialogDescription>
                            <div className="relative min-w-[220px] flex-1">
                                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                                <Input
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    placeholder="搜索文档标题、标签或摘要"
                                    className="h-9 pl-9"
                                />
                            </div>
                            <Select
                                value={sortMode}
                                onChange={(event) => setSortMode(event.target.value as SortMode)}
                                className="h-9 w-[132px] py-1 text-xs"
                                aria-label="排序"
                            >
                                <option value="updated_at">更新时间</option>
                                <option value="word_count">字数</option>
                            </Select>
                        </div>
                        {rankedTags.length === 0 ? (
                            <div className="mt-3 pr-8 text-xs text-muted-foreground">暂无标签可筛选</div>
                        ) : (
                            <div className="mt-3 space-y-1.5 pr-8">
                                {/* 频用标签（按频次 top-N）+ 更多标签可搜索 popover —— 抗标签爆炸 */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                        <Tag className="h-3 w-3" />频用
                                    </span>
                                    {frequentTags.map((tag) => {
                                        const active = selectedTags.includes(tag.name)
                                        return (
                                            <button key={tag.name} type="button" onClick={() => toggleTag(tag.name)}>
                                                <Badge
                                                    variant={active ? 'default' : 'outline'}
                                                    className={cn('cursor-pointer', active ? 'border-foreground/80' : 'hover:bg-muted')}
                                                >
                                                    #{tag.name}
                                                </Badge>
                                            </button>
                                        )
                                    })}
                                    {rankedTags.length > FREQUENT_TAG_LIMIT ? (
                                        <div className="relative" ref={tagPopoverRef}>
                                            <button
                                                type="button"
                                                onClick={() => setTagPopoverOpen((current) => !current)}
                                                className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                                            >
                                                更多标签
                                                <ChevronDown className="h-3 w-3" />
                                            </button>
                                            {tagPopoverOpen ? (
                                                <div className="absolute left-0 top-full z-50 mt-1 w-64 overflow-hidden rounded-lg border border-border bg-background shadow-xl">
                                                    <div className="border-b border-border p-2">
                                                        <div className="relative">
                                                            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                                                            <Input
                                                                value={tagSearch}
                                                                onChange={(event) => setTagSearch(event.target.value)}
                                                                placeholder="筛选标签"
                                                                className="h-8 pl-8 text-xs"
                                                                autoFocus
                                                            />
                                                        </div>
                                                    </div>
                                                    <ScrollArea className="max-h-64">
                                                        <div className="p-1">
                                                            {popoverTags.length === 0 ? (
                                                                <p className="p-3 text-center text-xs text-muted-foreground">无匹配标签</p>
                                                            ) : (
                                                                popoverTags.map((tag) => {
                                                                    const active = selectedTags.includes(tag.name)
                                                                    return (
                                                                        <button
                                                                            key={tag.name}
                                                                            type="button"
                                                                            onClick={() => toggleTag(tag.name)}
                                                                            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                                                                        >
                                                                            <span className="flex min-w-0 items-center gap-1.5">
                                                                                <span className={cn('flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border', active ? 'border-foreground bg-foreground text-background' : 'border-border')}>
                                                                                    {active ? <Check className="h-2.5 w-2.5" /> : null}
                                                                                </span>
                                                                                <span className="truncate">#{tag.name}</span>
                                                                            </span>
                                                                            <span className="shrink-0 text-[10px] text-muted-foreground">{tag.count}</span>
                                                                        </button>
                                                                    )
                                                                })
                                                            )}
                                                        </div>
                                                    </ScrollArea>
                                                </div>
                                            ) : null}
                                        </div>
                                    ) : null}
                                </div>
                                {/* 已选标签（含长尾），可移除 */}
                                {selectedTags.length > 0 ? (
                                    <div className="flex max-h-16 flex-wrap items-center gap-1.5 overflow-auto">
                                        <span className="text-[11px] text-muted-foreground">已选</span>
                                        {selectedTags.map((tag) => (
                                            <button key={tag} type="button" onClick={() => toggleTag(tag)}>
                                                <Badge variant="default" className="cursor-pointer gap-1 pr-1">
                                                    <span className="max-w-[140px] truncate" title={tag}>
                                                        #{tag}
                                                    </span>
                                                    <X className="h-3 w-3 shrink-0" />
                                                </Badge>
                                            </button>
                                        ))}
                                    </div>
                                ) : null}
                            </div>
                        )}
                    </DialogHeader>

                    <div className="grid min-h-0 flex-1 grid-cols-[300px_minmax(0,1fr)]">
                        <section className="h-full min-h-0 border-r border-border bg-muted/10">
                            <ScrollArea className="h-full">
                                <div className="space-y-1 p-2">
                                    {documentsQuery.isLoading ? (
                                        <>
                                            <Skeleton className="h-20 rounded-md" />
                                            <Skeleton className="h-20 rounded-md" />
                                            <Skeleton className="h-20 rounded-md" />
                                        </>
                                    ) : filteredDocuments.length === 0 ? (
                                        <p className="p-6 text-center text-sm text-muted-foreground">
                                            没有匹配的文档
                                        </p>
                                    ) : (
                                        filteredDocuments.map((document) => {
                                            const selected = draftIds.has(document.id)
                                            const previewing = previewDocument?.id === document.id
                                            return (
                                                <div
                                                    key={document.id}
                                                    role="button"
                                                    tabIndex={0}
                                                    onClick={() => setPreviewId(document.id)}
                                                    onKeyDown={(event) => {
                                                        if (event.key === 'Enter' || event.key === ' ') {
                                                            event.preventDefault()
                                                            setPreviewId(document.id)
                                                        }
                                                    }}
                                                    className={cn(
                                                        'flex w-full cursor-pointer items-start gap-2 rounded-md border p-2 text-left transition',
                                                        previewing
                                                            ? 'border-foreground/80 bg-background shadow-sm'
                                                            : 'border-transparent hover:bg-background/80',
                                                    )}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={selected}
                                                        onChange={() => toggleDraftDocument(document)}
                                                        onClick={(event) => event.stopPropagation()}
                                                        className="mt-1 h-4 w-4 rounded border-border"
                                                        aria-label={`${selected ? '移除' : '勾选'} ${document.title}`}
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <p className="line-clamp-1 text-sm font-medium text-foreground">
                                                            {document.title}
                                                        </p>
                                                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                                                            {document.summary || '无摘要'}
                                                        </p>
                                                        <p className="mt-1 text-[11px] text-muted-foreground/80">
                                                            {formatWordCount(document.word_count)} / {formatRelativeTime(document.updated_at)}
                                                        </p>
                                                    </div>
                                                </div>
                                            )
                                        })
                                    )}
                                </div>
                            </ScrollArea>
                        </section>

                        <section className="h-full min-h-0 min-w-0 bg-background">
                            <ScrollArea className="h-full">
                                <div className="p-5">
                                    {previewDocument ? (
                                        <div className="space-y-4">
                                            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
                                                <div className="min-w-0 space-y-2">
                                                    <h3 className="line-clamp-2 text-lg font-semibold leading-snug text-foreground">
                                                        {previewTitle}
                                                    </h3>
                                                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                                        {previewTags.length > 0 ? (
                                                            previewTags.map((tag) => (
                                                                <Badge key={tag} variant="outline">
                                                                    #{tag}
                                                                </Badge>
                                                            ))
                                                        ) : (
                                                            <Badge variant="outline">无标签</Badge>
                                                        )}
                                                        <Badge variant="secondary">{formatWordCount(previewWordCount)}</Badge>
                                                        <Badge variant="secondary">
                                                            更新 {formatRelativeTime(previewUpdatedAt)}
                                                        </Badge>
                                                        <Badge variant={binding?.bound && !bindingQuery.isError ? 'secondary' : 'outline'}>
                                                            {bindingLabel}
                                                        </Badge>
                                                        {binding?.is_outdated ? (
                                                            <Badge variant="warning">可升级</Badge>
                                                        ) : null}
                                                    </div>
                                                </div>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant={draftIds.has(previewDocument.id) ? 'outline' : 'primary'}
                                                    onClick={() => toggleDraftDocument(previewDocument)}
                                                    className="shrink-0 gap-1.5"
                                                >
                                                    {draftIds.has(previewDocument.id) ? (
                                                        <>
                                                            <X className="h-3.5 w-3.5" />
                                                            移除
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Check className="h-3.5 w-3.5" />
                                                            勾选
                                                        </>
                                                    )}
                                                </Button>
                                            </div>

                                            {previewSummary ? (
                                                <div className="rounded-md bg-muted/40 px-3 py-2 text-sm leading-relaxed text-muted-foreground">
                                                    {previewSummary}
                                                </div>
                                            ) : null}

                                            {fullDocumentQuery.isLoading ? (
                                                <div className="space-y-3">
                                                    <Skeleton className="h-5 w-2/3 rounded-md" />
                                                    <Skeleton className="h-28 rounded-md" />
                                                    <Skeleton className="h-28 rounded-md" />
                                                </div>
                                            ) : fullDocumentQuery.isError ? (
                                                <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                                                    全文加载失败，请稍后重试。
                                                </p>
                                            ) : (
                                                <MarkdownView
                                                    markdown={previewMarkdown || '无正文'}
                                                    theme="things"
                                                    compact
                                                    preview
                                                />
                                            )}
                                        </div>
                                    ) : (
                                        <p className="p-10 text-center text-sm text-muted-foreground">
                                            选择文档查看预览
                                        </p>
                                    )}
                                </div>
                            </ScrollArea>
                        </section>
                    </div>

                    <DialogFooter className="border-t border-border px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:space-x-0">
                        <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium text-muted-foreground">已选 {draftDocuments.length} 篇</div>
                            {draftDocuments.length > 0 ? (
                                <div className="mt-2 flex max-h-16 flex-wrap gap-1.5 overflow-auto">
                                    {draftDocuments.map((document) => (
                                        <Badge key={document.id} variant="secondary" className="max-w-[190px] gap-1 pr-1">
                                            <span className="truncate" title={document.title}>
                                                {document.title}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => removeDraftDocument(document.id)}
                                                className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-background/80 hover:text-foreground"
                                                aria-label={`移除 ${document.title}`}
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                        <div className="flex shrink-0 items-center justify-end gap-2">
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                取消
                            </Button>
                            <Button type="button" onClick={confirm}>
                                确认添加
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}

function toTimestamp(value?: string) {
    if (!value) return 0
    const timestamp = new Date(value).getTime()
    return Number.isFinite(timestamp) ? timestamp : 0
}

function formatWordCount(value?: number) {
    return typeof value === 'number' && Number.isFinite(value) ? `${value} 字` : '字数未知'
}

function formatRelativeTime(value?: string) {
    if (!value) return '未知时间'
    const date = new Date(value)
    const timestamp = date.getTime()
    if (!Number.isFinite(timestamp)) return value

    const diffSeconds = Math.round((timestamp - Date.now()) / 1000)
    const absSeconds = Math.abs(diffSeconds)
    const formatter = new Intl.RelativeTimeFormat('zh-CN', { numeric: 'auto' })

    if (absSeconds < 60) return formatter.format(diffSeconds, 'second')
    if (absSeconds < 60 * 60) return formatter.format(Math.round(diffSeconds / 60), 'minute')
    if (absSeconds < 60 * 60 * 24) return formatter.format(Math.round(diffSeconds / (60 * 60)), 'hour')
    if (absSeconds < 60 * 60 * 24 * 7) return formatter.format(Math.round(diffSeconds / (60 * 60 * 24)), 'day')

    return new Intl.DateTimeFormat('zh-CN', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date)
}
