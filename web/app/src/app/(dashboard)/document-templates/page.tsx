'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    ArrowUpRight,
    Bot,
    BookOpen,
    CheckCircle2,
    FileText,
    FlaskConical,
    Layers3,
    ListChecks,
    Search,
    Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type DistillParadigmResponse,
    type DocumentItem,
    type DocumentTemplateAdmin,
    type DocumentTemplateBinding,
    type DocumentTemplateBoundDocument,
    type DocumentTemplateVersionAdmin,
    type ParadigmDoc,
} from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'

const EMPTY_PARADIGM_TEXT = '这版模板还没有可展示的写作范式。'

export default function DocumentTemplatesPage() {
    const { locale } = useI18n()
    const router = useRouter()
    const queryClient = useQueryClient()
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [templateSearch, setTemplateSearch] = useState('')
    const [articleSearch, setArticleSearch] = useState('')
    const [studioOpen, setStudioOpen] = useState(false)

    const templatesQuery = useQuery({
        queryKey: ['document-templates'],
        queryFn: () => api.documentTemplates.list(),
    })
    const documentsQuery = useQuery({
        queryKey: ['doc-creation-documents'],
        queryFn: () => api.docCreation.listDocuments(),
    })

    const templates = templatesQuery.data?.templates ?? []
    const documents = documentsQuery.data?.documents ?? []
    const selected = useMemo(
        () => templates.find((template) => template.id === selectedId) ?? templates[0] ?? null,
        [selectedId, templates],
    )

    const refreshTemplates = () => queryClient.invalidateQueries({ queryKey: ['document-templates'] })

    const setDefaultMutation = useMutation({
        mutationFn: ({ templateId, versionId }: { templateId: string; versionId: string }) =>
            api.documentTemplates.setDefaultVersion(templateId, versionId),
        onSuccess: async () => {
            await refreshTemplates()
            await queryClient.invalidateQueries({ queryKey: ['document-template-binding'] })
            toast.success('默认版本已更新')
        },
        onError: (err) => toast.error(errorMessage(err, '设置默认版本失败')),
    })

    return (
        <main className="min-h-[calc(100vh-4rem)] bg-[#f6f1e8] p-6">
            <div className="mx-auto max-w-7xl space-y-5">
                <header className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight text-black">Document 知识库</h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            统一浏览 Document 与写作范式，模板视图承载蒸馏与版本管理。
                        </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline">{documents.length} 篇 Document</Badge>
                        <Badge variant="outline">{templates.length} 份模板</Badge>
                    </div>
                </header>

                <Tabs defaultValue="templates" className="space-y-4">
                    <TabsList className="bg-white/75">
                        <TabsTrigger value="articles" className="gap-1.5">
                            <BookOpen className="h-3.5 w-3.5" />
                            文章视图
                        </TabsTrigger>
                        <TabsTrigger value="templates" className="gap-1.5">
                            <Layers3 className="h-3.5 w-3.5" />
                            模板视图
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="articles" className="mt-0">
                        <ArticleView
                            documents={documents}
                            isLoading={documentsQuery.isLoading}
                            search={articleSearch}
                            onSearchChange={setArticleSearch}
                            onOpenDocument={(id) => router.push(`/doc-collections/${id}`)}
                        />
                    </TabsContent>

                    <TabsContent value="templates" className="mt-0">
                        <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
                            <TemplateList
                                templates={templates}
                                selectedId={selected?.id ?? null}
                                isLoading={templatesQuery.isLoading}
                                search={templateSearch}
                                onSearchChange={setTemplateSearch}
                                onSelect={setSelectedId}
                            />
                            <TemplateDetail
                                template={selected}
                                locale={locale}
                                onOpenStudio={() => setStudioOpen(true)}
                                onOpenDocument={(id) => router.push(`/doc-collections/${id}`)}
                                onSetDefault={(templateId, versionId) =>
                                    setDefaultMutation.mutate({ templateId, versionId })
                                }
                                isSettingDefault={setDefaultMutation.isPending}
                            />
                        </div>
                    </TabsContent>
                </Tabs>
            </div>

            <DistillStudio
                open={studioOpen}
                onOpenChange={setStudioOpen}
                selectedTemplate={selected}
                documents={documents}
                isDocumentsLoading={documentsQuery.isLoading}
                onDistilled={async (result) => {
                    if (result.template?.id) setSelectedId(result.template.id)
                    await refreshTemplates()
                }}
            />
        </main>
    )
}

