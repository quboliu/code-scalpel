'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    ArrowLeft,
    AtSign,
    BookOpen,
    Check,
    ChevronDown,
    ChevronRight,
    FileText,
    Layers3,
    Loader2,
    MessageSquarePlus,
    Plus,
    Save,
    Search,
    Send,
    Sparkles,
    X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type BoundParadigmDocument,
    type ParadigmDoc,
    type ParadigmListItem,
    type ParadigmTurnSelectedSource,
    type ParadigmVersion,
    type SourceDocumentItem,
} from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { DocCanvas, type CanvasViewMode } from '@/components/doc-workbench/DocCanvas'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { coverGradient } from '@/lib/tag-color'

type WorkspaceState =
    | { view: 'gallery' }
    | { view: 'workbench'; templateId: string | null }

type ParadigmChatMessage = {
    id: string
    role: 'user' | 'assistant'
    content: string
    status?: 'generating' | 'ready' | 'error'
    selectedSources?: ParadigmTurnSelectedSource[]
    error?: string
}

const PARADIGM_SCHEMA_VERSION = 1

export function ParadigmWorkspace() {
    const [workspace, setWorkspace] = useState<WorkspaceState>({ view: 'gallery' })

    if (workspace.view === 'workbench') {
        return (
            <ParadigmWorkbench
                key={workspace.templateId ?? 'new'}
                templateId={workspace.templateId}
                onBack={() => setWorkspace({ view: 'gallery' })}
                onOpenWorkbench={(templateId) => setWorkspace({ view: 'workbench', templateId })}
            />
        )
    }

    return (
        <ParadigmGallery
            onCreate={() => setWorkspace({ view: 'workbench', templateId: null })}
            onOpen={(templateId) => setWorkspace({ view: 'workbench', templateId })}
        />
    )
}

function ParadigmGallery({
    onCreate,
    onOpen,
}: {
    onCreate: () => void
    onOpen: (templateId: string) => void
}) {
    const [search, setSearch] = useState('')
    const paradigmsQuery = useQuery({
        queryKey: ['doc-creation-paradigms'],
        queryFn: () => api.docCreation.paradigms.list(),
    })

    const paradigms = paradigmsQuery.data?.paradigms ?? []
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return paradigms
        return paradigms.filter((paradigm) => {
            const summary = paradigmMarkdownSummary(paradigm.default_version?.body_markdown)
            return (
                paradigm.name.toLowerCase().includes(q) ||
                paradigm.slug.toLowerCase().includes(q) ||
                (paradigm.description ?? '').toLowerCase().includes(q) ||
                summary.toLowerCase().includes(q)
            )
        })
    }, [paradigms, search])

    return (
        <div className="space-y-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold tracking-tight text-foreground">写作范式</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        以卡片浏览范式，进入工作台后用 Markdown 画布蒸馏或精修。
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{paradigms.length} 份范式</Badge>
                    <Button type="button" size="sm" onClick={onCreate} className="gap-1.5">
                        <Plus className="h-3.5 w-3.5" />
                        新建范式
                    </Button>
                </div>
            </header>

            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="搜索范式名称、slug 或正文摘要"
                    className="h-9 rounded-full bg-muted/40 pl-9"
                />
            </div>

            {paradigmsQuery.isLoading ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {[0, 1, 2, 3, 4, 5].map((item) => (
                        <Skeleton key={item} className="h-[240px] rounded-xl" />
                    ))}
                </div>
            ) : filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-12 text-center">
                    <Layers3 className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <p className="mt-3 text-sm text-muted-foreground">
                        {search.trim() ? `没有匹配「${search.trim()}」的范式` : '还没有写作范式'}
                    </p>
                    <Button type="button" size="sm" onClick={onCreate} className="mt-4 gap-1.5">
                        <Plus className="h-3.5 w-3.5" />
                        新建范式
                    </Button>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((paradigm) => (
                        <ParadigmGalleryCard key={paradigm.id} paradigm={paradigm} onOpen={() => onOpen(paradigm.id)} />
                    ))}
                </div>
            )}
        </div>
    )
}

