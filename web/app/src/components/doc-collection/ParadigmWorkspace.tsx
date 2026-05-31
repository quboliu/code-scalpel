'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    ArrowLeft,
    AtSign,
    BookOpen,
    Bot,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Eye,
    FileText,
    Layers3,
    ListChecks,
    Loader2,
    MessageSquarePlus,
    Pencil,
    Plus,
    Save,
    Search,
    Send,
    Sparkles,
    Trash2,
    X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type BoundParadigmDocument,
    type ParadigmAgentMove,
    type ParadigmDoc,
    type ParadigmListItem,
    type ParadigmOutlineSection,
    type ParadigmSectionRole,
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
import { Textarea } from '@/components/ui/textarea'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { coverGradient } from '@/lib/tag-color'

type WorkspaceState =
    | { view: 'gallery' }
    | { view: 'workbench'; templateId: string | null }

type CanvasMode = 'preview' | 'edit'

type ParadigmSectionKey =
    | 'guidance'
    | 'structure'
    | 'format'
    | 'reasoning'
    | 'outline'
    | 'agent'

type ParadigmChatMessage = {
    id: string
    role: 'user' | 'assistant'
    content: string
    status?: 'generating' | 'ready' | 'error'
    selectedSources?: ParadigmTurnSelectedSource[]
    error?: string
}

const DEFAULT_PRIORITY = ['reasoning_pattern', 'structure_paradigm', 'format_rules', 'outline']

const SECTION_TITLES: Record<ParadigmSectionKey, string> = {
    guidance: 'guidance 总纲',
    structure: 'structure_paradigm',
    format: 'format_rules',
    reasoning: 'reasoning_pattern',
    outline: 'outline',
    agent: 'agent_meta',
}