function ArticleView({
    documents,
    isLoading,
    search,
    onSearchChange,
    onOpenDocument,
}: {
    documents: DocumentItem[]
    isLoading: boolean
    search: string
    onSearchChange: (value: string) => void
    onOpenDocument: (id: string) => void
}) {
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return documents
        return documents.filter(
            (document) =>
                document.title.toLowerCase().includes(q) ||
                (document.markdown ?? '').toLowerCase().includes(q) ||
                (document.tags ?? []).some((tag) => tag.toLowerCase().includes(q)),
        )
    }, [documents, search])

    const bindingQueries = useQueries({
        queries: filtered.map((document) => ({
            queryKey: ['document-template-binding', document.id],
            queryFn: () => api.documents.getTemplateBinding(document.id),
            staleTime: 30_000,
        })),
    })

    const bindingsById = useMemo(() => {
        const map = new Map<string, DocumentTemplateBinding>()
        filtered.forEach((document, index) => {
            const binding = bindingQueries[index]?.data
            if (binding) map.set(document.id, binding)
        })
        return map
    }, [bindingQueries, filtered])

    return (
        <section className="rounded-lg border border-black/10 bg-white/85 p-4 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-semibold text-black">文章视图</h2>
                    <p className="text-xs text-muted-foreground">轻量浏览 Document，点开进入现有详情页。</p>
                </div>
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <Input
                        value={search}
                        onChange={(event) => onSearchChange(event.target.value)}
                        className="pl-9"
                        placeholder="搜索标题、正文或标签"
                    />
                </div>
            </div>

            {isLoading ? (
                <div className="space-y-2">
                    <Skeleton className="h-16 rounded-lg" />
                    <Skeleton className="h-16 rounded-lg" />
                    <Skeleton className="h-16 rounded-lg" />
                </div>
            ) : filtered.length === 0 ? (
                <EmptyState icon={<FileText className="h-8 w-8" />} text="没有匹配的 Document" />
            ) : (
                <div className="divide-y divide-border rounded-lg border border-border/70 bg-white">
                    {filtered.map((document, index) => {
                        const binding = bindingsById.get(document.id)
                        const bindingLoading = bindingQueries[index]?.isLoading
                        return (
                            <button
                                key={document.id}
                                type="button"
                                onClick={() => onOpenDocument(document.id)}
                                className="grid w-full gap-3 px-4 py-3 text-left transition hover:bg-[#fff7dc]/60 md:grid-cols-[minmax(0,1fr)_240px_120px]"
                            >
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                                        <span className="truncate text-sm font-medium text-black">{document.title}</span>
                                    </div>
                                    <div className="mt-1 flex flex-wrap gap-1">
                                        {(document.tags ?? []).slice(0, 4).map((tag) => (
                                            <Badge key={tag} variant="outline" className="text-[10px]">
                                                #{tag}
                                            </Badge>
                                        ))}
                                    </div>
                                </div>
                                <BindingBadge binding={binding} isLoading={bindingLoading} />
                                <span className="flex items-center gap-1 text-xs text-muted-foreground md:justify-end">
                                    打开详情
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </span>
                            </button>
                        )
                    })}
                </div>
            )}
        </section>
    )
}