function ParadigmGalleryCard({
    paradigm,
    onOpen,
}: {
    paradigm: ParadigmListItem
    onOpen: () => void
}) {
    const grad = useMemo(() => coverGradient(paradigm.id || paradigm.slug), [paradigm.id, paradigm.slug])
    const summary =
        paradigmMarkdownSummary(paradigm.default_version?.body_markdown) ||
        paradigm.default_version?.paradigm?.guidance ||
        paradigm.description ||
        paradigm.slug

    return (
        <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <button
                type="button"
                onClick={onOpen}
                className="flex h-full min-h-[236px] flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
                <div
                    className="relative flex h-[88px] items-center justify-center border-b border-border/30"
                    style={{ background: `linear-gradient(${grad.angle}deg, ${grad.from} 0%, ${grad.to} 100%)` }}
                >
                    <Layers3 className="h-9 w-9 text-white drop-shadow-sm" />
                </div>
                <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-3">
                        <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground">
                            {paradigm.name}
                        </h3>
                        <Badge variant={paradigm.visibility === 'system' ? 'secondary' : 'outline'}>
                            {paradigm.visibility}
                        </Badge>
                    </div>
                    <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
                        {summary || '未提供范式摘要'}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border/30 pt-3 text-[11px] text-muted-foreground">
                        <Badge variant="outline">v{paradigm.default_version?.version_no ?? '-'}</Badge>
                        <span>{paradigm.versions_count} 个版本</span>
                        <span>{paradigm.bound_documents_count} 篇绑定</span>
                    </div>
                </div>
            </button>
        </article>
    )
}