const DEFAULT_OPEN_SECTIONS: Record<ParadigmSectionKey, boolean> = {
    guidance: true,
    structure: true,
    format: true,
    reasoning: true,
    outline: true,
    agent: true,
}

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
            const guidance = paradigm.default_version?.paradigm?.guidance ?? ''
            return (
                paradigm.name.toLowerCase().includes(q) ||
                paradigm.slug.toLowerCase().includes(q) ||
                (paradigm.description ?? '').toLowerCase().includes(q) ||
                guidance.toLowerCase().includes(q)
            )
        })
    }, [paradigms, search])

    return (
        <div className="space-y-5">
            <header className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold tracking-tight text-foreground">写作范式</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        以卡片浏览范式，进入工作台后用对话蒸馏或精修。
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
                    placeholder="搜索范式名称、slug 或 guidance"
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
    const guidance = paradigm.default_version?.paradigm?.guidance || paradigm.description || paradigm.slug

    return (
        <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_3px_rgba(0,0,0,0.05)] transition-all duration-200 hover:-translate-y-1 hover:border-border/90 hover:shadow-[0_8px_24px_rgba(0,0,0,0.12)]">
            <button
                type="button"
                onClick={onOpen}
                className="flex h-full min-h-[236px] flex-col text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
                <div
                    className="relative flex h-[88px] items-center justify-center border-b border-border/30"
                    style={{
                        background: `linear-gradient(${grad.angle}deg, ${grad.from} 0%, ${grad.to} 100%)`,
                    }}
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
                        {guidance || '未提供 guidance 摘要'}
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
    onOpenWorkbench: (templateId: string) => void
}) {
    const router = useRouter()
    const queryClient = useQueryClient()
    const initialized = useRef(false)
    const [name, setName] = useState('')
    const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)
    const [draftParadigm, setDraftParadigm] = useState<ParadigmDoc>(() => createEmptyParadigm())
    const [baselineParadigm, setBaselineParadigm] = useState(() => stableStringify(createEmptyParadigm()))
    const [candidate, setCandidate] = useState<ParadigmDoc | null>(null)
    const [canvasMode, setCanvasMode] = useState<CanvasMode>('preview')
    const [railOpen, setRailOpen] = useState(true)
    const [boundDrawerOpen, setBoundDrawerOpen] = useState(false)
    const [setDefaultOnSave, setSetDefaultOnSave] = useState(true)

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
    const dirty = isNew
        ? Boolean(name.trim()) || stableStringify(draftParadigm) !== baselineParadigm
        : stableStringify(draftParadigm) !== baselineParadigm
    const boundCount = boundDocumentsQuery.data?.total ?? boundDocumentsQuery.data?.documents.length ?? 0

    useEffect(() => {
        if (initialized.current) return
        if (!templateId) {
            const empty = createEmptyParadigm()
            setName('')
            setDraftParadigm(empty)
            setBaselineParadigm(stableStringify(empty))
            setSelectedVersionId(null)
            initialized.current = true
            return
        }
        if (!detailQuery.data) return
        const defaultVersion =
            versions.find((version) => version.id === detailQuery.data.template.default_version_id) ?? versions[0] ?? null
        const paradigm = normalizeParadigm(defaultVersion?.paradigm)
        setName(detailQuery.data.template.name)
        setDraftParadigm(paradigm)
        setBaselineParadigm(stableStringify(paradigm))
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
            const title = name.trim()
            if (!title) throw new Error('请先填写范式名称')
            const paradigm = normalizeParadigm(draftParadigm)
            if (!templateId) {
                return api.docCreation.paradigms.create({ name: title, paradigm })
            }
            return api.docCreation.paradigms.createVersion(templateId, {
                paradigm,
                set_default: setDefaultOnSave,
            })
        },
        onSuccess: async (detail) => {
            const nextVersion = sortVersions(detail.versions)[0] ?? null
            const nextParadigm = normalizeParadigm(nextVersion?.paradigm ?? draftParadigm)
            setName(detail.template.name)
            setDraftParadigm(nextParadigm)
            setBaselineParadigm(stableStringify(nextParadigm))
            setSelectedVersionId(nextVersion?.id ?? null)
            setCandidate(null)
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

    const switchVersion = (versionId: string) => {
        const next = versions.find((version) => version.id === versionId)
        if (!next) return
        if (dirty && !confirm('切换版本会丢弃当前未保存草稿，确定继续？')) return
        const nextParadigm = normalizeParadigm(next.paradigm)
        setSelectedVersionId(next.id)
        setDraftParadigm(nextParadigm)
        setBaselineParadigm(stableStringify(nextParadigm))
        setCandidate(null)
        setCanvasMode('preview')
    }

    const acceptCandidate = () => {
        if (!candidate) return
        setDraftParadigm(normalizeParadigm(candidate))
        setCandidate(null)
        setCanvasMode('edit')
    }

    const goBack = () => {
        if (dirty && !confirm('当前范式有未保存改动，确定返回画廊？')) return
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
                    <button
                        type="button"
                        onClick={goBack}
                        title="返回画廊"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800"
                    >
                        <ArrowLeft className="h-4 w-4" />
                    </button>
                    <Input
                        value={name}
                        readOnly={!isNew}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="未命名范式"
                        className="h-8 w-[180px] shrink border-transparent bg-transparent px-2 text-sm font-medium text-neutral-800 shadow-none hover:bg-neutral-50 focus-visible:border-input read-only:cursor-default read-only:hover:bg-transparent"
                    />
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
                        disabled={!name.trim() || saveMutation.isPending}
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
                </div>
            </header>

            <div className="flex min-h-0 flex-1">
                <main className="min-w-0 flex-1">
                    <ParadigmCanvas
                        value={draftParadigm}
                        onChange={setDraftParadigm}
                        mode={canvasMode}
                        onModeChange={setCanvasMode}
                        candidate={candidate}
                        onAcceptCandidate={acceptCandidate}
                        onDiscardCandidate={() => setCandidate(null)}
                    />
                </main>

                {railOpen && (
                    <aside className="flex w-[360px] shrink-0 flex-col border-l border-black/[0.08] bg-[#fcfcfb]">
                        <ParadigmAiRail
                            currentParadigm={draftParadigm}
                            onCandidate={setCandidate}
                        />
                    </aside>
                )}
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

function ParadigmCanvas({
    value,
    onChange,
    mode,
    onModeChange,
    candidate,
    onAcceptCandidate,
    onDiscardCandidate,
}: {
    value: ParadigmDoc
    onChange: (value: ParadigmDoc) => void
    mode: CanvasMode
    onModeChange: (mode: CanvasMode) => void
    candidate: ParadigmDoc | null
    onAcceptCandidate: () => void
    onDiscardCandidate: () => void
}) {
    const [openSections, setOpenSections] = useState<Record<ParadigmSectionKey, boolean>>(DEFAULT_OPEN_SECTIONS)

    const toggleSection = (key: ParadigmSectionKey) => {
        setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))
    }

    return (
        <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-black/[0.06] px-3 py-2">
                <div className="flex items-center gap-2 text-xs text-neutral-500">
                    {candidate ? <Badge variant="warning">有 AI 候选</Badge> : null}
                </div>
                <div className="inline-flex overflow-hidden rounded-lg border border-black/10 text-xs">
                    <button
                        type="button"
                        onClick={() => onModeChange('preview')}
                        className={
                            mode === 'preview'
                                ? 'inline-flex items-center gap-1.5 bg-neutral-900 px-3 py-1.5 font-medium text-white'
                                : 'inline-flex items-center gap-1.5 bg-white px-3 py-1.5 text-neutral-500 hover:bg-neutral-50'
                        }
                    >
                        <Eye className="h-3.5 w-3.5" />
                        预览
                    </button>
                    <button
                        type="button"
                        onClick={() => onModeChange('edit')}
                        className={
                            mode === 'edit'
                                ? 'inline-flex items-center gap-1.5 bg-neutral-900 px-3 py-1.5 font-medium text-white'
                                : 'inline-flex items-center gap-1.5 bg-white px-3 py-1.5 text-neutral-500 hover:bg-neutral-50'
                        }
                    >
                        <Pencil className="h-3.5 w-3.5" />
                        编辑
                    </button>
                </div>
            </div>

            <ScrollArea className="min-h-0 flex-1">
                <div className="mx-auto max-w-4xl px-4 py-5">
                    {candidate ? (
                        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 shadow-sm">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <p className="text-sm font-semibold text-amber-900">AI 候选范式</p>
                                    <p className="mt-0.5 line-clamp-1 text-xs text-amber-800">
                                        {candidate.guidance || candidate.agent_meta?.summary || '来自本轮对话的候选 paradigm'}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Button type="button" size="sm" onClick={onAcceptCandidate} className="gap-1.5">
                                        <Check className="h-3.5 w-3.5" />
                                        采纳
                                    </Button>
                                    <Button type="button" size="sm" variant="outline" onClick={onDiscardCandidate}>
                                        丢弃
                                    </Button>
                                </div>
                            </div>
                        </div>
                    ) : null}

                    {mode === 'preview' ? (
                        <ParadigmPreview paradigm={value} />
                    ) : (
                        <ParadigmEditor
                            paradigm={value}
                            onChange={onChange}
                            openSections={openSections}
                            onToggleSection={toggleSection}
                        />
                    )}
                </div>
            </ScrollArea>
        </div>
    )
}

function ParadigmPreview({ paradigm }: { paradigm: ParadigmDoc }) {
    return (
        <article className="space-y-4">
            <ReadSection icon={<Sparkles className="h-4 w-4" />} title={SECTION_TITLES.guidance}>
                <Paragraph>{paradigm.guidance || '未提供 guidance。'}</Paragraph>
            </ReadSection>

            <ReadSection icon={<Layers3 className="h-4 w-4" />} title={SECTION_TITLES.structure}>
                <Paragraph>{paradigm.structure_paradigm.summary || '未提供 summary。'}</Paragraph>
                <PreviewGroup label="推进顺序">
                    <BulletList items={paradigm.structure_paradigm.progression} />
                </PreviewGroup>
                <PreviewGroup label="章节角色">
                    <SectionRolesPreview roles={paradigm.structure_paradigm.section_roles} />
                </PreviewGroup>
            </ReadSection>

            <ReadSection icon={<ListChecks className="h-4 w-4" />} title={SECTION_TITLES.format}>
                <Paragraph>{paradigm.format_rules.summary || '未提供 summary。'}</Paragraph>
                <PreviewGroup label="语气">
                    <InlineItems items={paradigm.format_rules.tone} />
                </PreviewGroup>
                <KeyValue label="标题风格" value={paradigm.format_rules.heading_style} />
                <KeyValue label="段落风格" value={paradigm.format_rules.paragraph_style} />
                <KeyValue label="列表 / 表格" value={paradigm.format_rules.lists_tables} />
                <ThreeLists
                    labels={['必须', '避免']}
                    lists={[paradigm.format_rules.must, paradigm.format_rules.avoid]}
                />
            </ReadSection>

            <ReadSection icon={<Bot className="h-4 w-4" />} title={SECTION_TITLES.reasoning}>
                <Paragraph>{paradigm.reasoning_pattern.summary || '未提供 summary。'}</Paragraph>
                <PreviewGroup label="论点流">
                    <BulletList items={paradigm.reasoning_pattern.claim_flow} />
                </PreviewGroup>
                <PreviewGroup label="证据策略">
                    <BulletList items={paradigm.reasoning_pattern.evidence_policy} />
                </PreviewGroup>
                <KeyValue label="取舍方式" value={paradigm.reasoning_pattern.tradeoff_style} />
                <KeyValue label="反方处理" value={paradigm.reasoning_pattern.counterargument_handling} />
            </ReadSection>

            <ReadSection icon={<FileText className="h-4 w-4" />} title={SECTION_TITLES.outline}>
                {paradigm.outline?.enabled ? (
                    <OutlinePreview sections={paradigm.outline.sections} />
                ) : (
                    <Paragraph>outline 未启用。</Paragraph>
                )}
            </ReadSection>

            <ReadSection icon={<CheckCircle2 className="h-4 w-4" />} title={SECTION_TITLES.agent}>
                <Paragraph>{paradigm.agent_meta.summary || '未提供 summary。'}</Paragraph>
                <div className="grid gap-4 md:grid-cols-2">
                    <PreviewGroup label="use_when">
                        <BulletList items={paradigm.agent_meta.applicability.use_when} />
                    </PreviewGroup>
                    <PreviewGroup label="avoid_when">
                        <BulletList items={paradigm.agent_meta.applicability.avoid_when} />
                    </PreviewGroup>
                    <PreviewGroup label="priority">
                        <InlineItems items={paradigm.agent_meta.priority} />
                    </PreviewGroup>
                    <PreviewGroup label="review_checklist">
                        <BulletList items={paradigm.agent_meta.review_checklist} />
                    </PreviewGroup>
                </div>
                <ThreeLists
                    labels={['must', 'should', 'avoid']}
                    lists={[
                        paradigm.agent_meta.constraints.must,
                        paradigm.agent_meta.constraints.should,
                        paradigm.agent_meta.constraints.avoid,
                    ]}
                />
                <ThreeLists
                    labels={['tone', 'format', 'evidence']}
                    lists={[
                        paradigm.agent_meta.style_profile.tone,
                        paradigm.agent_meta.style_profile.format,
                        paradigm.agent_meta.style_profile.evidence,
                    ]}
                />
                {paradigm.agent_meta.moves?.length ? (
                    <PreviewGroup label="moves">
                        <div className="grid gap-2 md:grid-cols-2">
                            {paradigm.agent_meta.moves.map((move, index) => (
                                <div key={`${move.id}-${index}`} className="rounded-lg border border-black/[0.08] p-3">
                                    <p className="text-sm font-medium text-neutral-800">{move.id || '未命名 move'}</p>
                                    <p className="mt-1 text-xs leading-relaxed text-neutral-500">{move.goal || '未提供 goal'}</p>
                                </div>
                            ))}
                        </div>
                    </PreviewGroup>
                ) : null}
            </ReadSection>
        </article>
    )
}

function ParadigmEditor({
    paradigm,
    onChange,
    openSections,
    onToggleSection,
}: {
    paradigm: ParadigmDoc
    onChange: (value: ParadigmDoc) => void
    openSections: Record<ParadigmSectionKey, boolean>
    onToggleSection: (key: ParadigmSectionKey) => void
}) {
    const patch = (next: Partial<ParadigmDoc>) => onChange(normalizeParadigm({ ...paradigm, ...next }))
    const patchStructure = (next: Partial<ParadigmDoc['structure_paradigm']>) =>
        patch({ structure_paradigm: { ...paradigm.structure_paradigm, ...next } })
    const patchFormat = (next: Partial<ParadigmDoc['format_rules']>) =>
        patch({ format_rules: { ...paradigm.format_rules, ...next } })
    const patchReasoning = (next: Partial<ParadigmDoc['reasoning_pattern']>) =>
        patch({ reasoning_pattern: { ...paradigm.reasoning_pattern, ...next } })
    const patchOutline = (next: Partial<NonNullable<ParadigmDoc['outline']>>) =>
        patch({ outline: { enabled: paradigm.outline?.enabled ?? false, sections: paradigm.outline?.sections ?? [], ...next } })
    const patchAgent = (next: Partial<ParadigmDoc['agent_meta']>) =>
        patch({ agent_meta: normalizeParadigm({ ...paradigm, agent_meta: { ...paradigm.agent_meta, ...next } }).agent_meta })

    return (
        <div className="space-y-3">
            <EditorSection
                icon={<Sparkles className="h-4 w-4" />}
                title={SECTION_TITLES.guidance}
                open={openSections.guidance}
                onToggle={() => onToggleSection('guidance')}
            >
                <Textarea
                    value={paradigm.guidance}
                    onChange={(event) => patch({ guidance: event.target.value })}
                    rows={5}
                    placeholder="写这套范式的总纲、适用语境与核心方法论"
                />
            </EditorSection>

            <EditorSection
                icon={<Layers3 className="h-4 w-4" />}
                title={SECTION_TITLES.structure}
                open={openSections.structure}
                onToggle={() => onToggleSection('structure')}
            >
                <FieldLabel label="summary">
                    <Textarea
                        value={paradigm.structure_paradigm.summary}
                        onChange={(event) => patchStructure({ summary: event.target.value })}
                        rows={3}
                    />
                </FieldLabel>
                <FieldLabel label="progression">
                    <StringListEditor
                        items={paradigm.structure_paradigm.progression}
                        onChange={(items) => patchStructure({ progression: items })}
                        placeholder="新增推进步骤"
                    />
                </FieldLabel>
                <FieldLabel label="section_roles">
                    <SectionRolesEditor
                        roles={paradigm.structure_paradigm.section_roles}
                        onChange={(roles) => patchStructure({ section_roles: roles })}
                    />
                </FieldLabel>
            </EditorSection>

            <EditorSection
                icon={<ListChecks className="h-4 w-4" />}
                title={SECTION_TITLES.format}
                open={openSections.format}
                onToggle={() => onToggleSection('format')}
            >
                <FieldLabel label="summary">
                    <Textarea
                        value={paradigm.format_rules.summary}
                        onChange={(event) => patchFormat({ summary: event.target.value })}
                        rows={3}
                    />
                </FieldLabel>
                <div className="grid gap-4 md:grid-cols-2">
                    <FieldLabel label="tone">
                        <StringListEditor
                            items={paradigm.format_rules.tone}
                            onChange={(items) => patchFormat({ tone: items })}
                            placeholder="新增语气"
                        />
                    </FieldLabel>
                    <FieldLabel label="must">
                        <StringListEditor
                            items={paradigm.format_rules.must}
                            onChange={(items) => patchFormat({ must: items })}
                            placeholder="新增必须规则"
                        />
                    </FieldLabel>
                    <FieldLabel label="avoid">
                        <StringListEditor
                            items={paradigm.format_rules.avoid}
                            onChange={(items) => patchFormat({ avoid: items })}
                            placeholder="新增避免事项"
                        />
                    </FieldLabel>
                    <FieldLabel label="lists_tables">
                        <Textarea
                            value={paradigm.format_rules.lists_tables}
                            onChange={(event) => patchFormat({ lists_tables: event.target.value })}
                            rows={4}
                        />
                    </FieldLabel>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                    <FieldLabel label="heading_style">
                        <Input
                            value={paradigm.format_rules.heading_style}
                            onChange={(event) => patchFormat({ heading_style: event.target.value })}
                        />
                    </FieldLabel>
                    <FieldLabel label="paragraph_style">
                        <Input
                            value={paradigm.format_rules.paragraph_style}
                            onChange={(event) => patchFormat({ paragraph_style: event.target.value })}
                        />
                    </FieldLabel>
                </div>
            </EditorSection>

            <EditorSection
                icon={<Bot className="h-4 w-4" />}
                title={SECTION_TITLES.reasoning}
                open={openSections.reasoning}
                onToggle={() => onToggleSection('reasoning')}
            >
                <FieldLabel label="summary">
                    <Textarea
                        value={paradigm.reasoning_pattern.summary}
                        onChange={(event) => patchReasoning({ summary: event.target.value })}
                        rows={3}
                    />
                </FieldLabel>
                <div className="grid gap-4 md:grid-cols-2">
                    <FieldLabel label="claim_flow">
                        <StringListEditor
                            items={paradigm.reasoning_pattern.claim_flow}
                            onChange={(items) => patchReasoning({ claim_flow: items })}
                            placeholder="新增论证步骤"
                        />
                    </FieldLabel>
                    <FieldLabel label="evidence_policy">
                        <StringListEditor
                            items={paradigm.reasoning_pattern.evidence_policy}
                            onChange={(items) => patchReasoning({ evidence_policy: items })}
                            placeholder="新增证据策略"
                        />
                    </FieldLabel>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                    <FieldLabel label="tradeoff_style">
                        <Input
                            value={paradigm.reasoning_pattern.tradeoff_style}
                            onChange={(event) => patchReasoning({ tradeoff_style: event.target.value })}
                        />
                    </FieldLabel>
                    <FieldLabel label="counterargument_handling">
                        <Input
                            value={paradigm.reasoning_pattern.counterargument_handling}
                            onChange={(event) => patchReasoning({ counterargument_handling: event.target.value })}
                        />
                    </FieldLabel>
                </div>
            </EditorSection>

            <EditorSection
                icon={<FileText className="h-4 w-4" />}
                title={SECTION_TITLES.outline}
                open={openSections.outline}
                onToggle={() => onToggleSection('outline')}
            >
                <label className="inline-flex items-center gap-2 text-sm text-neutral-700">
                    <input
                        type="checkbox"
                        checked={paradigm.outline?.enabled ?? false}
                        onChange={(event) => patchOutline({ enabled: event.target.checked })}
                        className="h-4 w-4 rounded border-border"
                    />
                    启用 outline
                </label>
                <OutlineEditor
                    sections={paradigm.outline?.sections ?? []}
                    onChange={(sections) => patchOutline({ sections })}
                />
            </EditorSection>

            <EditorSection
                icon={<CheckCircle2 className="h-4 w-4" />}
                title={SECTION_TITLES.agent}
                open={openSections.agent}
                onToggle={() => onToggleSection('agent')}
            >
                <FieldLabel label="summary">
                    <Textarea
                        value={paradigm.agent_meta.summary}
                        onChange={(event) => patchAgent({ summary: event.target.value })}
                        rows={3}
                    />
                </FieldLabel>
                <div className="grid gap-4 md:grid-cols-2">
                    <FieldLabel label="use_when">
                        <StringListEditor
                            items={paradigm.agent_meta.applicability.use_when}
                            onChange={(items) =>
                                patchAgent({
                                    applicability: { ...paradigm.agent_meta.applicability, use_when: items },
                                })
                            }
                            placeholder="新增适用场景"
                        />
                    </FieldLabel>
                    <FieldLabel label="avoid_when">
                        <StringListEditor
                            items={paradigm.agent_meta.applicability.avoid_when}
                            onChange={(items) =>
                                patchAgent({
                                    applicability: { ...paradigm.agent_meta.applicability, avoid_when: items },
                                })
                            }
                            placeholder="新增不适用场景"
                        />
                    </FieldLabel>
                    <FieldLabel label="priority">
                        <StringListEditor
                            items={paradigm.agent_meta.priority}
                            onChange={(items) => patchAgent({ priority: items.length ? items : DEFAULT_PRIORITY })}
                            placeholder="新增优先级字段"
                        />
                    </FieldLabel>
                    <FieldLabel label="review_checklist">
                        <StringListEditor
                            items={paradigm.agent_meta.review_checklist ?? []}
                            onChange={(items) => patchAgent({ review_checklist: items })}
                            placeholder="新增检查项"
                        />
                    </FieldLabel>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                    <FieldLabel label="constraints.must">
                        <StringListEditor
                            items={paradigm.agent_meta.constraints.must}
                            onChange={(items) =>
                                patchAgent({ constraints: { ...paradigm.agent_meta.constraints, must: items } })
                            }
                            placeholder="新增 must"
                        />
                    </FieldLabel>
                    <FieldLabel label="constraints.should">
                        <StringListEditor
                            items={paradigm.agent_meta.constraints.should}
                            onChange={(items) =>
                                patchAgent({ constraints: { ...paradigm.agent_meta.constraints, should: items } })
                            }
                            placeholder="新增 should"
                        />
                    </FieldLabel>
                    <FieldLabel label="constraints.avoid">
                        <StringListEditor
                            items={paradigm.agent_meta.constraints.avoid}
                            onChange={(items) =>
                                patchAgent({ constraints: { ...paradigm.agent_meta.constraints, avoid: items } })
                            }
                            placeholder="新增 avoid"
                        />
                    </FieldLabel>
                    <FieldLabel label="style_profile.tone">
                        <StringListEditor
                            items={paradigm.agent_meta.style_profile.tone}
                            onChange={(items) =>
                                patchAgent({ style_profile: { ...paradigm.agent_meta.style_profile, tone: items } })
                            }
                            placeholder="新增 tone"
                        />
                    </FieldLabel>
                    <FieldLabel label="style_profile.format">
                        <StringListEditor
                            items={paradigm.agent_meta.style_profile.format}
                            onChange={(items) =>
                                patchAgent({ style_profile: { ...paradigm.agent_meta.style_profile, format: items } })
                            }
                            placeholder="新增 format"
                        />
                    </FieldLabel>
                    <FieldLabel label="style_profile.evidence">
                        <StringListEditor
                            items={paradigm.agent_meta.style_profile.evidence}
                            onChange={(items) =>
                                patchAgent({ style_profile: { ...paradigm.agent_meta.style_profile, evidence: items } })
                            }
                            placeholder="新增 evidence"
                        />
                    </FieldLabel>
                </div>
                <FieldLabel label="moves">
                    <MovesEditor
                        moves={paradigm.agent_meta.moves ?? []}
                        onChange={(moves) => patchAgent({ moves })}
                    />
                </FieldLabel>
            </EditorSection>
        </div>
    )
}

function ParadigmAiRail({
    currentParadigm,
    onCandidate,
}: {
    currentParadigm: ParadigmDoc
    onCandidate: (paradigm: ParadigmDoc) => void
}) {
    const [messages, setMessages] = useState<ParadigmChatMessage[]>([])
    const [draft, setDraft] = useState('')
    const [selectedDocs, setSelectedDocs] = useState<SourceDocumentItem[]>([])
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
            { id: assistantId, role: 'assistant', content: '正在蒸馏范式，LLM 调用可能需要 30-90 秒。', status: 'generating' },
        ])
        setDraft('')
        setBusy(true)

        try {
            const requestParadigm = hasParadigmContent(currentParadigm) ? currentParadigm : undefined
            const response = await api.docCreation.paradigmTurn({
                message: text,
                ...(requestParadigm ? { current_paradigm: requestParadigm } : {}),
                ...(selectedIds.length > 0 ? { source_document_ids: selectedIds } : { mode: 'auto' as const }),
            })
            onCandidate(normalizeParadigm(response.candidate_paradigm))
            patchMessage(assistantId, {
                status: 'ready',
                content: response.assistant_text || '已生成候选范式。',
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
                <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-400">
                    <span>{selectedDocs.length > 0 ? `按已选 ${selectedDocs.length} 篇文档蒸馏` : '未选文档时走自动选择'}</span>
                    {busy ? <span className="text-amber-600">生成中</span> : null}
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

function EditorSection({
    icon,
    title,
    open,
    onToggle,
    children,
}: {
    icon: ReactNode
    title: string
    open: boolean
    onToggle: () => void
    children: ReactNode
}) {
    return (
        <section className="rounded-xl border border-black/[0.08] bg-white shadow-sm">
            <button
                type="button"
                onClick={onToggle}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
            >
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-800">
                    {icon}
                    {title}
                </span>
                {open ? <ChevronDown className="h-4 w-4 text-neutral-400" /> : <ChevronRight className="h-4 w-4 text-neutral-400" />}
            </button>
            {open ? <div className="space-y-4 border-t border-black/[0.06] p-4">{children}</div> : null}
        </section>
    )
}

function ReadSection({
    icon,
    title,
    children,
}: {
    icon: ReactNode
    title: string
    children: ReactNode
}) {
    return (
        <section className="rounded-xl border border-black/[0.08] bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
                {icon}
                {title}
            </h3>
            <div className="mt-4 space-y-4">{children}</div>
        </section>
    )
}

function FieldLabel({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className="block space-y-1.5">
            <span className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</span>
            {children}
        </label>
    )
}

function StringListEditor({
    items,
    onChange,
    placeholder,
}: {
    items: string[]
    onChange: (items: string[]) => void
    placeholder: string
}) {
    const clean = items.length ? items : ['']
    const update = (index: number, value: string) => {
        const next = [...clean]
        next[index] = value
        onChange(trimTrailingEmpty(next))
    }
    const remove = (index: number) => onChange(clean.filter((_, itemIndex) => itemIndex !== index).filter(Boolean))
    return (
        <div className="space-y-2">
            {clean.map((item, index) => (
                <div key={index} className="flex items-center gap-2">
                    <Input
                        value={item}
                        onChange={(event) => update(index, event.target.value)}
                        placeholder={placeholder}
                        className="h-8"
                    />
                    <button
                        type="button"
                        onClick={() => remove(index)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ))}
            <Button type="button" size="sm" variant="outline" onClick={() => onChange([...clean.filter(Boolean), ''])} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" />
                添加
            </Button>
        </div>
    )
}

function SectionRolesEditor({
    roles,
    onChange,
}: {
    roles: ParadigmSectionRole[]
    onChange: (roles: ParadigmSectionRole[]) => void
}) {
    const clean = roles.length ? roles : [{ title: '', purpose: '', must_include: [], avoid: [] }]
    const update = (index: number, patch: Partial<ParadigmSectionRole>) => {
        const next = [...clean]
        next[index] = { ...next[index], ...patch }
        onChange(next)
    }
    const remove = (index: number) => onChange(clean.filter((_, itemIndex) => itemIndex !== index))
    return (
        <div className="space-y-3">
            {clean.map((role, index) => (
                <div key={index} className="space-y-3 rounded-lg border border-black/[0.08] p-3">
                    <div className="flex items-center gap-2">
                        <Input
                            value={role.title}
                            onChange={(event) => update(index, { title: event.target.value })}
                            placeholder="章节角色标题"
                            className="h-8"
                        />
                        <button
                            type="button"
                            onClick={() => remove(index)}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </button>
                    </div>
                    <Textarea
                        value={role.purpose}
                        onChange={(event) => update(index, { purpose: event.target.value })}
                        rows={2}
                        placeholder="purpose"
                    />
                    <div className="grid gap-3 md:grid-cols-2">
                        <FieldLabel label="must_include">
                            <StringListEditor
                                items={role.must_include}
                                onChange={(items) => update(index, { must_include: items })}
                                placeholder="新增必含项"
                            />
                        </FieldLabel>
                        <FieldLabel label="avoid">
                            <StringListEditor
                                items={role.avoid}
                                onChange={(items) => update(index, { avoid: items })}
                                placeholder="新增避免项"
                            />
                        </FieldLabel>
                    </div>
                </div>
            ))}
            <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onChange([...clean, { title: '', purpose: '', must_include: [], avoid: [] }])}
                className="gap-1.5"
            >
                <Plus className="h-3.5 w-3.5" />
                添加章节角色
            </Button>
        </div>
    )
}

function OutlineEditor({
    sections,
    onChange,
}: {
    sections: ParadigmOutlineSection[]
    onChange: (sections: ParadigmOutlineSection[]) => void
}) {
    const clean = sections.length ? sections : [{ level: 2, title: '', purpose: '', required: true }]
    const update = (index: number, patch: Partial<ParadigmOutlineSection>) => {
        const next = [...clean]
        next[index] = { ...next[index], ...patch }
        onChange(next)
    }
    const remove = (index: number) => onChange(clean.filter((_, itemIndex) => itemIndex !== index))
    return (
        <div className="space-y-3">
            {clean.map((section, index) => (
                <div key={index} className="space-y-3 rounded-lg border border-black/[0.08] p-3">
                    <div className="flex items-center gap-2">
                        <Select
                            value={String(section.level || 2)}
                            onChange={(event) => update(index, { level: Number.parseInt(event.target.value, 10) })}
                            className="h-8 w-20 py-1 text-xs"
                            aria-label="标题级别"
                        >
                            <option value="1">H1</option>
                            <option value="2">H2</option>
                            <option value="3">H3</option>
                            <option value="4">H4</option>
                        </Select>
                        <Input
                            value={section.title}
                            onChange={(event) => update(index, { title: event.target.value })}
                            placeholder="章节标题"
                            className="h-8"
                        />
                        <label className="inline-flex shrink-0 items-center gap-1.5 text-xs text-neutral-500">
                            <input
                                type="checkbox"
                                checked={section.required}
                                onChange={(event) => update(index, { required: event.target.checked })}
                                className="h-3.5 w-3.5 rounded border-border"
                            />
                            required
                        </label>
                        <button
                            type="button"
                            onClick={() => remove(index)}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </button>
                    </div>
                    <Textarea
                        value={section.purpose}
                        onChange={(event) => update(index, { purpose: event.target.value })}
                        rows={2}
                        placeholder="purpose"
                    />
                </div>
            ))}
            <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onChange([...clean, { level: 2, title: '', purpose: '', required: true }])}
                className="gap-1.5"
            >
                <Plus className="h-3.5 w-3.5" />
                添加章节
            </Button>
        </div>
    )
}

function MovesEditor({
    moves,
    onChange,
}: {
    moves: ParadigmAgentMove[]
    onChange: (moves: ParadigmAgentMove[]) => void
}) {
    const clean = moves.length ? moves : []
    const update = (index: number, patch: Partial<ParadigmAgentMove>) => {
        const next = [...clean]
        next[index] = { ...next[index], ...patch }
        onChange(next)
    }
    const remove = (index: number) => onChange(clean.filter((_, itemIndex) => itemIndex !== index))
    return (
        <div className="space-y-3">
            {clean.map((move, index) => (
                <div key={index} className="space-y-3 rounded-lg border border-black/[0.08] p-3">
                    <div className="flex items-center gap-2">
                        <Input
                            value={move.id}
                            onChange={(event) => update(index, { id: event.target.value })}
                            placeholder="move id"
                            className="h-8"
                        />
                        <button
                            type="button"
                            onClick={() => remove(index)}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </button>
                    </div>
                    <Textarea
                        value={move.goal}
                        onChange={(event) => update(index, { goal: event.target.value })}
                        rows={2}
                        placeholder="goal"
                    />
                    <div className="grid gap-3 md:grid-cols-2">
                        <FieldLabel label="inputs">
                            <StringListEditor
                                items={move.inputs}
                                onChange={(items) => update(index, { inputs: items })}
                                placeholder="新增 input"
                            />
                        </FieldLabel>
                        <FieldLabel label="outputs">
                            <StringListEditor
                                items={move.outputs}
                                onChange={(items) => update(index, { outputs: items })}
                                placeholder="新增 output"
                            />
                        </FieldLabel>
                    </div>
                </div>
            ))}
            <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onChange([...clean, { id: '', goal: '', inputs: [], outputs: [] }])}
                className="gap-1.5"
            >
                <Plus className="h-3.5 w-3.5" />
                添加 move
            </Button>
        </div>
    )
}

function PreviewGroup({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <p className="mb-1 text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
            {children}
        </div>
    )
}

function Paragraph({ children }: { children: ReactNode }) {
    return <p className="whitespace-pre-wrap text-sm leading-7 text-neutral-700">{children}</p>
}

function BulletList({ items }: { items?: string[] }) {
    const clean = (items ?? []).filter(Boolean)
    if (clean.length === 0) return <p className="text-xs text-muted-foreground">未提供</p>
    return (
        <ul className="space-y-1 text-sm text-neutral-700">
            {clean.map((item, index) => (
                <li key={`${item}-${index}`} className="leading-7">
                    <span className="mr-2 text-muted-foreground">-</span>
                    {item}
                </li>
            ))}
        </ul>
    )
}

function InlineItems({ items }: { items?: string[] }) {
    const clean = (items ?? []).filter(Boolean)
    if (clean.length === 0) return <p className="text-xs text-muted-foreground">未提供</p>
    return (
        <div className="flex flex-wrap gap-1.5">
            {clean.map((item) => (
                <Badge key={item} variant="outline">{item}</Badge>
            ))}
        </div>
    )
}

function KeyValue({ label, value }: { label: string; value?: string }) {
    return (
        <div className="grid gap-1 text-sm sm:grid-cols-[92px_minmax(0,1fr)]">
            <span className="font-medium text-muted-foreground">{label}</span>
            <span className="leading-7 text-neutral-700">{value || '未提供'}</span>
        </div>
    )
}

function ThreeLists({
    labels,
    lists,
}: {
    labels: string[]
    lists: Array<string[] | undefined>
}) {
    return (
        <div className="grid gap-3 md:grid-cols-3">
            {labels.map((label, index) => (
                <PreviewGroup key={label} label={label}>
                    <BulletList items={lists[index]} />
                </PreviewGroup>
            ))}
        </div>
    )
}

function SectionRolesPreview({ roles }: { roles?: ParadigmSectionRole[] }) {
    if (!roles?.length) return <p className="text-xs text-muted-foreground">未提供</p>
    return (
        <div className="space-y-2">
            {roles.map((role, index) => (
                <div key={`${role.title}-${index}`} className="rounded-lg border border-black/[0.08] p-3">
                    <p className="text-sm font-medium text-neutral-800">{role.title || '未命名角色'}</p>
                    <p className="mt-1 text-sm leading-7 text-neutral-600">{role.purpose || '未提供 purpose'}</p>
                    <div className="mt-2 grid gap-3 md:grid-cols-2">
                        <PreviewGroup label="must_include">
                            <BulletList items={role.must_include} />
                        </PreviewGroup>
                        <PreviewGroup label="avoid">
                            <BulletList items={role.avoid} />
                        </PreviewGroup>
                    </div>
                </div>
            ))}
        </div>
    )
}

function OutlinePreview({ sections }: { sections?: ParadigmOutlineSection[] }) {
    if (!sections?.length) return <p className="text-xs text-muted-foreground">未提供章节。</p>
    return (
        <div className="grid gap-2 md:grid-cols-2">
            {sections.map((section, index) => (
                <div key={`${section.level}-${section.title}-${index}`} className="rounded-lg border border-black/[0.08] p-3">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-neutral-800">
                            H{section.level || 2} · {section.title || '未命名章节'}
                        </span>
                        <Badge variant={section.required ? 'default' : 'outline'}>
                            {section.required ? 'required' : 'optional'}
                        </Badge>
                    </div>
                    <p className="mt-1 text-sm leading-7 text-neutral-600">{section.purpose || '未提供 purpose'}</p>
                </div>
            ))}
        </div>
    )
}

function createEmptyParadigm(): ParadigmDoc {
    return {
        guidance: '',
        structure_paradigm: {
            summary: '',
            progression: [],
            section_roles: [],
        },
        format_rules: {
            summary: '',
            tone: [],
            heading_style: '',
            paragraph_style: '',
            lists_tables: '',
            must: [],
            avoid: [],
        },
        reasoning_pattern: {
            summary: '',
            claim_flow: [],
            evidence_policy: [],
            tradeoff_style: '',
            counterargument_handling: '',
        },
        outline: {
            enabled: false,
            sections: [],
        },
        agent_meta: {
            meta_version: 1,
            summary: '',
            applicability: {
                use_when: [],
                avoid_when: [],
            },
            priority: DEFAULT_PRIORITY,
            constraints: {
                must: [],
                should: [],
                avoid: [],
            },
            style_profile: {
                tone: [],
                format: [],
                evidence: [],
            },
            moves: [],
            review_checklist: [],
        },
    }
}

function normalizeParadigm(input?: Partial<ParadigmDoc> | null): ParadigmDoc {
    const base = createEmptyParadigm()
    return {
        guidance: input?.guidance ?? base.guidance,
        structure_paradigm: {
            summary: input?.structure_paradigm?.summary ?? base.structure_paradigm.summary,
            progression: normalizeStringArray(input?.structure_paradigm?.progression),
            section_roles: (input?.structure_paradigm?.section_roles ?? []).map((role) => ({
                title: role.title ?? '',
                purpose: role.purpose ?? '',
                must_include: normalizeStringArray(role.must_include),
                avoid: normalizeStringArray(role.avoid),
            })),
        },
        format_rules: {
            summary: input?.format_rules?.summary ?? base.format_rules.summary,
            tone: normalizeStringArray(input?.format_rules?.tone),
            heading_style: input?.format_rules?.heading_style ?? base.format_rules.heading_style,
            paragraph_style: input?.format_rules?.paragraph_style ?? base.format_rules.paragraph_style,
            lists_tables: input?.format_rules?.lists_tables ?? base.format_rules.lists_tables,
            must: normalizeStringArray(input?.format_rules?.must),
            avoid: normalizeStringArray(input?.format_rules?.avoid),
        },
        reasoning_pattern: {
            summary: input?.reasoning_pattern?.summary ?? base.reasoning_pattern.summary,
            claim_flow: normalizeStringArray(input?.reasoning_pattern?.claim_flow),
            evidence_policy: normalizeStringArray(input?.reasoning_pattern?.evidence_policy),
            tradeoff_style: input?.reasoning_pattern?.tradeoff_style ?? base.reasoning_pattern.tradeoff_style,
            counterargument_handling:
                input?.reasoning_pattern?.counterargument_handling ?? base.reasoning_pattern.counterargument_handling,
        },
        outline: {
            enabled: input?.outline?.enabled ?? base.outline!.enabled,
            sections: (input?.outline?.sections ?? []).map((section) => ({
                level: Number.isFinite(section.level) ? section.level : 2,
                title: section.title ?? '',
                purpose: section.purpose ?? '',
                required: section.required ?? true,
            })),
        },
        agent_meta: {
            meta_version: input?.agent_meta?.meta_version ?? 1,
            summary: input?.agent_meta?.summary ?? base.agent_meta.summary,
            applicability: {
                use_when: normalizeStringArray(input?.agent_meta?.applicability?.use_when),
                avoid_when: normalizeStringArray(input?.agent_meta?.applicability?.avoid_when),
            },
            priority: normalizeStringArray(input?.agent_meta?.priority).length
                ? normalizeStringArray(input?.agent_meta?.priority)
                : DEFAULT_PRIORITY,
            constraints: {
                must: normalizeStringArray(input?.agent_meta?.constraints?.must),
                should: normalizeStringArray(input?.agent_meta?.constraints?.should),
                avoid: normalizeStringArray(input?.agent_meta?.constraints?.avoid),
            },
            style_profile: {
                tone: normalizeStringArray(input?.agent_meta?.style_profile?.tone),
                format: normalizeStringArray(input?.agent_meta?.style_profile?.format),
                evidence: normalizeStringArray(input?.agent_meta?.style_profile?.evidence),
            },
            moves: (input?.agent_meta?.moves ?? []).map((move) => ({
                id: move.id ?? '',
                goal: move.goal ?? '',
                inputs: normalizeStringArray(move.inputs),
                outputs: normalizeStringArray(move.outputs),
            })),
            review_checklist: normalizeStringArray(input?.agent_meta?.review_checklist),
        },
    }
}

function normalizeStringArray(items?: string[]) {
    return (items ?? []).map((item) => `${item}`.trim()).filter(Boolean)
}

function trimTrailingEmpty(items: string[]) {
    const next = [...items]
    while (next.length > 0 && !next[next.length - 1].trim()) next.pop()
    return next.map((item) => item.trim()).filter(Boolean)
}

function stableStringify(value: unknown) {
    return JSON.stringify(value)
}

function hasParadigmContent(paradigm: ParadigmDoc) {
    const normalized = normalizeParadigm(paradigm)
    const empty = createEmptyParadigm()
    return stableStringify(normalized) !== stableStringify(empty)
}

function sortVersions(versions: ParadigmVersion[]) {
    return [...versions].sort((a, b) => b.version_no - a.version_no)
}

function errorMessage(error: unknown, fallback: string) {
    if (error instanceof Error && error.message) return error.message
    return fallback
}