function TemplateList({
    templates,
    selectedId,
    isLoading,
    search,
    onSearchChange,
    onSelect,
}: {
    templates: DocumentTemplateAdmin[]
    selectedId: string | null
    isLoading: boolean
    search: string
    onSearchChange: (value: string) => void
    onSelect: (id: string) => void
}) {
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase()
        if (!q) return templates
        return templates.filter(
            (template) =>
                template.name.toLowerCase().includes(q) ||
                template.slug.toLowerCase().includes(q) ||
                (template.description ?? '').toLowerCase().includes(q),
        )
    }, [templates, search])

    return (
        <aside className="rounded-lg border border-black/10 bg-white/85 p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                    <h2 className="text-lg font-semibold text-black">模板视图</h2>
                    <p className="text-xs text-muted-foreground">写作范式列表</p>
                </div>
                <Badge variant="outline">{templates.length}</Badge>
            </div>
            <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                <Input
                    value={search}
                    onChange={(event) => onSearchChange(event.target.value)}
                    className="pl-9"
                    placeholder="搜索模板"
                />
            </div>

            {isLoading ? (
                <div className="space-y-2">
                    <Skeleton className="h-20 rounded-lg" />
                    <Skeleton className="h-20 rounded-lg" />
                </div>
            ) : filtered.length === 0 ? (
                <EmptyState icon={<Layers3 className="h-8 w-8" />} text="没有匹配的模板" />
            ) : (
                <ScrollArea className="h-[calc(100vh-250px)] min-h-[420px]">
                    <div className="space-y-2 pr-3">
                        {filtered.map((template) => (
                            <button
                                key={template.id}
                                type="button"
                                onClick={() => onSelect(template.id)}
                                className={[
                                    'w-full rounded-lg border p-3 text-left transition',
                                    selectedId === template.id
                                        ? 'border-black bg-[#fff7dc]'
                                        : 'border-black/10 bg-white hover:bg-muted/40',
                                ].join(' ')}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="truncate text-sm font-semibold text-black">{template.name}</span>
                                    <Badge variant={template.visibility === 'system' ? 'secondary' : 'outline'}>
                                        {template.visibility}
                                    </Badge>
                                </div>
                                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                                    {template.description || template.slug}
                                </p>
                                <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
                                    <span>{template.versions?.length ?? 0} 个版本</span>
                                    <span>{template.default_version_id ? '已有默认版' : '未设默认版'}</span>
                                </div>
                            </button>
                        ))}
                    </div>
                </ScrollArea>
            )}
        </aside>
    )
}

function TemplateDetail({
    template,
    locale,
    onOpenStudio,
    onOpenDocument,
    onSetDefault,
    isSettingDefault,
}: {
    template: DocumentTemplateAdmin | null
    locale: 'en' | 'zh'
    onOpenStudio: () => void
    onOpenDocument: (id: string) => void
    onSetDefault: (templateId: string, versionId: string) => void
    isSettingDefault: boolean
}) {
    const versions = useMemo(() => sortVersions(template?.versions ?? []), [template?.versions])
    const selectedVersion = useMemo(
        () => versions.find((version) => version.id === template?.default_version_id) ?? versions[0] ?? null,
        [template?.default_version_id, versions],
    )
    const boundDocumentsQuery = useQuery({
        enabled: Boolean(template?.id),
        queryKey: ['document-template-bound-documents', template?.id],
        queryFn: () => api.documentTemplates.listBoundDocuments(template!.id),
    })

    if (!template) {
        return (
            <section className="rounded-lg border border-black/10 bg-white/85 p-6 shadow-sm">
                <EmptyState icon={<Layers3 className="h-8 w-8" />} text="选择一份模板查看写作范式" />
            </section>
        )
    }

    return (
        <section className="space-y-4">
            <div className="rounded-lg border border-black/10 bg-white/90 p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="truncate text-xl font-semibold text-black">{template.name}</h2>
                            <Badge variant={template.visibility === 'system' ? 'secondary' : 'outline'}>
                                {template.visibility}
                            </Badge>
                            {selectedVersion ? (
                                <Badge variant="outline">
                                    v{selectedVersion.version_no} · schema {selectedVersion.schema_version}
                                </Badge>
                            ) : null}
                        </div>
                        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                            {template.description || template.slug}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            更新于 {formatDate(template.updated_at, locale)}
                        </p>
                    </div>
                    <Button onClick={onOpenStudio} size="sm" className="gap-1.5">
                        <FlaskConical className="h-3.5 w-3.5" />
                        蒸馏工作室
                    </Button>
                </div>
            </div>

            <ParadigmReadout paradigm={selectedVersion?.paradigm} legacyMarkdown={selectedVersion?.body_markdown} />

            <AgentMetaCard paradigm={selectedVersion?.paradigm} />

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
                <VersionList
                    template={template}
                    versions={versions}
                    onSetDefault={onSetDefault}
                    isSettingDefault={isSettingDefault}
                />
                <BoundDocumentsList
                    documents={boundDocumentsQuery.data?.documents ?? []}
                    isLoading={boundDocumentsQuery.isLoading}
                    onOpenDocument={onOpenDocument}
                />
            </div>
        </section>
    )
}