function ParadigmWorkbench({
    templateId,
    onBack,
    onOpenWorkbench,
}: {
    templateId: string | null
    onBack: () => void
    onOpenWorkbench: (templateId: string | null) => void
}) {
    const router = useRouter()
    const queryClient = useQueryClient()
    const initialized = useRef(false)
    const [name, setName] = useState('')
    const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)
    const [draftMarkdown, setDraftMarkdown] = useState(() => createEmptyParadigmMarkdown())
    const [baselineMarkdown, setBaselineMarkdown] = useState(() => createEmptyParadigmMarkdown())
    const [mode, setMode] = useState<CanvasViewMode>('live')
    const [review, setReview] = useState<{ original: string; proposed: string } | null>(null)
    const [railOpen, setRailOpen] = useState(true)
    const [switcherOpen, setSwitcherOpen] = useState(false)
    const [boundDrawerOpen, setBoundDrawerOpen] = useState(false)
    const [setDefaultOnSave, setSetDefaultOnSave] = useState(true)

    const paradigmsQuery = useQuery({
        queryKey: ['doc-creation-paradigms'],
        queryFn: () => api.docCreation.paradigms.list(),
    })
    const detailQuery = useQuery({
        enabled: Boolean(templateId),
        queryKey: ['doc-creation-paradigm', templateId],
        queryFn: () => api.docCreation.paradigms.get(templateId!),
    })
    const boundDocumentsQuery = useQuery({
        enabled: Boolean(templateId),
        queryKey: ['doc-creation-paradigm-documents', templateId],
        queryFn: () => api.docCreation.paradigms.listDocuments(templateId!),
    })

    const versions = useMemo(() => sortVersions(detailQuery.data?.versions ?? []), [detailQuery.data?.versions])
    const template = detailQuery.data?.template ?? null
    const isNew = !templateId
    const dirty = isNew ? Boolean(name.trim()) || draftMarkdown !== baselineMarkdown : draftMarkdown !== baselineMarkdown
    const boundCount = boundDocumentsQuery.data?.total ?? boundDocumentsQuery.data?.documents.length ?? 0
    const title = name.trim() || template?.name || '未命名范式'

    useEffect(() => {
        if (initialized.current) return
        if (!templateId) {
            const empty = createEmptyParadigmMarkdown()
            setName('')
            setDraftMarkdown(empty)
            setBaselineMarkdown(empty)
            setSelectedVersionId(null)
            initialized.current = true
            return
        }
        if (!detailQuery.data) return
        const defaultVersion =
            versions.find((version) => version.id === detailQuery.data.template.default_version_id) ?? versions[0] ?? null
        const markdown = versionMarkdown(defaultVersion, detailQuery.data.template.name)
        setName(detailQuery.data.template.name)
        setDraftMarkdown(markdown)
        setBaselineMarkdown(markdown)
        setSelectedVersionId(defaultVersion?.id ?? null)
        initialized.current = true
    }, [detailQuery.data, templateId, versions])

    const refresh = async (id?: string | null) => {
        await queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigms'] })
        if (id) {
            await queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigm', id] })
            await queryClient.invalidateQueries({ queryKey: ['doc-creation-paradigm-documents', id] })
            await queryClient.invalidateQueries({ queryKey: ['document-template-binding'] })
        }
    }

    const saveMutation = useMutation({
        mutationFn: async () => {
            const trimmedName = title.trim()
            if (!trimmedName) throw new Error('请先填写范式名称')
            if (!templateId) {
                return api.docCreation.paradigms.create({
                    name: trimmedName,
                    body_markdown: draftMarkdown,
                    schema_version: PARADIGM_SCHEMA_VERSION,
                })
            }
            return api.docCreation.paradigms.createVersion(templateId, {
                body_markdown: draftMarkdown,
                schema_version: PARADIGM_SCHEMA_VERSION,
                set_default: setDefaultOnSave,
            })
        },
        onSuccess: async (detail) => {
            const nextVersion = sortVersions(detail.versions)[0] ?? null
            const nextMarkdown = versionMarkdown(nextVersion, detail.template.name)
            setName(detail.template.name)
            setDraftMarkdown(nextMarkdown)
            setBaselineMarkdown(nextMarkdown)
            setSelectedVersionId(nextVersion?.id ?? null)
            setReview(null)
            await refresh(detail.template.id)
            toast.success(templateId ? '新版本已保存' : '范式已创建')
            if (!templateId) onOpenWorkbench(detail.template.id)
        },
        onError: (error) => toast.error(errorMessage(error, '保存范式失败')),
    })

    const setDefaultMutation = useMutation({
        mutationFn: (versionId: string) => {
            if (!templateId) throw new Error('新范式尚未落库')
            return api.docCreation.paradigms.setDefaultVersion(templateId, versionId)
        },
        onSuccess: async () => {
            await refresh(templateId)
            toast.success('默认版本已更新')
        },
        onError: (error) => toast.error(errorMessage(error, '设置默认版本失败')),
    })

    const confirmDiscard = () => !dirty || confirm('当前范式有未保存改动，确定继续？')

    const switchVersion = (versionId: string) => {
        const next = versions.find((version) => version.id === versionId)
        if (!next || !confirmDiscard()) return
        const markdown = versionMarkdown(next, template?.name ?? name)
        setSelectedVersionId(next.id)
        setDraftMarkdown(markdown)
        setBaselineMarkdown(markdown)
        setReview(null)
        setMode('live')
    }

    const openTemplate = (nextTemplateId: string | null) => {
        if (!confirmDiscard()) return
        onOpenWorkbench(nextTemplateId)
    }

    const acceptCandidate = () => {
        if (!review) return
        setDraftMarkdown(review.proposed)
        setReview(null)
        setMode('live')
    }

    const goBack = () => {
        if (!confirmDiscard()) return
        onBack()
    }

    if (templateId && detailQuery.isLoading && !initialized.current) {
        return (
            <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-white">
                <div className="flex h-12 shrink-0 items-center justify-between border-b border-black/[0.08] px-4">
                    <Skeleton className="h-7 w-48 rounded-md" />
                    <Skeleton className="h-7 w-24 rounded-md" />
                </div>
                <div className="flex min-h-0 flex-1">
                    <main className="min-w-0 flex-1 p-6">
                        <Skeleton className="h-full min-h-[520px] rounded-xl" />
                    </main>
                    <aside className="w-[360px] border-l border-black/[0.08] bg-[#fcfcfb] p-4">
                        <Skeleton className="h-full rounded-xl" />
                    </aside>
                </div>
            </div>
        )
    }

    return (
        <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-white">
            <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-black/[0.08] px-4">
                <div className="flex min-w-0 items-center gap-2">
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setSwitcherOpen((value) => !value)}
                            onBlur={() => setTimeout(() => setSwitcherOpen(false), 150)}
                            className="inline-flex max-w-[260px] items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-neutral-800 hover:bg-neutral-100"
                        >
                            <span className="truncate">{title}</span>
                            <ChevronDown className="h-4 w-4 shrink-0 text-neutral-400" />
                        </button>
                        {switcherOpen ? (
                            <div className="absolute left-0 top-full z-30 mt-1 w-72 overflow-hidden rounded-xl border border-black/10 bg-white py-1 shadow-lg">
                                <button
                                    type="button"
                                    onMouseDown={(event) => {
                                        event.preventDefault()
                                        setSwitcherOpen(false)
                                        openTemplate(null)
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-blue-700 hover:bg-blue-50"
                                >
                                    <Plus className="h-4 w-4" />
                                    新建范式
                                </button>
                                <div className="my-1 border-t border-black/[0.06]" />
                                <div className="max-h-72 overflow-auto">
                                    {(paradigmsQuery.data?.paradigms ?? []).map((paradigm) => (
                                        <button
                                            key={paradigm.id}
                                            type="button"
                                            onMouseDown={(event) => {
                                                event.preventDefault()
                                                setSwitcherOpen(false)
                                                openTemplate(paradigm.id)
                                            }}
                                            className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-neutral-50 ${paradigm.id === templateId ? 'text-blue-700' : 'text-neutral-700'}`}
                                        >
                                            <FileText className="h-3.5 w-3.5 shrink-0" />
                                            <span className="flex-1 truncate" title={paradigm.name}>{paradigm.name}</span>
                                            {paradigm.id === templateId ? <Check className="h-3.5 w-3.5 text-blue-600" /> : null}
                                        </button>
                                    ))}
                                    {(paradigmsQuery.data?.paradigms ?? []).length === 0 ? (
                                        <p className="px-3 py-2 text-xs text-neutral-400">暂无范式</p>
                                    ) : null}
                                </div>
                            </div>
                        ) : null}
                    </div>
                    {isNew ? (
                        <Input
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            placeholder="范式名称"
                            className="h-8 w-[180px] shrink border-transparent bg-transparent px-2 text-sm font-medium text-neutral-800 shadow-none hover:bg-neutral-50 focus-visible:border-input"
                        />
                    ) : null}
                    <SaveBadge isNew={isNew} dirty={dirty} saving={saveMutation.isPending} />
                </div>

                <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
                    {!isNew && versions.length > 0 ? (
                        <div className="flex items-center gap-1.5">
                            <Select
                                value={selectedVersionId ?? ''}
                                onChange={(event) => switchVersion(event.target.value)}
                                className="h-8 w-[120px] rounded-md py-1 text-xs"
                                aria-label="版本"
                            >
                                {versions.map((version) => (
                                    <option key={version.id} value={version.id}>
                                        v{version.version_no}
                                        {template?.default_version_id === version.id ? ' 默认' : ''}
                                    </option>
                                ))}
                            </Select>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={!selectedVersionId || template?.default_version_id === selectedVersionId || setDefaultMutation.isPending}
                                isLoading={setDefaultMutation.isPending}
                                onClick={() => selectedVersionId && setDefaultMutation.mutate(selectedVersionId)}
                            >
                                设默认
                            </Button>
                        </div>
                    ) : null}
                    {!isNew ? (
                        <button
                            type="button"
                            onClick={() => setBoundDrawerOpen(true)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-black/10 px-2.5 text-xs text-neutral-600 hover:bg-neutral-50"
                        >
                            <BookOpen className="h-3.5 w-3.5" />
                            绑定文档 {boundCount}
                        </button>
                    ) : null}
                    {!isNew ? (
                        <label className="hidden h-8 items-center gap-1.5 rounded-md border border-black/10 px-2 text-xs text-neutral-500 lg:inline-flex">
                            <input
                                type="checkbox"
                                checked={setDefaultOnSave}
                                onChange={(event) => setSetDefaultOnSave(event.target.checked)}
                                className="h-3.5 w-3.5 rounded border-border"
                            />
                            保存后设默认
                        </label>
                    ) : null}
                    <Button
                        type="button"
                        size="sm"
                        onClick={() => saveMutation.mutate()}
                        isLoading={saveMutation.isPending}
                        disabled={!title.trim() || saveMutation.isPending}
                        className="gap-1.5"
                    >
                        <Save className="h-3.5 w-3.5" />
                        {isNew ? '创建' : '保存'}
                    </Button>
                    <button
                        type="button"
                        onClick={() => setRailOpen((value) => !value)}
                        title="AI 蒸馏对话"
                        className={
                            railOpen
                                ? 'inline-flex h-8 w-8 items-center justify-center rounded-md bg-blue-50 text-blue-700'
                                : 'inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-100'
                        }
                    >
                        <Sparkles className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        onClick={goBack}
                        title="返回画廊"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </button>
                </div>
            </header>

            <div className="flex min-h-0 flex-1">
                <main className="min-w-0 flex-1">
                    <DocCanvas
                        value={draftMarkdown}
                        onChange={setDraftMarkdown}
                        mode={mode}
                        onModeChange={setMode}
                        review={review}
                    />
                </main>

                {railOpen ? (
                    <aside className="flex w-[360px] shrink-0 flex-col border-l border-black/[0.08] bg-[#fcfcfb]">
                        <ParadigmAiRail
                            currentMarkdown={draftMarkdown}
                            hasCandidate={Boolean(review)}
                            onCandidate={(candidateMarkdown) =>
                                setReview({ original: draftMarkdown, proposed: candidateMarkdown })
                            }
                            onAcceptCandidate={acceptCandidate}
                            onDiscardCandidate={() => setReview(null)}
                        />
                    </aside>
                ) : null}
            </div>

            <BoundDocumentsDrawer
                open={boundDrawerOpen}
                documents={boundDocumentsQuery.data?.documents ?? []}
                isLoading={boundDocumentsQuery.isLoading}
                onClose={() => setBoundDrawerOpen(false)}
                onOpenDocument={(id) => router.push(`/doc-collections/${id}`)}
            />
        </div>
    )
}

function SaveBadge({
    isNew,
    dirty,
    saving,
}: {
    isNew: boolean
    dirty: boolean
    saving: boolean
}) {
    if (saving) return <Badge variant="warning">保存中</Badge>
    if (isNew) return <Badge variant="outline">未保存</Badge>
    return <Badge variant={dirty ? 'warning' : 'success'}>{dirty ? '未保存' : '已保存'}</Badge>
}

function ParadigmAiRail({
    currentMarkdown,
    hasCandidate,
    onCandidate,
    onAcceptCandidate,
    onDiscardCandidate,
}: {
    currentMarkdown: string
    hasCandidate: boolean
    onCandidate: (markdown: string) => void
    onAcceptCandidate: () => void
    onDiscardCandidate: () => void
}) {
    const [messages, setMessages] = useState<ParadigmChatMessage[]>([])
    const [draft, setDraft] = useState('')
    const [selectedDocs, setSelectedDocs] = useState<SourceDocumentItem[]>([])
    const [autoSelect, setAutoSelect] = useState(false)
    const [busy, setBusy] = useState(false)
    const listRef = useRef<HTMLDivElement | null>(null)
    const seq = useRef(0)
    const nextId = () => `p${++seq.current}`

    useEffect(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
    }, [messages])

    const patchMessage = (id: string, patch: Partial<ParadigmChatMessage>) => {
        setMessages((prev) => prev.map((message) => (message.id === id ? { ...message, ...patch } : message)))
    }

    const submit = async () => {
        const text = draft.trim()
        if (!text || busy) return
        const userId = nextId()
        const assistantId = nextId()
        const selectedIds = selectedDocs.map((doc) => doc.id)
        setMessages((prev) => [
            ...prev,
            { id: userId, role: 'user', content: text },
            { id: assistantId, role: 'assistant', content: '正在生成候选范式，LLM 调用可能需要 30-90 秒。', status: 'generating' },
        ])
        setDraft('')
        setBusy(true)

        try {
            const response = await api.docCreation.paradigmTurn({
                current_markdown: currentMarkdown,
                message: text,
                ...(selectedIds.length > 0 ? { source_document_ids: selectedIds } : {}),
                ...(selectedIds.length === 0 && autoSelect ? { mode: 'auto' as const } : {}),
            })
            const candidateMarkdown = response.candidate_markdown?.trim()
            if (candidateMarkdown) {
                onCandidate(candidateMarkdown)
            }
            patchMessage(assistantId, {
                status: 'ready',
                content: response.assistant_text || (candidateMarkdown ? '已生成候选范式。' : '本轮没有生成新的候选范式。'),
                selectedSources: response.selected_sources ?? [],
            })
        } catch (error) {
            patchMessage(assistantId, { status: 'error', error: errorMessage(error, '蒸馏失败') })
        } finally {
            setBusy(false)
        }
    }

    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b border-black/[0.06] px-4 py-3">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-semibold text-neutral-800">范式蒸馏对话</span>
            </div>

            {hasCandidate ? (
                <div className="border-b border-amber-200 bg-amber-50 px-3 py-3">
                    <p className="text-sm font-semibold text-amber-900">候选范式待评审</p>
                    <div className="mt-2 flex items-center gap-2">
                        <Button type="button" size="sm" onClick={onAcceptCandidate} className="gap-1.5">
                            <Check className="h-3.5 w-3.5" />
                            采纳
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={onDiscardCandidate}>
                            丢弃
                        </Button>
                    </div>
                </div>
            ) : null}

            <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-auto px-3 py-4">
                {messages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                        <MessageSquarePlus className="h-8 w-8 text-neutral-300" />
                        <p className="text-sm text-neutral-400">用对话蒸馏或精修写作范式</p>
                    </div>
                ) : (
                    messages.map((message) => <ParadigmMessageRow key={message.id} message={message} />)
                )}
            </div>

            <div className="border-t border-black/[0.06] p-3">
                <ParadigmDocumentTray value={selectedDocs} onChange={setSelectedDocs} />
                <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-neutral-400">
                    <span>
                        {selectedDocs.length > 0
                            ? `按已选 ${selectedDocs.length} 篇文档蒸馏`
                            : autoSelect
                                ? '未勾选时让 agent 自选文档'
                                : '未勾选时精修当前 Markdown'}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-neutral-500">
                        <input
                            type="checkbox"
                            checked={autoSelect}
                            disabled={selectedDocs.length > 0 || busy}
                            onChange={(event) => setAutoSelect(event.target.checked)}
                            className="h-3.5 w-3.5 rounded border-border"
                        />
                        自动选材
                    </label>
                </div>
                <div className="mt-2 flex items-end gap-2 rounded-xl border border-black/10 bg-white p-2 focus-within:border-blue-300">
                    <textarea
                        rows={3}
                        value={draft}
                        disabled={busy}
                        onChange={(event) => setDraft(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' && !event.shiftKey) {
                                event.preventDefault()
                                void submit()
                            }
                        }}
                        placeholder="描述要提炼、改写或加强的范式方向"
                        className="min-h-0 flex-1 resize-none bg-transparent px-1 text-sm text-neutral-700 placeholder:text-neutral-300 focus:outline-none disabled:opacity-50"
                    />
                    <button
                        type="button"
                        onClick={() => void submit()}
                        disabled={!draft.trim() || busy}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-900 text-white transition hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400"
                    >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                </div>
            </div>
        </div>
    )
}

function ParadigmMessageRow({ message }: { message: ParadigmChatMessage }) {
    const [sourcesOpen, setSourcesOpen] = useState(false)

    if (message.role === 'user') {
        return (
            <div className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-neutral-900 px-3.5 py-2 text-sm text-white">
                    {message.content}
                </div>
            </div>
        )
    }

    return (
        <div className="rounded-2xl rounded-bl-sm border border-black/[0.06] bg-white px-3.5 py-3">
            {message.status === 'generating' ? (
                <div className="flex items-center gap-2 text-sm text-neutral-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {message.content}
                </div>
            ) : null}
            {message.status === 'ready' ? (
                <div className="space-y-2.5">
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-800">{message.content}</p>
                    {message.selectedSources?.length ? (
                        <div className="border-t border-black/[0.04] pt-2">
                            <button
                                type="button"
                                onClick={() => setSourcesOpen((value) => !value)}
                                className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-700"
                            >
                                {sourcesOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                自动选用的文档：{message.selectedSources.length}
                            </button>
                            {sourcesOpen ? (
                                <div className="mt-2 space-y-2">
                                    {message.selectedSources.map((source) => (
                                        <div key={source.id} className="rounded-lg bg-neutral-50 p-2">
                                            <p className="line-clamp-1 text-xs font-medium text-neutral-700">{source.title}</p>
                                            {source.reason ? (
                                                <p className="mt-1 text-xs leading-relaxed text-neutral-500">{source.reason}</p>
                                            ) : null}
                                        </div>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            ) : null}
            {message.status === 'error' ? (
                <p className="text-sm text-rose-600">{message.error || '蒸馏失败'}</p>
            ) : null}
        </div>
    )
}

function ParadigmDocumentTray({
    value,
    onChange,
}: {
    value: SourceDocumentItem[]
    onChange: (documents: SourceDocumentItem[]) => void
}) {
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState('')
    const [previewId, setPreviewId] = useState<string | null>(null)
    const boxRef = useRef<HTMLDivElement | null>(null)
    const documentsQuery = useQuery({
        queryKey: ['doc-creation-source-documents'],
        queryFn: () => api.docCreation.listSourceDocuments(),
    })
    const documents = documentsQuery.data?.documents ?? []

    useEffect(() => {
        if (!open) return
        const onMouseDown = (event: MouseEvent) => {
            if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false)
        }
        document.addEventListener('mousedown', onMouseDown)
        return () => document.removeEventListener('mousedown', onMouseDown)
    }, [open])

    const selectedIds = useMemo(() => new Set(value.map((doc) => doc.id)), [value])
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return documents
        return documents.filter(
            (document) =>
                document.title.toLowerCase().includes(q) ||
                document.summary.toLowerCase().includes(q) ||
                (document.tags ?? []).some((tag) => tag.toLowerCase().includes(q)),
        )
    }, [documents, search])
    const previewDoc = documents.find((document) => document.id === previewId) ?? filtered[0] ?? null

    const toggle = (document: SourceDocumentItem) => {
        if (selectedIds.has(document.id)) {
            onChange(value.filter((item) => item.id !== document.id))
            return
        }
        onChange([...value, document])
    }

    return (
        <div ref={boxRef} className="relative">
            {value.length > 0 ? (
                <div className="mb-2 flex flex-wrap gap-1.5">
                    {value.map((document) => (
                        <span
                            key={document.id}
                            className="inline-flex max-w-[160px] items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs text-blue-700"
                        >
                            <FileText className="h-3 w-3 shrink-0" />
                            <span className="truncate" title={document.title}>{document.title}</span>
                            <button
                                type="button"
                                onClick={() => onChange(value.filter((item) => item.id !== document.id))}
                                className="shrink-0 opacity-60 hover:opacity-100"
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </span>
                    ))}
                </div>
            ) : null}

            <button
                type="button"
                onClick={() => setOpen((current) => !current)}
                className="inline-flex items-center gap-1 rounded-md border border-black/10 px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-50"
            >
                <AtSign className="h-3.5 w-3.5" />
                浏览文档
            </button>

            {open ? (
                <div className="absolute bottom-full right-0 z-30 mb-2 w-[min(720px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-black/10 bg-white shadow-xl">
                    <div className="border-b border-black/[0.06] p-3">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-300" />
                            <Input
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="搜索文档标题、标签或摘要"
                                className="h-8 pl-9"
                            />
                        </div>
                    </div>
                    <div className="grid max-h-[520px] min-h-[360px] grid-cols-[280px_minmax(0,1fr)]">
                        <div className="min-h-0 border-r border-black/[0.06]">
                            <ScrollArea className="h-full">
                                <div className="space-y-1 p-2">
                                    {documentsQuery.isLoading ? (
                                        <>
                                            <Skeleton className="h-14 rounded-lg" />
                                            <Skeleton className="h-14 rounded-lg" />
                                            <Skeleton className="h-14 rounded-lg" />
                                        </>
                                    ) : filtered.length === 0 ? (
                                        <p className="p-4 text-center text-sm text-neutral-400">没有匹配的文档</p>
                                    ) : (
                                        filtered.map((document) => (
                                            <button
                                                key={document.id}
                                                type="button"
                                                onClick={() => setPreviewId(document.id)}
                                                className={[
                                                    'flex w-full items-start gap-2 rounded-lg border p-2 text-left transition',
                                                    previewDoc?.id === document.id
                                                        ? 'border-neutral-900 bg-neutral-50'
                                                        : 'border-transparent hover:bg-neutral-50',
                                                ].join(' ')}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.has(document.id)}
                                                    onChange={() => toggle(document)}
                                                    onClick={(event) => event.stopPropagation()}
                                                    className="mt-1 h-4 w-4 rounded border-border"
                                                />
                                                <span className="min-w-0 flex-1">
                                                    <span className="line-clamp-1 text-sm font-medium text-neutral-800">
                                                        {document.title}
                                                    </span>
                                                    <span className="mt-1 line-clamp-2 text-xs leading-relaxed text-neutral-400">
                                                        {document.summary.replace(/\s+/g, ' ').slice(0, 120) || '无摘要'}
                                                    </span>
                                                </span>
                                            </button>
                                        ))
                                    )}
                                </div>
                            </ScrollArea>
                        </div>
                        <ScrollArea className="min-h-0">
                            <div className="p-4">
                                {previewDoc ? (
                                    <div>
                                        <div className="mb-3 flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <h4 className="line-clamp-2 text-sm font-semibold text-neutral-800">
                                                    {previewDoc.title}
                                                </h4>
                                                {previewDoc.tags?.length ? (
                                                    <div className="mt-2 flex flex-wrap gap-1">
                                                        {previewDoc.tags.slice(0, 6).map((tag) => (
                                                            <Badge key={tag} variant="outline">#{tag}</Badge>
                                                        ))}
                                                    </div>
                                                ) : null}
                                            </div>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant={selectedIds.has(previewDoc.id) ? 'outline' : 'primary'}
                                                onClick={() => toggle(previewDoc)}
                                            >
                                                {selectedIds.has(previewDoc.id) ? '移除' : '勾选'}
                                            </Button>
                                        </div>
                                        <div className="max-h-[400px] overflow-hidden rounded-lg border border-black/[0.06] bg-neutral-50 p-3">
                                            <MarkdownView
                                                markdown={(previewDoc.summary || '无摘要').slice(0, 3000)}
                                                theme="things"
                                                compact
                                                preview
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <p className="p-6 text-center text-sm text-neutral-400">选择文档查看预览</p>
                                )}
                            </div>
                        </ScrollArea>
                    </div>
                </div>
            ) : null}
        </div>
    )
}

function BoundDocumentsDrawer({
    open,
    documents,
    isLoading,
    onClose,
    onOpenDocument,
}: {
    open: boolean
    documents: BoundParadigmDocument[]
    isLoading: boolean
    onClose: () => void
    onOpenDocument: (id: string) => void
}) {
    if (!open) return null
    return (
        <div className="fixed inset-0 z-40">
            <button type="button" className="absolute inset-0 bg-black/20" aria-label="关闭绑定文档抽屉" onClick={onClose} />
            <aside className="absolute right-0 top-0 flex h-full w-[380px] max-w-[92vw] flex-col border-l border-black/10 bg-white shadow-xl">
                <div className="flex h-12 items-center justify-between border-b border-black/[0.08] px-4">
                    <div>
                        <h3 className="text-sm font-semibold text-neutral-800">绑定文档</h3>
                        <p className="text-xs text-neutral-400">{documents.length} 篇反向绑定</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <ScrollArea className="min-h-0 flex-1">
                    <div className="space-y-2 p-4">
                        {isLoading ? (
                            <>
                                <Skeleton className="h-16 rounded-lg" />
                                <Skeleton className="h-16 rounded-lg" />
                            </>
                        ) : documents.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                                暂无 Document 绑定这份范式。
                            </p>
                        ) : (
                            documents.map((document) => (
                                <button
                                    key={document.id}
                                    type="button"
                                    onClick={() => onOpenDocument(document.id)}
                                    className="w-full rounded-lg border border-border/70 p-3 text-left transition hover:bg-[#fff7dc]/60"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="truncate text-sm font-medium">{document.title}</span>
                                        <Badge variant={document.is_outdated ? 'warning' : 'outline'}>
                                            {document.is_outdated ? '已落后' : `v${document.version_no}`}
                                        </Badge>
                                    </div>
                                    <p className="mt-1 break-all text-[11px] text-muted-foreground">
                                        bound_template_version_id: {document.bound_template_version_id}
                                    </p>
                                </button>
                            ))
                        )}
                    </div>
                </ScrollArea>
            </aside>
        </div>
    )
}

function createEmptyParadigmMarkdown(title = '未命名范式') {
    return `# ${title}

## 总纲
（待填写）

## 谋篇布局
（待填写）

## 格式规范
（待填写）

## 论证范式
（待填写）

## 提纲（可选）
（待填写）

## Agent 元信息（可选）
（待填写）
`
}

function versionMarkdown(version: ParadigmVersion | null | undefined, title: string) {
    if (version?.body_markdown?.trim()) return version.body_markdown
    return paradigmToMarkdown(version?.paradigm, title)
}

function paradigmToMarkdown(paradigm: ParadigmDoc | undefined, title: string) {
    if (!paradigm) return createEmptyParadigmMarkdown(title || '未命名范式')
    return [
        `# ${title || '未命名范式'}`,
        '',
        '## 总纲',
        paradigm.guidance || '',
        '',
        '## 谋篇布局',
        joinBlocks([
            paradigm.structure_paradigm?.summary,
            bulletList(paradigm.structure_paradigm?.progression),
            bulletList(paradigm.structure_paradigm?.section_roles?.map((role) => `${role.title || '未命名章节'}：${role.purpose || ''}`)),
        ]),
        '',
        '## 格式规范',
        joinBlocks([
            paradigm.format_rules?.summary,
            bulletList([
                ...(paradigm.format_rules?.tone ?? []).map((item) => `语气：${item}`),
                paradigm.format_rules?.heading_style ? `标题：${paradigm.format_rules.heading_style}` : '',
                paradigm.format_rules?.paragraph_style ? `段落：${paradigm.format_rules.paragraph_style}` : '',
                paradigm.format_rules?.lists_tables ? `列表/表格：${paradigm.format_rules.lists_tables}` : '',
                ...(paradigm.format_rules?.must ?? []).map((item) => `必须：${item}`),
                ...(paradigm.format_rules?.avoid ?? []).map((item) => `避免：${item}`),
            ]),
        ]),
        '',
        '## 论证范式',
        joinBlocks([
            paradigm.reasoning_pattern?.summary,
            bulletList([
                ...(paradigm.reasoning_pattern?.claim_flow ?? []).map((item) => `论点流：${item}`),
                ...(paradigm.reasoning_pattern?.evidence_policy ?? []).map((item) => `证据：${item}`),
                paradigm.reasoning_pattern?.tradeoff_style ? `取舍：${paradigm.reasoning_pattern.tradeoff_style}` : '',
                paradigm.reasoning_pattern?.counterargument_handling ? `反方处理：${paradigm.reasoning_pattern.counterargument_handling}` : '',
            ]),
        ]),
        '',
        '## 提纲（可选）',
        paradigm.outline?.enabled
            ? bulletList(paradigm.outline.sections?.map((section) => `H${section.level || 2} ${section.title || '未命名章节'}：${section.purpose || ''}`))
            : '',
        '',
        '## Agent 元信息（可选）',
        joinBlocks([
            paradigm.agent_meta?.summary,
            bulletList([
                ...(paradigm.agent_meta?.applicability?.use_when ?? []).map((item) => `适用：${item}`),
                ...(paradigm.agent_meta?.applicability?.avoid_when ?? []).map((item) => `避免：${item}`),
                ...(paradigm.agent_meta?.constraints?.must ?? []).map((item) => `必须：${item}`),
                ...(paradigm.agent_meta?.constraints?.should ?? []).map((item) => `建议：${item}`),
                ...(paradigm.agent_meta?.constraints?.avoid ?? []).map((item) => `避免：${item}`),
                ...(paradigm.agent_meta?.style_profile?.tone ?? []).map((item) => `语气：${item}`),
                ...(paradigm.agent_meta?.style_profile?.format ?? []).map((item) => `格式：${item}`),
                ...(paradigm.agent_meta?.style_profile?.evidence ?? []).map((item) => `证据：${item}`),
            ]),
        ]),
        '',
    ].join('\n')
}

function bulletList(items?: Array<string | undefined>) {
    const clean = (items ?? []).map((item) => item?.trim()).filter(Boolean)
    return clean.map((item) => `- ${item}`).join('\n')
}

function joinBlocks(blocks: Array<string | undefined>) {
    return blocks.map((block) => block?.trim()).filter(Boolean).join('\n\n')
}

function paradigmMarkdownSummary(markdown?: string) {
    for (const line of (markdown ?? '').split('\n')) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        return trimmed.replace(/^[-*]\s+/, '').slice(0, 180)
    }
    return ''
}

function sortVersions(versions: ParadigmVersion[]) {
    return [...versions].sort((a, b) => b.version_no - a.version_no)
}

function errorMessage(error: unknown, fallback: string) {
    if (error instanceof Error && error.message) return error.message
    return fallback
}