function ParadigmReadout({
    paradigm,
    legacyMarkdown,
    compact = false,
}: {
    paradigm?: ParadigmDoc
    legacyMarkdown?: string
    compact?: boolean
}) {
    if (!paradigm) {
        return (
            <Card className="rounded-lg border-black/10 bg-white/90 shadow-sm">
                <CardContent className="p-5">
                    <p className="text-sm text-muted-foreground">{EMPTY_PARADIGM_TEXT}</p>
                    {legacyMarkdown ? (
                        <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                            {legacyMarkdown}
                        </pre>
                    ) : null}
                </CardContent>
            </Card>
        )
    }

    return (
        <div className={compact ? 'space-y-3' : 'grid gap-4 xl:grid-cols-2'}>
            <ParadigmCard icon={<Sparkles className="h-4 w-4" />} title="guidance 总纲" summary={paradigm.guidance} />
            <ParadigmCard
                icon={<Layers3 className="h-4 w-4" />}
                title="structure_paradigm"
                summary={paradigm.structure_paradigm?.summary}
            >
                <FieldGroup label="推进顺序">
                    <BulletList items={paradigm.structure_paradigm?.progression} />
                </FieldGroup>
                <FieldGroup label="章节角色">
                    <SectionRoles roles={paradigm.structure_paradigm?.section_roles} />
                </FieldGroup>
            </ParadigmCard>
            <ParadigmCard
                icon={<ListChecks className="h-4 w-4" />}
                title="format_rules"
                summary={paradigm.format_rules?.summary}
            >
                <FieldGroup label="语气">
                    <InlineItems items={paradigm.format_rules?.tone} />
                </FieldGroup>
                <KeyValue label="标题风格" value={paradigm.format_rules?.heading_style} />
                <KeyValue label="段落风格" value={paradigm.format_rules?.paragraph_style} />
                <KeyValue label="列表 / 表格" value={paradigm.format_rules?.lists_tables} />
                <TwoColumnLists leftLabel="必须" leftItems={paradigm.format_rules?.must} rightLabel="避免" rightItems={paradigm.format_rules?.avoid} />
            </ParadigmCard>
            <ParadigmCard
                icon={<Bot className="h-4 w-4" />}
                title="reasoning_pattern"
                summary={paradigm.reasoning_pattern?.summary}
            >
                <FieldGroup label="论点流">
                    <BulletList items={paradigm.reasoning_pattern?.claim_flow} />
                </FieldGroup>
                <FieldGroup label="证据策略">
                    <BulletList items={paradigm.reasoning_pattern?.evidence_policy} />
                </FieldGroup>
                <KeyValue label="取舍方式" value={paradigm.reasoning_pattern?.tradeoff_style} />
                <KeyValue label="反方处理" value={paradigm.reasoning_pattern?.counterargument_handling} />
            </ParadigmCard>
            {paradigm.outline?.enabled ? (
                <Card className="rounded-lg border-black/10 bg-white/90 shadow-sm xl:col-span-2">
                    <CardHeader className="p-4 pb-2">
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <FileText className="h-4 w-4" />
                            outline 章节骨架
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                        <div className="grid gap-2 md:grid-cols-2">
                            {(paradigm.outline.sections ?? []).map((section, index) => (
                                <div key={`${section.level}-${section.title}-${index}`} className="rounded-lg border border-border/70 p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-sm font-medium">
                                            H{section.level} · {section.title || '未命名章节'}
                                        </span>
                                        <Badge variant={section.required ? 'default' : 'outline'}>
                                            {section.required ? 'required' : 'optional'}
                                        </Badge>
                                    </div>
                                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                        {section.purpose || '未提供 purpose'}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            ) : null}
        </div>
    )
}

function AgentMetaCard({ paradigm }: { paradigm?: ParadigmDoc }) {
    const meta = paradigm?.agent_meta
    return (
        <Card className="rounded-lg border-black/10 bg-white/90 shadow-sm">
            <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                    <Bot className="h-4 w-4" />
                    agent_meta
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-0">
                {!meta ? (
                    <p className="text-sm text-muted-foreground">这版模板没有 agent_meta。</p>
                ) : (
                    <>
                        <p className="text-sm leading-relaxed text-foreground">{meta.summary || '未提供 summary'}</p>
                        <div className="grid gap-4 lg:grid-cols-2">
                            <FieldGroup label="use_when">
                                <BulletList items={meta.applicability?.use_when} />
                            </FieldGroup>
                            <FieldGroup label="avoid_when">
                                <BulletList items={meta.applicability?.avoid_when} />
                            </FieldGroup>
                            <FieldGroup label="priority">
                                <InlineItems items={meta.priority} />
                            </FieldGroup>
                            <FieldGroup label="constraints">
                                <TwoColumnLists
                                    leftLabel="must"
                                    leftItems={meta.constraints?.must}
                                    rightLabel="should"
                                    rightItems={meta.constraints?.should}
                                    thirdLabel="avoid"
                                    thirdItems={meta.constraints?.avoid}
                                />
                            </FieldGroup>
                            <FieldGroup label="style_profile">
                                <div className="space-y-2">
                                    <KeyValue label="tone" value={(meta.style_profile?.tone ?? []).join('、')} />
                                    <KeyValue label="format" value={(meta.style_profile?.format ?? []).join('、')} />
                                    <KeyValue label="evidence" value={(meta.style_profile?.evidence ?? []).join('、')} />
                                </div>
                            </FieldGroup>
                            <FieldGroup label="review_checklist">
                                <BulletList items={meta.review_checklist} />
                            </FieldGroup>
                        </div>
                        {meta.moves?.length ? (
                            <FieldGroup label="moves">
                                <div className="grid gap-2 md:grid-cols-2">
                                    {meta.moves.map((move) => (
                                        <div key={move.id} className="rounded-lg border border-border/70 p-3">
                                            <p className="text-sm font-medium">{move.id}</p>
                                            <p className="mt-1 text-xs text-muted-foreground">{move.goal}</p>
                                            <div className="mt-2 grid gap-2 text-xs md:grid-cols-2">
                                                <div>
                                                    <span className="font-medium">inputs</span>
                                                    <BulletList items={move.inputs} dense />
                                                </div>
                                                <div>
                                                    <span className="font-medium">outputs</span>
                                                    <BulletList items={move.outputs} dense />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </FieldGroup>
                        ) : null}
                    </>
                )}
            </CardContent>
        </Card>
    )
}

function VersionList({
    template,
    versions,
    onSetDefault,
    isSettingDefault,
}: {
    template: DocumentTemplateAdmin
    versions: DocumentTemplateVersionAdmin[]
    onSetDefault: (templateId: string, versionId: string) => void
    isSettingDefault: boolean
}) {
    return (
        <Card className="rounded-lg border-black/10 bg-white/90 shadow-sm">
            <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4" />
                    版本列表
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 p-4 pt-0">
                {versions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">还没有版本。</p>
                ) : (
                    versions.map((version) => {
                        const isDefault = template.default_version_id === version.id
                        return (
                            <div
                                key={version.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 p-3 text-sm"
                            >
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-medium">v{version.version_no}</span>
                                    <Badge variant="outline">schema {version.schema_version}</Badge>
                                    {isDefault ? <Badge>默认</Badge> : null}
                                    <span className="text-xs text-muted-foreground">{version.status}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-muted-foreground">{formatDate(version.created_at, 'zh')}</span>
                                    {template.visibility === 'private' && !isDefault ? (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            disabled={isSettingDefault}
                                            onClick={() => onSetDefault(template.id, version.id)}
                                        >
                                            设为默认
                                        </Button>
                                    ) : null}
                                </div>
                            </div>
                        )
                    })
                )}
            </CardContent>
        </Card>
    )
}

function BoundDocumentsList({
    documents,
    isLoading,
    onOpenDocument,
}: {
    documents: DocumentTemplateBoundDocument[]
    isLoading: boolean
    onOpenDocument: (id: string) => void
}) {
    return (
        <Card className="rounded-lg border-black/10 bg-white/90 shadow-sm">
            <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                    <BookOpen className="h-4 w-4" />
                    绑定 Document
                </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
                {isLoading ? (
                    <div className="space-y-2">
                        <Skeleton className="h-12 rounded-lg" />
                        <Skeleton className="h-12 rounded-lg" />
                    </div>
                ) : documents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">暂无 Document 绑定这份模板。</p>
                ) : (
                    <div className="space-y-2">
                        {documents.map((document) => (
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
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}

function DistillStudio({
    open,
    onOpenChange,
    selectedTemplate,
    documents,
    isDocumentsLoading,
    onDistilled,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
    selectedTemplate: DocumentTemplateAdmin | null
    documents: DocumentItem[]
    isDocumentsLoading: boolean
    onDistilled: (result: DistillParadigmResponse) => Promise<void>
}) {
    const [sourceSearch, setSourceSearch] = useState('')
    const [selectedSourceIds, setSelectedSourceIds] = useState<Set<string>>(new Set())
    const [goal, setGoal] = useState('')
    const [tuning, setTuning] = useState('')
    const [name, setName] = useState('')
    const [targetMode, setTargetMode] = useState<'current' | 'new'>('current')
    const [result, setResult] = useState<DistillParadigmResponse | null>(null)
    const canTargetCurrent = selectedTemplate?.visibility === 'private'

    useEffect(() => {
        if (!canTargetCurrent && targetMode === 'current') setTargetMode('new')
    }, [canTargetCurrent, targetMode])

    useEffect(() => {
        if (!open) return
        setResult(null)
    }, [open])

    const filteredDocuments = useMemo(() => {
        const q = sourceSearch.trim().toLowerCase()
        if (!q) return documents
        return documents.filter(
            (document) =>
                document.title.toLowerCase().includes(q) ||
                (document.markdown ?? '').toLowerCase().includes(q) ||
                (document.tags ?? []).some((tag) => tag.toLowerCase().includes(q)),
        )
    }, [documents, sourceSearch])

    const distillMutation = useMutation({
        mutationFn: () =>
            api.docCreation.distill({
                source_document_ids: Array.from(selectedSourceIds),
                target_template_id: targetMode === 'current' && canTargetCurrent ? selectedTemplate?.id : undefined,
                goal: goal.trim(),
                tuning: tuning.trim() || undefined,
                name: name.trim() || undefined,
            }),
        onSuccess: async (response) => {
            setResult(response)
            await onDistilled(response)
            toast.success(response.created_template ? '候选模板已创建' : '候选版本已创建')
        },
        onError: (err) => toast.error(errorMessage(err, '蒸馏失败')),
    })

    const toggleSource = (id: string) => {
        setSelectedSourceIds((prev) => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const reset = () => {
        setSelectedSourceIds(new Set())
        setGoal('')
        setTuning('')
        setName('')
        setSourceSearch('')
        setResult(null)
        setTargetMode(canTargetCurrent ? 'current' : 'new')
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[88vh] max-w-6xl overflow-hidden p-0">
                <div className="grid min-h-[620px] md:grid-cols-[380px_minmax(0,1fr)]">
                    <div className="border-r border-border bg-[#fbf8ef] p-5">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <FlaskConical className="h-5 w-5" />
                                蒸馏工作室
                            </DialogTitle>
                            <DialogDescription>
                                从现有 Document 提炼候选写作范式；源 Document 的模板绑定不会被自动改动。
                            </DialogDescription>
                        </DialogHeader>

                        <div className="mt-5 space-y-4">
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    disabled={!canTargetCurrent}
                                    onClick={() => setTargetMode('current')}
                                    className={[
                                        'rounded-lg border p-3 text-left text-xs transition',
                                        targetMode === 'current'
                                            ? 'border-black bg-white text-black'
                                            : 'border-border bg-white/60 text-muted-foreground',
                                        !canTargetCurrent ? 'cursor-not-allowed opacity-50' : 'hover:bg-white',
                                    ].join(' ')}
                                >
                                    <span className="block font-medium">当前模板</span>
                                    <span className="mt-1 block truncate">
                                        {selectedTemplate ? `${selectedTemplate.name} · version+1` : '未选择模板'}
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setTargetMode('new')}
                                    className={[
                                        'rounded-lg border p-3 text-left text-xs transition',
                                        targetMode === 'new'
                                            ? 'border-black bg-white text-black'
                                            : 'border-border bg-white/60 text-muted-foreground hover:bg-white',
                                    ].join(' ')}
                                >
                                    <span className="block font-medium">新模板</span>
                                    <span className="mt-1 block">创建 private v1</span>
                                </button>
                            </div>

                            <div>
                                <label className="text-xs font-medium text-muted-foreground">候选名称</label>
                                <Input
                                    value={name}
                                    onChange={(event) => setName(event.target.value)}
                                    placeholder="可选；留空由后端命名"
                                    className="mt-1"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-muted-foreground">goal</label>
                                <Textarea
                                    value={goal}
                                    onChange={(event) => setGoal(event.target.value)}
                                    placeholder="这次蒸馏要提炼什么写作方法论"
                                    className="mt-1 min-h-24"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-muted-foreground">tuning</label>
                                <Textarea
                                    value={tuning}
                                    onChange={(event) => setTuning(event.target.value)}
                                    placeholder="可选；补充偏好、排除项或风格约束"
                                    className="mt-1 min-h-20"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="flex min-h-0 flex-col bg-white">
                        <div className="border-b border-border p-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h3 className="text-sm font-semibold">源 Document</h3>
                                    <p className="text-xs text-muted-foreground">已选 {selectedSourceIds.size} 篇</p>
                                </div>
                                <div className="relative w-full max-w-sm">
                                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                                    <Input
                                        value={sourceSearch}
                                        onChange={(event) => setSourceSearch(event.target.value)}
                                        className="pl-9"
                                        placeholder="筛选源 Document"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="grid min-h-0 flex-1 lg:grid-cols-[360px_minmax(0,1fr)]">
                            <ScrollArea className="min-h-0 border-r border-border">
                                <div className="space-y-2 p-4">
                                    {isDocumentsLoading ? (
                                        <>
                                            <Skeleton className="h-14 rounded-lg" />
                                            <Skeleton className="h-14 rounded-lg" />
                                            <Skeleton className="h-14 rounded-lg" />
                                        </>
                                    ) : filteredDocuments.length === 0 ? (
                                        <p className="p-4 text-center text-sm text-muted-foreground">没有匹配的 Document</p>
                                    ) : (
                                        filteredDocuments.map((document) => (
                                            <label
                                                key={document.id}
                                                className={[
                                                    'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition',
                                                    selectedSourceIds.has(document.id)
                                                        ? 'border-black bg-[#fff7dc]'
                                                        : 'border-border bg-white hover:bg-muted/40',
                                                ].join(' ')}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={selectedSourceIds.has(document.id)}
                                                    onChange={() => toggleSource(document.id)}
                                                    className="mt-1 h-4 w-4 rounded border-border"
                                                />
                                                <span className="min-w-0">
                                                    <span className="block truncate text-sm font-medium">{document.title}</span>
                                                    <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                                                        {(document.markdown ?? '').replace(/\s+/g, ' ').slice(0, 140) || '无正文预览'}
                                                    </span>
                                                </span>
                                            </label>
                                        ))
                                    )}
                                </div>
                            </ScrollArea>

                            <ScrollArea className="min-h-0">
                                <div className="space-y-4 p-5">
                                    {distillMutation.isPending ? (
                                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                                            正在蒸馏，LLM 调用可能需要 30-90 秒。
                                        </div>
                                    ) : null}

                                    {result ? (
                                        <>
                                            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <Badge variant="success">
                                                        {result.created_template ? '新模板候选' : '新版本候选'}
                                                    </Badge>
                                                    <span className="text-sm font-medium">
                                                        {result.template?.name ?? '候选范式'} · v
                                                        {result.version?.version_no ?? result.version_no ?? '?'}
                                                    </span>
                                                </div>
                                                <p className="mt-2 text-sm text-emerald-800">
                                                    {result.notice || '未改任何源 Document 绑定。'}
                                                </p>
                                            </div>
                                            <ParadigmReadout paradigm={result.paradigm} compact />
                                        </>
                                    ) : (
                                        <EmptyState
                                            icon={<Sparkles className="h-8 w-8" />}
                                            text="蒸馏后会在这里预览候选 paradigm。"
                                        />
                                    )}
                                </div>
                            </ScrollArea>
                        </div>

                        <DialogFooter className="border-t border-border p-4">
                            <Button type="button" variant="ghost" onClick={reset} disabled={distillMutation.isPending}>
                                重置
                            </Button>
                            <Button
                                type="button"
                                isLoading={distillMutation.isPending}
                                disabled={selectedSourceIds.size === 0 || !goal.trim()}
                                onClick={() => distillMutation.mutate()}
                                className="gap-1.5"
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                蒸馏
                            </Button>
                        </DialogFooter>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}

function BindingBadge({ binding, isLoading }: { binding?: DocumentTemplateBinding; isLoading?: boolean }) {
    if (isLoading) return <Skeleton className="h-6 w-32 rounded-full" />
    if (!binding?.bound) return <Badge variant="outline">未绑定范式</Badge>
    return (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge variant={binding.is_outdated ? 'warning' : 'success'} className="max-w-[220px] truncate">
                {binding.template?.name ?? '已绑定'} · v{binding.version_no ?? '?'}
            </Badge>
            {binding.is_outdated ? (
                <Badge variant="outline">最新 v{binding.latest_version_no ?? '?'}</Badge>
            ) : null}
        </div>
    )
}

function ParadigmCard({
    icon,
    title,
    summary,
    children,
}: {
    icon: ReactNode
    title: string
    summary?: string
    children?: ReactNode
}) {
    return (
        <Card className="rounded-lg border-black/10 bg-white/90 shadow-sm">
            <CardHeader className="p-4 pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                    {icon}
                    {title}
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-4 pt-0">
                <p className="text-sm leading-relaxed text-foreground">{summary || '未提供 summary'}</p>
                {children ? <Separator /> : null}
                {children}
            </CardContent>
        </Card>
    )
}

function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <p className="mb-1 text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
            {children}
        </div>
    )
}

function KeyValue({ label, value }: { label: string; value?: string }) {
    return (
        <div className="grid gap-1 text-xs sm:grid-cols-[88px_minmax(0,1fr)]">
            <span className="font-medium text-muted-foreground">{label}</span>
            <span className="leading-relaxed text-foreground">{value || '未提供'}</span>
        </div>
    )
}

function BulletList({ items, dense = false }: { items?: string[]; dense?: boolean }) {
    const clean = (items ?? []).filter(Boolean)
    if (clean.length === 0) return <p className="text-xs text-muted-foreground">未提供</p>
    return (
        <ul className={dense ? 'mt-1 space-y-0.5 text-xs text-muted-foreground' : 'space-y-1 text-xs text-foreground'}>
            {clean.map((item, index) => (
                <li key={`${item}-${index}`} className="leading-relaxed">
                    <span className="mr-1 text-muted-foreground">•</span>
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
        <div className="flex flex-wrap gap-1">
            {clean.map((item) => (
                <Badge key={item} variant="outline">
                    {item}
                </Badge>
            ))}
        </div>
    )
}

function SectionRoles({ roles }: { roles?: ParadigmDoc['structure_paradigm']['section_roles'] }) {
    if (!roles?.length) return <p className="text-xs text-muted-foreground">未提供</p>
    return (
        <div className="space-y-2">
            {roles.map((role, index) => (
                <div key={`${role.title}-${index}`} className="rounded-lg border border-border/70 p-3">
                    <p className="text-sm font-medium">{role.title || '未命名角色'}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{role.purpose || '未提供 purpose'}</p>
                    <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                        <div>
                            <span className="font-medium">must_include</span>
                            <BulletList items={role.must_include} dense />
                        </div>
                        <div>
                            <span className="font-medium">avoid</span>
                            <BulletList items={role.avoid} dense />
                        </div>
                    </div>
                </div>
            ))}
        </div>
    )
}

function TwoColumnLists({
    leftLabel,
    leftItems,
    rightLabel,
    rightItems,
    thirdLabel,
    thirdItems,
}: {
    leftLabel: string
    leftItems?: string[]
    rightLabel: string
    rightItems?: string[]
    thirdLabel?: string
    thirdItems?: string[]
}) {
    return (
        <div className={thirdLabel ? 'grid gap-3 md:grid-cols-3' : 'grid gap-3 md:grid-cols-2'}>
            <div>
                <p className="text-xs font-medium">{leftLabel}</p>
                <BulletList items={leftItems} dense />
            </div>
            <div>
                <p className="text-xs font-medium">{rightLabel}</p>
                <BulletList items={rightItems} dense />
            </div>
            {thirdLabel ? (
                <div>
                    <p className="text-xs font-medium">{thirdLabel}</p>
                    <BulletList items={thirdItems} dense />
                </div>
            ) : null}
        </div>
    )
}

function EmptyState({ icon, text }: { icon: ReactNode; text: string }) {
    return (
        <div className="rounded-lg border border-dashed border-border bg-white/60 p-8 text-center text-muted-foreground">
            <div className="mx-auto flex w-fit items-center justify-center text-muted-foreground/50">{icon}</div>
            <p className="mt-3 text-sm">{text}</p>
        </div>
    )
}

function sortVersions(versions: DocumentTemplateVersionAdmin[]) {
    return [...versions].sort((a, b) => b.version_no - a.version_no)
}

function errorMessage(error: unknown, fallback: string) {
    if (error instanceof Error && error.message) return error.message
    return fallback
}
