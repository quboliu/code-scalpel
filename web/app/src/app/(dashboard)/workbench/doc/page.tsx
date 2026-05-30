'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    Check,
    Clock3,
    Eye,
    FilePlus2,
    FileText,
    GitBranch,
    Loader2,
    PenLine,
    RefreshCw,
    Sparkles,
    X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type DiagramSetDetail,
    type DocCreationDocumentResponse,
    type DocCreationPlan,
    type DocCreationProposal,
    type DocumentItem,
    type Project,
} from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { MarkdownView } from '@/components/doc-collection/MarkdownView'

const MarkdownSourceEditor = dynamic(
    () => import('@/components/doc-collection/MarkdownSourceEditor').then((m) => m.MarkdownSourceEditor),
    { ssr: false, loading: () => <Skeleton className="h-[calc(100vh-270px)] rounded-md" /> },
)

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
type ApplyMode = 'confirm' | 'auto'
type OperationIntent = 'create' | 'rewrite_document' | 'append_section' | 'replace_section'
type OutputLanguage = 'zh' | 'en'
type ProposalPatchView = {
    operationType: string
    goal: string
    planId: string
    sourceProjectIds: string[]
    documentTemplateVersionId: string
    documentTemplateSlug: string
    documentTemplateName: string
    documentTemplateVersionNo: number | null
    diagramSetIds: string[]
    diagramUsages: Record<string, unknown>[]
    generatedAt: string
}
type ProposalEvidenceView = {
    type: string
    id: string
    label: string
    title: string
}

const OPERATION_OPTIONS: Array<{ value: OperationIntent; label: string }> = [
    { value: 'create', label: '新建' },
    { value: 'rewrite_document', label: '重写' },
    { value: 'append_section', label: '追加' },
    { value: 'replace_section', label: '替换' },
]

const PLAN_QUERY_KEY = ['doc-creation']

export default function WorkbenchDocPage() {
    const queryClient = useQueryClient()
    const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null)
    const [titleDraft, setTitleDraft] = useState('')
    const [liveMarkdown, setLiveMarkdown] = useState<string | null>(null)
    const [goal, setGoal] = useState('')
    const [applyMode, setApplyMode] = useState<ApplyMode>('confirm')
    const [operationIntent, setOperationIntent] = useState<OperationIntent>('create')
    const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>('zh')
    const [selectedTemplateVersionId, setSelectedTemplateVersionId] = useState('')
    const [selectedDiagramSetIds, setSelectedDiagramSetIds] = useState<string[]>([])
    const [selectedSourceProjectIds, setSelectedSourceProjectIds] = useState<string[]>([])
    const [activePlan, setActivePlan] = useState<DocCreationPlan | null>(null)
    const [planJsonText, setPlanJsonText] = useState(`{\n  "ui_mode": "live",\n  "trace_level": "visible"\n}`)
    const [planJsonError, setPlanJsonError] = useState('')
    const [previewProposalId, setPreviewProposalId] = useState<string | null>(null)
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')

    const documentsQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'documents'],
        queryFn: () => api.docCreation.listDrafts(),
    })

    const documentsFromDraftList = useMemo(
        () => documentsQuery.data?.drafts ?? documentsQuery.data?.documents ?? [],
        [documentsQuery.data?.drafts, documentsQuery.data?.documents],
    )

    const templatesQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'templates'],
        queryFn: () => api.docCreation.listTemplates(),
    })

    const projectsQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'source-projects'],
        queryFn: () => api.projects.list({ page_size: 100, include_public: true }),
    })

    const diagramSetsQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'diagram-sets'],
        queryFn: () => api.diagramSets.list({ page: 1, page_size: 100 }),
    })

    const documentQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'document', selectedDocumentId],
        queryFn: () => api.docCreation.getDraft(selectedDocumentId as string),
        enabled: Boolean(selectedDocumentId),
    })

    const proposalsQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'proposals', selectedDocumentId],
        queryFn: () => api.docCreation.listDraftProposals(selectedDocumentId as string),
        enabled: Boolean(selectedDocumentId),
    })

    const revisionsQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'revisions', selectedDocumentId],
        queryFn: () => api.docCreation.listDraftRevisions(selectedDocumentId as string),
        enabled: Boolean(selectedDocumentId),
    })

    useEffect(() => {
        if (!selectedDocumentId && documentsFromDraftList.length) {
            setSelectedDocumentId(documentsFromDraftList[0].id)
        }
    }, [documentsFromDraftList, selectedDocumentId])

    useEffect(() => {
        const doc = documentQuery.data?.document
        if (!doc) return
        setTitleDraft(doc.title)
        setLiveMarkdown(null)
        setPreviewProposalId(null)
    }, [documentQuery.data?.document?.id])

    const selectedDocument = documentQuery.data?.document
    const proposals = proposalsQuery.data?.proposals ?? []
    const previewProposal = useMemo(
        () => (previewProposalId ? proposals.find((p) => p.id === previewProposalId) ?? null : null),
        [previewProposalId, proposals],
    )
    const displayMarkdown = previewProposal?.preview_markdown ?? liveMarkdown ?? selectedDocument?.markdown ?? ''
    const templates = templatesQuery.data?.templates ?? []
    const selectedTemplate = templates.find((t) => t.id === selectedTemplateVersionId)
    const selectedPlanDefaults = useMemo(
        () =>
            creationPlanJson({}, {
                sourceProjectIds: selectedSourceProjectIds,
                templateSlug: selectedTemplate?.template_slug,
                diagramSetIds: selectedDiagramSetIds,
            }),
        [selectedSourceProjectIds, selectedTemplate?.template_slug, selectedDiagramSetIds],
    )
    const sourceProjects = projectsQuery.data?.projects ?? []
    const diagramSets = diagramSetsQuery.data?.items ?? []

    useEffect(() => {
        if (activePlan) {
            setPlanJsonText(stableJSONStringify(activePlan.plan_json))
            setPlanJsonError('')
            setApplyMode(asApplyMode(activePlan.apply_mode))
            return
        }

        setPlanJsonText(stableJSONStringify(selectedPlanDefaults))
        setPlanJsonError('')
    }, [activePlan, selectedPlanDefaults])

    const invalidateDocumentState = useCallback(async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'documents'] }),
            queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'document', selectedDocumentId] }),
            queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'proposals', selectedDocumentId] }),
            queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'revisions', selectedDocumentId] }),
        ])
    }, [queryClient, selectedDocumentId])

    const createDraftMutation = useMutation({
        mutationFn: (title?: string) =>
            api.docCreation.createDraft({
                title: title?.trim() || '无标题创作',
                markdown: '',
                content: {},
                tags: ['creation-draft'],
            }),
        onSuccess: async (res) => {
            setSelectedDocumentId(res.document.id)
            setTitleDraft(res.document.title)
            setLiveMarkdown(null)
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'documents'] })
            toast.success('已创建创作草稿')
        },
        onError: (err) => toast.error(errorMessage(err, '创建草稿失败')),
    })

    const saveDocumentMutation = useMutation({
        mutationFn: (data: { title?: string; markdown?: string }) => {
            if (!selectedDocumentId) throw new Error('missing document')
            return api.docCreation.updateDraft(selectedDocumentId, data)
        },
        onMutate: () => setSaveStatus('saving'),
        onSuccess: async () => {
            setSaveStatus('saved')
            await invalidateDocumentState()
            window.setTimeout(() => setSaveStatus((prev) => (prev === 'saved' ? 'idle' : prev)), 1600)
        },
        onError: (err) => {
            setSaveStatus('error')
            toast.error(errorMessage(err, '保存失败'))
        },
    })

    const parsePlanJsonText = useCallback((raw: string) => {
        try {
            const parsed = JSON.parse(raw)
            if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
                return { error: 'plan_json 必须是 JSON 对象', parsed: null as unknown }
            }
            return { error: '', parsed }
        } catch (error) {
            return { error: error instanceof Error ? error.message : '非法 JSON', parsed: null as unknown }
        }
    }, [])

    const parseCurrentPlanJson = useCallback(() => {
        const parsed = parsePlanJsonText(planJsonText)
        if (parsed.error) {
            setPlanJsonError(parsed.error)
            return null
        }
        setPlanJsonError('')
        return parsed.parsed
    }, [parsePlanJsonText, planJsonText])

    const handlePlanJsonChange = useCallback(
        (value: string) => {
            setPlanJsonText(value)
            const parsed = parsePlanJsonText(value)
            setPlanJsonError(parsed.error)
        },
        [parsePlanJsonText],
    )

    const createPlanMutation = useMutation({
        mutationFn: async () => {
            const cleanGoal = goal.trim()
            if (!cleanGoal) throw new Error('请先输入创作目标')

            const planJSON = parseCurrentPlanJson()
            if (!planJSON) throw new Error(planJsonError || '请先修正 plan_json')

            let documentId = selectedDocumentId
            if (!documentId) {
                const created = await api.docCreation.createDraft({
                    title: titleFromGoal(cleanGoal),
                    markdown: '',
                    content: {},
                    tags: ['creation-draft'],
                })
                documentId = created.document.id
                setSelectedDocumentId(documentId)
            }
            return api.docCreation.createPlan({
                goal: cleanGoal,
                target_document_id: documentId,
                output_language: outputLanguage,
                source_project_ids: selectedSourceProjectIds,
                operation_intent: operationIntent,
                document_template_version_id: selectedTemplateVersionId || undefined,
                apply_mode: applyMode,
                web_policy: 'off',
                plan_json: planJSON,
            })
        },
        onSuccess: async (plan) => {
            setActivePlan(plan)
            setApplyMode(asApplyMode(plan.apply_mode))
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'documents'] })
            toast.success('已生成创作计划')
        },
        onError: (err) => toast.error(errorMessage(err, '生成计划失败')),
    })

    const savePlanJsonMutation = useMutation({
        mutationFn: async () => {
            if (!activePlan) throw new Error('请先选择/创建计划')

            const planJSON = parseCurrentPlanJson()
            if (!planJSON) throw new Error(planJsonError || '请先修正 plan_json')

            return api.docCreation.updatePlan(activePlan.id, {
                goal: activePlan.goal,
                output_language: activePlan.output_language,
                source_project_ids: activePlan.source_project_ids,
                document_template_version_id: activePlan.document_template_version_id || '',
                apply_mode: asApplyMode(activePlan.apply_mode),
                web_policy: asWebPolicy(activePlan.web_policy),
                operation_intent: asOperationIntent(activePlan.operation_intent),
                plan_json: planJSON,
            })
        },
        onSuccess: (plan) => {
            setActivePlan(plan)
            setPlanJsonText(stableJSONStringify(plan.plan_json))
            toast.success('已保存 plan_json')
        },
        onError: (err) => toast.error(errorMessage(err, '保存 plan_json 失败')),
    })

    const generateProposalMutation = useMutation({
        mutationFn: async () => {
            if (!activePlan) throw new Error('missing plan')
            const cleanGoal = goal.trim()
            if (!cleanGoal) throw new Error('请先输入创作目标')

            const planJSON = parseCurrentPlanJson()
            if (!planJSON) throw new Error(planJsonError || '请先修正 plan_json')

            let planForGeneration = activePlan
            const needsSync =
                activePlan.goal !== cleanGoal ||
                activePlan.output_language !== outputLanguage ||
                activePlan.operation_intent !== operationIntent ||
                activePlan.apply_mode !== applyMode ||
                (activePlan.document_template_version_id ?? '') !== selectedTemplateVersionId ||
                !sameStringArray(activePlan.source_project_ids, selectedSourceProjectIds) ||
                !sameStringArray(planDiagramSetIds(activePlan.plan_json), selectedDiagramSetIds) ||
                planTemplateSlug(activePlan.plan_json) !== (selectedTemplate?.template_slug ?? undefined) ||
                !sameStructuredObject(planJSON, activePlan.plan_json)

            if (needsSync) {
                planForGeneration = await api.docCreation.updatePlan(activePlan.id, {
                    goal: cleanGoal,
                    target_document_id: selectedDocumentId ?? activePlan.target_document_id ?? '',
                    output_language: outputLanguage,
                    source_project_ids: selectedSourceProjectIds,
                    document_template_version_id: selectedTemplateVersionId || '',
                    operation_intent: operationIntent,
                    apply_mode: asApplyMode(applyMode),
                    web_policy: asWebPolicy(activePlan.web_policy),
                    plan_json: planJSON,
                })
                setActivePlan(planForGeneration)
                setApplyMode(asApplyMode(planForGeneration.apply_mode))
            }

            await api.docCreation.confirmPlan(planForGeneration.id)
            return api.docCreation.generatePlan(planForGeneration.id)
        },
        onSuccess: async (res) => {
            setActivePlan(res.plan)
            if (res.proposal.status === 'applied') {
                setPreviewProposalId(null)
                setLiveMarkdown(null)
                toast.success('已自动应用生成结果')
            } else {
                setPreviewProposalId(res.proposal.id)
                toast.success('已生成修改建议')
            }
            await invalidateDocumentState()
        },
        onError: (err) => toast.error(errorMessage(err, '生成建议失败')),
    })

    const recoverDraftMutation = useMutation({
        mutationFn: (revisionId: string) => {
            if (!selectedDocumentId) throw new Error('missing document')
            return api.docCreation.recoverDraft(selectedDocumentId, { revision_id: revisionId })
        },
        onSuccess: async () => {
            setActivePlan(null)
            setPreviewProposalId(null)
            setLiveMarkdown(null)
            await invalidateDocumentState()
            toast.success('已恢复到历史版本')
        },
        onError: (err) => toast.error(errorMessage(err, '恢复历史版本失败')),
    })

    const forkDraftFromRevisionMutation = useMutation<DocCreationDocumentResponse, Error, string>({
        mutationFn: (revisionId: string) => {
            if (!selectedDocumentId) throw new Error('missing document')
            return api.docCreation.forkDraft(selectedDocumentId, {
                revision_id: revisionId,
                title: selectedDocument ? `${titleFromGoal(selectedDocument.title)}-复刻` : undefined,
            })
        },
        onSuccess: async (res) => {
            setSelectedDocumentId(res.document.id)
            setActivePlan(null)
            setPreviewProposalId(null)
            setLiveMarkdown(null)
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'documents'] })
            toast.success('已基于该版本另存为新草稿')
        },
        onError: (err) => toast.error(errorMessage(err, '另存为新草稿失败')),
    })

    const applyProposalMutation = useMutation({
        mutationFn: (proposalId: string) => api.docCreation.applyProposal(proposalId),
        onSuccess: async () => {
            setPreviewProposalId(null)
            setLiveMarkdown(null)
            await invalidateDocumentState()
            toast.success('已接受建议')
        },
        onError: (err) => toast.error(errorMessage(err, '接受建议失败')),
    })

    const rejectProposalMutation = useMutation({
        mutationFn: (proposalId: string) => api.docCreation.rejectProposal(proposalId),
        onSuccess: async () => {
            setPreviewProposalId(null)
            await invalidateDocumentState()
            toast.success('已拒绝建议')
        },
        onError: (err) => toast.error(errorMessage(err, '拒绝建议失败')),
    })

    const handleTitleBlur = useCallback(() => {
        if (!selectedDocument || !titleDraft.trim() || titleDraft.trim() === selectedDocument.title) return
        saveDocumentMutation.mutate({ title: titleDraft.trim() })
    }, [saveDocumentMutation, selectedDocument, titleDraft])

    const handleEditorSave = useCallback(
        async (markdown: string) => {
            await saveDocumentMutation.mutateAsync({ markdown })
        },
        [saveDocumentMutation],
    )

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col bg-background text-foreground">
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/60 px-4">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-muted/40">
                        <FileText className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h1 className="text-sm font-semibold">创作模式</h1>
                            <Badge variant="outline" className="h-5 text-[10px]">Live</Badge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                            {selectedDocument ? selectedDocument.title : '跨项目文档创作工作台'}
                        </p>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <Select
                        value={selectedDocumentId ?? ''}
                        onChange={(e) => {
                            setSelectedDocumentId(e.target.value || null)
                            setActivePlan(null)
                        }}
                        className="h-9 w-[240px] shrink-0 text-xs"
                        aria-label="选择草稿"
                    >
                        <option value="">选择草稿</option>
                        {documentsFromDraftList.map((doc) => (
                            <option key={doc.id} value={doc.id}>{doc.title}</option>
                        ))}
                    </Select>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => createDraftMutation.mutate(goal ? titleFromGoal(goal) : undefined)}
                        isLoading={createDraftMutation.isPending}
                    >
                        <FilePlus2 className="mr-1.5 h-3.5 w-3.5" />
                        新建
                    </Button>
                    <SaveStateBadge status={saveStatus} />
                </div>
            </header>

            <main className="grid min-h-0 flex-1 grid-cols-[340px_minmax(0,1fr)_320px] overflow-hidden">
                <aside className="min-h-0 overflow-y-auto border-r border-border/60 bg-muted/20 p-4">
                    <TracePanel
                        activePlan={activePlan}
                        proposals={proposals}
                        previewProposalId={previewProposalId}
                        setPreviewProposalId={setPreviewProposalId}
                        onApply={(id) => applyProposalMutation.mutate(id)}
                        onReject={(id) => rejectProposalMutation.mutate(id)}
                        applyPending={applyProposalMutation.isPending}
                        rejectPending={rejectProposalMutation.isPending}
                        revisions={revisionsQuery.data?.revisions ?? []}
                        loading={proposalsQuery.isLoading || revisionsQuery.isLoading}
                        onRecoverRevision={(revisionId) => recoverDraftMutation.mutate(revisionId)}
                        onForkRevision={(revisionId) => forkDraftFromRevisionMutation.mutate(revisionId)}
                        recoverPending={recoverDraftMutation.isPending}
                        forkPending={forkDraftFromRevisionMutation.isPending}
                    />
                </aside>

                <section className="min-h-0 overflow-hidden">
                    {documentsQuery.isLoading || documentQuery.isLoading ? (
                        <div className="space-y-4 p-5">
                            <Skeleton className="h-10 w-2/3" />
                            <Skeleton className="h-[calc(100vh-230px)] rounded-md" />
                        </div>
                    ) : selectedDocument ? (
                        <LiveDocumentWorkspace
                            document={selectedDocument}
                            titleDraft={titleDraft}
                            setTitleDraft={setTitleDraft}
                            onTitleBlur={handleTitleBlur}
                            liveMarkdown={liveMarkdown}
                            displayMarkdown={displayMarkdown}
                            previewProposal={previewProposal}
                            onEditorChange={(markdown) => {
                                setLiveMarkdown(markdown)
                                if (previewProposalId) setPreviewProposalId(null)
                            }}
                            onEditorSave={handleEditorSave}
                            saving={saveDocumentMutation.isPending}
                        />
                    ) : (
                        <EmptyWorkbench
                            onCreate={() => createDraftMutation.mutate(goal ? titleFromGoal(goal) : undefined)}
                            pending={createDraftMutation.isPending}
                        />
                    )}
                </section>

                <aside className="min-h-0 overflow-y-auto border-l border-border/60 bg-muted/20 p-4">
                    <CreationControlPanel
                        goal={goal}
                        setGoal={setGoal}
                        operationIntent={operationIntent}
                        setOperationIntent={setOperationIntent}
                        outputLanguage={outputLanguage}
                        setOutputLanguage={setOutputLanguage}
                        templates={templates}
                        selectedTemplateVersionId={selectedTemplateVersionId}
                        setSelectedTemplateVersionId={setSelectedTemplateVersionId}
                        sourceProjects={sourceProjects}
                        selectedSourceProjectIds={selectedSourceProjectIds}
                        setSelectedSourceProjectIds={setSelectedSourceProjectIds}
                        sourceProjectsLoading={projectsQuery.isLoading}
                        diagramSets={diagramSets}
                        selectedDiagramSetIds={selectedDiagramSetIds}
                        setSelectedDiagramSetIds={setSelectedDiagramSetIds}
                        diagramSetsLoading={diagramSetsQuery.isLoading}
                        activePlan={activePlan}
                        onCreatePlan={() => createPlanMutation.mutate()}
                        onGenerateProposal={() => generateProposalMutation.mutate()}
                        applyMode={applyMode}
                        setApplyMode={setApplyMode}
                        planJsonText={planJsonText}
                        onPlanJsonChange={handlePlanJsonChange}
                        planJsonError={planJsonError}
                        onSavePlanJson={() => savePlanJsonMutation.mutate()}
                        savePlanJsonPending={savePlanJsonMutation.isPending}
                        createPending={createPlanMutation.isPending}
                        generatePending={generateProposalMutation.isPending}
                    />
                </aside>
            </main>
        </div>
    )
}

function CreationControlPanel({
    goal,
    setGoal,
    operationIntent,
    setOperationIntent,
    outputLanguage,
    setOutputLanguage,
    templates,
    selectedTemplateVersionId,
    setSelectedTemplateVersionId,
    sourceProjects,
    selectedSourceProjectIds,
    setSelectedSourceProjectIds,
    sourceProjectsLoading,
    diagramSets,
    selectedDiagramSetIds,
    setSelectedDiagramSetIds,
    diagramSetsLoading,
    activePlan,
    onCreatePlan,
    onGenerateProposal,
    applyMode,
    setApplyMode,
    planJsonText,
    onPlanJsonChange,
    planJsonError,
    onSavePlanJson,
    savePlanJsonPending,
    createPending,
    generatePending,
}: {
    goal: string
    setGoal: (value: string) => void
    operationIntent: OperationIntent
    setOperationIntent: (value: OperationIntent) => void
    outputLanguage: OutputLanguage
    setOutputLanguage: (value: OutputLanguage) => void
    templates: Array<{ id: string; template_name: string; template_slug: string; version_no: number }>
    selectedTemplateVersionId: string
    setSelectedTemplateVersionId: (value: string) => void
    sourceProjects: Project[]
    selectedSourceProjectIds: string[]
    setSelectedSourceProjectIds: (value: string[]) => void
    sourceProjectsLoading: boolean
    diagramSets: DiagramSetDetail[]
    selectedDiagramSetIds: string[]
    setSelectedDiagramSetIds: (value: string[]) => void
    diagramSetsLoading: boolean
    activePlan: DocCreationPlan | null
    onCreatePlan: () => void
    onGenerateProposal: () => void
    applyMode: ApplyMode
    setApplyMode: (mode: ApplyMode) => void
    planJsonText: string
    onPlanJsonChange: (value: string) => void
    planJsonError: string
    onSavePlanJson: () => void
    savePlanJsonPending: boolean
    createPending: boolean
    generatePending: boolean
}) {
    const hasPendingSourceChange = Boolean(activePlan && !sameStringArray(activePlan.source_project_ids, selectedSourceProjectIds))
    const hasPendingDocumentTemplateChange = Boolean(
        activePlan && (activePlan.document_template_version_id ?? '') !== selectedTemplateVersionId,
    )
    const hasPendingDiagramTemplateChange = Boolean(
        activePlan && !sameStringArray(planDiagramSetIds(activePlan.plan_json), selectedDiagramSetIds),
    )
    const hasPendingTemplateChange = hasPendingDocumentTemplateChange || hasPendingDiagramTemplateChange
    const activePlanSourceNames = activePlan ? sourceNames(sourceProjects, activePlan.source_project_ids) : []
    const selectedSourceNames = sourceNames(sourceProjects, selectedSourceProjectIds)
    const activePlanTemplateName = activePlan ? templateName(templates, activePlan.document_template_version_id, planTemplateSlug(activePlan.plan_json)) : ''
    const selectedTemplateName = selectedTemplateVersionId ? templateName(templates, selectedTemplateVersionId) : '无模板'
    const activePlanDiagramSetIds = activePlan ? planDiagramSetIds(activePlan.plan_json) : []
    const activePlanDiagramNames = diagramSetNames(diagramSets, activePlanDiagramSetIds)
    const selectedDiagramNames = diagramSetNames(diagramSets, selectedDiagramSetIds)
    const hasPlanJsonError = Boolean(planJsonError)

    return (
        <div className="space-y-5">
            <PanelTitle icon={<Sparkles className="h-4 w-4" />} title="创作输入" />

            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">目标</label>
                <Textarea
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="写一份跨项目技术设计，说明目标、证据、方案和验证计划"
                    className="min-h-[120px] resize-none text-sm"
                />
            </div>

            <SourceProjectPicker
                projects={sourceProjects}
                selectedIds={selectedSourceProjectIds}
                onChange={setSelectedSourceProjectIds}
                loading={sourceProjectsLoading}
            />

            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">操作</label>
                <div className="grid grid-cols-4 gap-1 rounded-md border border-border bg-background p-1">
                    {OPERATION_OPTIONS.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            onClick={() => setOperationIntent(option.value)}
                            className={[
                                'h-8 rounded text-xs font-medium transition-colors',
                                operationIntent === option.value
                                    ? 'bg-foreground text-background'
                                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                            ].join(' ')}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">应用模式</label>
                <div className="grid grid-cols-2 gap-1 rounded-md border border-border bg-background p-1">
                    {(['confirm', 'auto'] as const).map((mode) => (
                        <button
                            key={mode}
                            type="button"
                            onClick={() => setApplyMode(mode)}
                            className={[
                                'h-8 rounded text-xs font-medium transition-colors',
                                applyMode === mode
                                    ? 'bg-foreground text-background'
                                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                            ].join(' ')}
                        >
                            {mode === 'confirm' ? '确认模式' : '自动应用'}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
                <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">语言</label>
                    <div className="grid grid-cols-2 gap-1 rounded-md border border-border bg-background p-1">
                        {(['zh', 'en'] as const).map((lang) => (
                            <button
                                key={lang}
                                type="button"
                                onClick={() => setOutputLanguage(lang)}
                                className={[
                                    'h-8 rounded text-xs font-medium transition-colors',
                                    outputLanguage === lang
                                        ? 'bg-foreground text-background'
                                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                                ].join(' ')}
                            >
                                {lang.toUpperCase()}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">模板</label>
                    <Select
                        value={selectedTemplateVersionId}
                        onChange={(e) => setSelectedTemplateVersionId(e.target.value)}
                        className="h-10 text-xs"
                    >
                        <option value="">无模板</option>
                        {templates.map((template) => (
                            <option key={template.id} value={template.id}>
                                {template.template_name} v{template.version_no}
                            </option>
                        ))}
                    </Select>
                </div>
            </div>

            <DiagramSetPicker
                diagramSets={diagramSets}
                selectedIds={selectedDiagramSetIds}
                onChange={setSelectedDiagramSetIds}
                loading={diagramSetsLoading}
            />

            <div className="grid grid-cols-2 gap-2">
                <Button onClick={onCreatePlan} isLoading={createPending} disabled={!goal.trim()} size="sm">
                    <GitBranch className="mr-1.5 h-3.5 w-3.5" />
                    生成计划
                </Button>
                <Button
                    variant="outline"
                    onClick={onGenerateProposal}
                    isLoading={generatePending}
                    disabled={!activePlan}
                    size="sm"
                >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                    生成建议
                </Button>
            </div>

            <div className="rounded-md border border-border bg-background p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium">plan_json</span>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onSavePlanJson}
                        isLoading={savePlanJsonPending}
                        disabled={!activePlan || hasPlanJsonError}
                        className="h-7 px-2 text-[11px]"
                    >
                        保存 plan_json
                    </Button>
                </div>
                <Textarea
                    value={planJsonText}
                    onChange={(e) => onPlanJsonChange(e.target.value)}
                    className="min-h-[180px] resize-none font-mono text-[11px]"
                />
                {hasPlanJsonError ? <p className="mt-1.5 text-[11px] text-destructive">{planJsonError}</p> : null}
            </div>

            <div className="rounded-md border border-border bg-background p-3">
                <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium">当前计划</span>
                    {activePlan ? <StatusBadge status={activePlan.status} /> : <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">未开始</Badge>}
                </div>
                {activePlan ? (
                    <div className="space-y-2 text-xs text-muted-foreground">
                        <p className="line-clamp-3 text-foreground">{activePlan.goal}</p>
                        <div className="flex flex-wrap gap-1">
                            <Badge variant="secondary" className="text-[10px]">{activePlan.operation_intent}</Badge>
                            <Badge variant="secondary" className="text-[10px]">{activePlan.output_language}</Badge>
                            <Badge variant="secondary" className="text-[10px]">{activePlan.web_policy}</Badge>
                            <Badge variant="secondary" className="text-[10px]">{activePlan.apply_mode === 'auto' ? '自动应用' : '确认模式'}</Badge>
                            <Badge variant="secondary" className="text-[10px]">{activePlan.source_project_ids.length} 来源</Badge>
                            {hasPendingSourceChange ? <Badge variant="outline" className="text-[10px]">来源待同步</Badge> : null}
                            {hasPendingTemplateChange ? <Badge variant="outline" className="text-[10px]">模板待同步</Badge> : null}
                        </div>
                        <p className="line-clamp-2">文档模板：{activePlanTemplateName || '无模板'}</p>
                        <p className="line-clamp-2">
                            图表模板：{activePlanDiagramSetIds.length ? `${activePlanDiagramSetIds.length} 个 · ${activePlanDiagramNames.join('、')}` : '未指定'}
                        </p>
                        {activePlan.source_project_ids.length ? (
                            <p className="line-clamp-2">来源：{activePlanSourceNames.join('、')}</p>
                        ) : (
                            <p>来源：未指定项目</p>
                        )}
                        {hasPendingSourceChange ? (
                            <p className="line-clamp-2">待同步来源：{selectedSourceNames.length ? selectedSourceNames.join('、') : '未指定项目'}</p>
                        ) : null}
                        {hasPendingDocumentTemplateChange ? (
                            <p className="line-clamp-2">待同步文档模板：{selectedTemplateName}</p>
                        ) : null}
                        {hasPendingDiagramTemplateChange ? (
                            <p className="line-clamp-2">待同步图表模板：{selectedDiagramNames.length ? selectedDiagramNames.join('、') : '未指定'}</p>
                        ) : null}
                    </div>
                ) : (
                    <div className="space-y-1 text-xs text-muted-foreground">
                        <p>尚未生成计划</p>
                        {selectedSourceProjectIds.length ? (
                            <p className="line-clamp-2">已选来源：{selectedSourceNames.join('、')}</p>
                        ) : null}
                        {selectedTemplateVersionId ? <p className="line-clamp-2">已选文档模板：{selectedTemplateName}</p> : null}
                        {selectedDiagramSetIds.length ? (
                            <p className="line-clamp-2">已选图表模板：{selectedDiagramNames.join('、')}</p>
                        ) : null}
                    </div>
                )}
            </div>
        </div>
    )
}

function SourceProjectPicker({
    projects,
    selectedIds,
    onChange,
    loading,
}: {
    projects: Project[]
    selectedIds: string[]
    onChange: (value: string[]) => void
    loading: boolean
}) {
    const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
    const toggleProject = (projectId: string) => {
        if (selectedSet.has(projectId)) {
            onChange(selectedIds.filter((id) => id !== projectId))
        } else {
            onChange([...selectedIds, projectId])
        }
    }

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-muted-foreground">项目来源</label>
                <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">{selectedIds.length} 已选</Badge>
            </div>

            {loading ? (
                <div className="space-y-2">
                    <Skeleton className="h-9 rounded-md" />
                    <Skeleton className="h-9 rounded-md" />
                </div>
            ) : projects.length ? (
                <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border border-border bg-background p-1.5">
                    {projects.map((project) => {
                        const checked = selectedSet.has(project.id)
                        return (
                            <label
                                key={project.id}
                                className={[
                                    'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors',
                                    checked ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                                ].join(' ')}
                            >
                                <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleProject(project.id)}
                                    className="h-3.5 w-3.5 shrink-0 accent-foreground"
                                />
                                <span className="min-w-0 flex-1 truncate">{project.name}</span>
                                <Badge variant="secondary" className="h-5 shrink-0 text-[10px]">
                                    {project.language || project.visibility}
                                </Badge>
                            </label>
                        )
                    })}
                </div>
            ) : (
                <EmptyLine text="暂无可选项目" />
            )}
        </div>
    )
}

function DiagramSetPicker({
    diagramSets,
    selectedIds,
    onChange,
    loading,
}: {
    diagramSets: DiagramSetDetail[]
    selectedIds: string[]
    onChange: (value: string[]) => void
    loading: boolean
}) {
    const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
    const toggleDiagramSet = (diagramSetId: string) => {
        if (selectedSet.has(diagramSetId)) {
            onChange(selectedIds.filter((id) => id !== diagramSetId))
        } else {
            onChange([...selectedIds, diagramSetId])
        }
    }

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-muted-foreground">图表模板</label>
                <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">{selectedIds.length} 已选</Badge>
            </div>

            {loading ? (
                <div className="space-y-2">
                    <Skeleton className="h-9 rounded-md" />
                    <Skeleton className="h-9 rounded-md" />
                </div>
            ) : diagramSets.length ? (
                <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border border-border bg-background p-1.5">
                    {diagramSets.map((diagramSet) => {
                        const checked = selectedSet.has(diagramSet.id)
                        return (
                            <label
                                key={diagramSet.id}
                                className={[
                                    'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs transition-colors',
                                    checked ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                                ].join(' ')}
                            >
                                <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleDiagramSet(diagramSet.id)}
                                    className="h-3.5 w-3.5 shrink-0 accent-foreground"
                                />
                                <span className="min-w-0 flex-1 truncate">{diagramSet.name}</span>
                                <Badge variant="secondary" className="h-5 shrink-0 text-[10px]">
                                    {diagramSet.engine}
                                </Badge>
                            </label>
                        )
                    })}
                </div>
            ) : (
                <EmptyLine text="暂无可选图表模板" />
            )}
        </div>
    )
}

function LiveDocumentWorkspace({
    document,
    titleDraft,
    setTitleDraft,
    onTitleBlur,
    displayMarkdown,
    previewProposal,
    onEditorChange,
    onEditorSave,
    saving,
}: {
    document: DocumentItem
    titleDraft: string
    setTitleDraft: (value: string) => void
    onTitleBlur: () => void
    liveMarkdown: string | null
    displayMarkdown: string
    previewProposal: DocCreationProposal | null
    onEditorChange: (value: string) => void
    onEditorSave: (value: string) => Promise<void>
    saving: boolean
}) {
    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="shrink-0 border-b border-border/60 px-5 py-3">
                <Input
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onBlur={onTitleBlur}
                    className="h-10 border-none px-0 text-2xl font-semibold shadow-none focus-visible:ring-0"
                    placeholder="无标题创作"
                />
                <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{document.word_count} 字</span>
                    <span>·</span>
                    <span>更新于 {formatDate(document.updated_at, 'zh')}</span>
                    {saving ? (
                        <>
                            <span>·</span>
                            <Loader2 className="h-3 w-3 animate-spin" />
                        </>
                    ) : null}
                    {previewProposal ? (
                        <>
                            <span>·</span>
                            <Badge variant="outline" className="h-5 text-[10px]">
                                正在预览 proposal
                            </Badge>
                        </>
                    ) : null}
                </div>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-2">
                <div className="min-h-0 border-r border-border/60 p-4">
                    <div className="mb-2 flex items-center justify-between">
                        <PanelTitle icon={<PenLine className="h-4 w-4" />} title="Markdown" />
                        <Badge variant="secondary" className="h-5 text-[10px]">autosave</Badge>
                    </div>
                    <MarkdownSourceEditor
                        documentId={document.id}
                        initialValue={document.markdown ?? ''}
                        onChange={onEditorChange}
                        onSave={onEditorSave}
                        height="calc(100vh - 265px)"
                    />
                </div>
                <div className="min-h-0 overflow-y-auto p-4">
                    <div className="mb-2 flex items-center justify-between">
                        <PanelTitle icon={<Eye className="h-4 w-4" />} title="Live 预览" />
                        <Badge variant="secondary" className="h-5 text-[10px]">GFM</Badge>
                    </div>
                    {displayMarkdown.trim() ? (
                        <MarkdownView
                            markdown={displayMarkdown}
                            theme="things"
                            className="min-h-[calc(100vh-265px)] rounded-md border border-border bg-background px-6 py-5"
                        />
                    ) : (
                        <div className="flex min-h-[calc(100vh-265px)] items-center justify-center rounded-md border border-dashed border-border bg-background text-sm text-muted-foreground">
                            暂无正文
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

function TracePanel({
    activePlan,
    proposals,
    previewProposalId,
    setPreviewProposalId,
    onApply,
    onReject,
    applyPending,
    rejectPending,
    revisions,
    loading,
    onRecoverRevision,
    onForkRevision,
    recoverPending,
    forkPending,
}: {
    activePlan: DocCreationPlan | null
    proposals: DocCreationProposal[]
    previewProposalId: string | null
    setPreviewProposalId: (value: string | null) => void
    onApply: (id: string) => void
    onReject: (id: string) => void
    applyPending: boolean
    rejectPending: boolean
    onRecoverRevision: (revisionId: string) => void
    onForkRevision: (revisionId: string) => void
    recoverPending: boolean
    forkPending: boolean
    revisions: Array<{ id: string; change_kind: string; summary?: string; created_at: string }>
    loading: boolean
}) {
    const hasProposalRecord = proposals.length > 0
    const hasAppliedRevision =
        proposals.some((p) => p.status === 'applied') || revisions.some((r) => r.change_kind === 'agent_suggestion')
    const hasPlanRecord = Boolean(activePlan) || hasProposalRecord
    const traceProposal = useMemo(
        () => (previewProposalId ? proposals.find((proposal) => proposal.id === previewProposalId) : proposals[0]) ?? null,
        [previewProposalId, proposals],
    )

    return (
        <div className="space-y-5">
            <PanelTitle icon={<Clock3 className="h-4 w-4" />} title="过程" />

            <div className="rounded-md border border-border bg-background p-3">
                <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium">执行 trace</span>
                    {activePlan ? (
                        <StatusBadge status={activePlan.status} />
                    ) : hasAppliedRevision ? (
                        <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px] text-emerald-700">已写入</Badge>
                    ) : hasProposalRecord ? (
                        <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px] text-amber-700">有建议</Badge>
                    ) : (
                        <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">待开始</Badge>
                    )}
                </div>
                <ol className="space-y-2 text-xs">
                    <TraceItem done={hasPlanRecord} label="读取用户目标与模板" />
                    <TraceItem done={hasPlanRecord} label="生成可确认计划" />
                    <TraceItem done={hasProposalRecord} label="产出可审查 proposal" />
                    <TraceItem done={hasAppliedRevision} label="写入 document revision" />
                </ol>
                {activePlan ? (
                    <p className="mt-3 truncate text-xs text-muted-foreground">计划 ID：{activePlan.id}</p>
                ) : hasProposalRecord ? (
                    <p className="mt-3 text-xs text-muted-foreground">已从历史建议与版本记录恢复过程状态</p>
                ) : (
                    <p className="mt-3 text-xs text-muted-foreground">暂无执行记录</p>
                )}
            </div>

            <ProposalEvidencePanel proposal={traceProposal} activePlan={activePlan} />

            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <PanelTitle icon={<Sparkles className="h-4 w-4" />} title="建议" />
                    {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : null}
                </div>
                {proposals.length ? (
                    <div className="space-y-2">
                        {proposals.map((proposal) => (
                            <div key={proposal.id} className="rounded-md border border-border bg-background p-3">
                                <div className="mb-2 flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="truncate text-xs font-medium">{proposal.summary || proposal.operation_type}</p>
                                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                                            {formatDate(proposal.created_at, 'zh')}
                                        </p>
                                    </div>
                                    <StatusBadge status={proposal.status} />
                                </div>
                                <ProposalSourceBadges proposal={proposal} />
                                <div className="flex flex-wrap gap-1.5">
                                    <Button
                                        variant={previewProposalId === proposal.id ? 'secondary' : 'outline'}
                                        size="sm"
                                        onClick={() => setPreviewProposalId(previewProposalId === proposal.id ? null : proposal.id)}
                                        className="h-7 px-2 text-[11px]"
                                    >
                                        <Eye className="mr-1 h-3 w-3" />
                                        预览
                                    </Button>
                                    <Button
                                        size="sm"
                                        onClick={() => onApply(proposal.id)}
                                        disabled={proposal.status !== 'pending' || applyPending}
                                        className="h-7 px-2 text-[11px]"
                                    >
                                        <Check className="mr-1 h-3 w-3" />
                                        接受
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => onReject(proposal.id)}
                                        disabled={proposal.status !== 'pending' || rejectPending}
                                        className="h-7 px-2 text-[11px]"
                                    >
                                        <X className="mr-1 h-3 w-3" />
                                        拒绝
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <EmptyLine text="暂无建议" />
                )}
            </div>

            <div className="space-y-2">
                <PanelTitle icon={<GitBranch className="h-4 w-4" />} title="版本" />
                {revisions.length ? (
                    <div className="space-y-2">
                        {revisions.slice(0, 8).map((revision) => (
                            <div key={revision.id} className="rounded-md border border-border bg-background p-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="truncate text-xs font-medium">{revision.summary || revision.change_kind}</span>
                                    <Badge variant="secondary" className="h-5 text-[10px]">{revision.change_kind}</Badge>
                                </div>
                                <p className="mt-1 text-[11px] text-muted-foreground">{formatDate(revision.created_at, 'zh')}</p>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => onRecoverRevision(revision.id)}
                                        disabled={recoverPending}
                                        className="h-7 px-2 text-[11px]"
                                    >
                                        <RefreshCw className="mr-1 h-3 w-3" />
                                        恢复到版本
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => onForkRevision(revision.id)}
                                        disabled={forkPending}
                                        className="h-7 px-2 text-[11px]"
                                    >
                                        <GitBranch className="mr-1 h-3 w-3" />
                                        另存为新草稿
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <EmptyLine text="暂无版本" />
                )}
            </div>
        </div>
    )
}

function ProposalEvidencePanel({
    proposal,
    activePlan,
}: {
    proposal: DocCreationProposal | null
    activePlan: DocCreationPlan | null
}) {
    if (!proposal) {
        return (
            <div className="rounded-md border border-border bg-background p-3">
                <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium">证据与过程</span>
                    <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">无 proposal</Badge>
                </div>
                <EmptyLine text="暂无证据" />
            </div>
        )
    }

    const patch = proposalPatch(proposal.patch_json)
    const evidenceRefs = proposalEvidenceRefs(proposal.evidence_refs)
    const planId = patch.planId || proposal.plan_id || activePlan?.id || ''
    const goal = patch.goal || activePlan?.goal || proposal.summary || '未记录'
    const generatedAt = patch.generatedAt || proposal.created_at
    const templateLabel = patch.documentTemplateName
        ? `${patch.documentTemplateName}${patch.documentTemplateVersionNo ? ` v${patch.documentTemplateVersionNo}` : ''}`
        : patch.documentTemplateSlug || shortId(patch.documentTemplateVersionId) || '未记录'

    return (
        <div className="rounded-md border border-border bg-background p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium">证据与过程</span>
                <StatusBadge status={proposal.status} />
            </div>

            <div className="space-y-2 text-xs">
                <TraceFact label="操作" value={patch.operationType || proposal.operation_type || '未记录'} />
                <TraceFact label="计划" value={planId ? shortId(planId) : '未记录'} title={planId || undefined} />
                <TraceFact label="目标" value={goal} />
                <TraceFact label="生成" value={generatedAt ? formatDate(generatedAt, 'zh') : '未记录'} />

                <div className="flex flex-wrap gap-1 pt-1">
                    <Badge variant="secondary" className="text-[10px]">{patch.sourceProjectIds.length} 项目</Badge>
                    <Badge variant="secondary" className="max-w-full truncate text-[10px]">模板：{templateLabel}</Badge>
                    <Badge variant="secondary" className="text-[10px]">{patch.diagramSetIds.length} 图表</Badge>
                    {patch.diagramUsages.length ? (
                        <Badge variant="outline" className="text-[10px]">{patch.diagramUsages.length} 图表用法</Badge>
                    ) : null}
                </div>

                <div className="space-y-1 pt-2">
                    <p className="text-[11px] font-medium text-muted-foreground">证据引用</p>
                    {evidenceRefs.length ? (
                        <ul className="space-y-1">
                            {evidenceRefs.map((ref, index) => (
                                <li key={`${ref.type}-${ref.id}-${index}`} className="flex min-w-0 items-center gap-2 text-[11px]">
                                    <Badge variant="outline" className="h-5 shrink-0 text-[10px]">{ref.type}</Badge>
                                    <span className="min-w-0 truncate" title={ref.title}>{ref.label}</span>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-[11px] text-muted-foreground">未记录 evidence refs</p>
                    )}
                </div>
            </div>
        </div>
    )
}

function ProposalSourceBadges({ proposal }: { proposal: DocCreationProposal }) {
    const patch = proposalPatch(proposal.patch_json)
    const evidenceRefs = proposalEvidenceRefs(proposal.evidence_refs)
    const hasTemplate = Boolean(patch.documentTemplateName || patch.documentTemplateSlug || patch.documentTemplateVersionId)

    if (!patch.sourceProjectIds.length && !patch.diagramSetIds.length && !hasTemplate && !evidenceRefs.length) {
        return null
    }

    return (
        <div className="mb-2 flex flex-wrap gap-1">
            {patch.sourceProjectIds.length ? (
                <Badge variant="secondary" className="text-[10px]">{patch.sourceProjectIds.length} 项目证据</Badge>
            ) : null}
            {hasTemplate ? (
                <Badge variant="secondary" className="max-w-full truncate text-[10px]">
                    {patch.documentTemplateName || patch.documentTemplateSlug || '文档模板'}
                </Badge>
            ) : null}
            {patch.diagramSetIds.length ? (
                <Badge variant="secondary" className="text-[10px]">{patch.diagramSetIds.length} 图表模板</Badge>
            ) : null}
            {evidenceRefs.length ? (
                <Badge variant="outline" className="text-[10px]">{evidenceRefs.length} refs</Badge>
            ) : null}
        </div>
    )
}

function TraceFact({ label, value, title }: { label: string; value: string; title?: string }) {
    return (
        <div className="grid grid-cols-[46px_minmax(0,1fr)] gap-2 text-[11px]">
            <span className="text-muted-foreground">{label}</span>
            <span className="truncate text-foreground" title={title ?? value}>{value}</span>
        </div>
    )
}

function SaveStateBadge({ status }: { status: SaveStatus }) {
    if (status === 'saving') {
        return (
            <Badge variant="outline" className="h-8 shrink-0 gap-1.5 whitespace-nowrap">
                <Loader2 className="h-3 w-3 animate-spin" />
                保存中
            </Badge>
        )
    }
    if (status === 'saved') {
        return (
            <Badge variant="outline" className="h-8 shrink-0 gap-1.5 whitespace-nowrap text-emerald-700">
                <Check className="h-3 w-3" />
                已保存
            </Badge>
        )
    }
    if (status === 'error') {
        return (
            <Badge variant="outline" className="h-8 shrink-0 whitespace-nowrap text-destructive">
                保存失败
            </Badge>
        )
    }
    return (
        <Badge variant="outline" className="h-8 shrink-0 gap-1.5 whitespace-nowrap">
            <RefreshCw className="h-3 w-3" />
            待编辑
        </Badge>
    )
}

function StatusBadge({ status }: { status: string }) {
    const tone =
        status === 'applied' || status === 'executed' || status === 'confirmed'
            ? 'text-emerald-700'
            : status === 'pending' || status === 'draft'
                ? 'text-amber-700'
                : status === 'conflicted'
                    ? 'text-destructive'
                    : 'text-muted-foreground'
    return (
        <Badge variant="outline" className={`h-5 whitespace-nowrap text-[10px] ${tone}`}>
            {statusLabel(status)}
        </Badge>
    )
}

function statusLabel(status: string) {
    const labels: Record<string, string> = {
        draft: '草稿',
        pending: '待处理',
        confirmed: '已确认',
        executed: '已执行',
        applied: '已接受',
        rejected: '已拒绝',
        conflicted: '冲突',
    }
    return labels[status] ?? status
}

function TraceItem({ done, label }: { done: boolean; label: string }) {
    return (
        <li className="flex items-center gap-2">
            <span className={`flex h-4 w-4 items-center justify-center rounded-full border ${done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-border text-muted-foreground'}`}>
                {done ? <Check className="h-2.5 w-2.5" /> : null}
            </span>
            <span className={done ? 'text-foreground' : 'text-muted-foreground'}>{label}</span>
        </li>
    )
}

function PanelTitle({ icon, title }: { icon: ReactNode; title: string }) {
    return (
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <span className="text-muted-foreground">{icon}</span>
            {title}
        </div>
    )
}

function EmptyLine({ text }: { text: string }) {
    return (
        <div className="rounded-md border border-dashed border-border bg-background py-6 text-center text-xs text-muted-foreground">
            {text}
        </div>
    )
}

function EmptyWorkbench({ onCreate, pending }: { onCreate: () => void; pending: boolean }) {
    return (
        <div className="flex h-full items-center justify-center p-6">
            <div className="w-full max-w-md rounded-md border border-border bg-background p-6 text-center">
                <FileText className="mx-auto h-8 w-8 text-muted-foreground" />
                <h2 className="mt-3 text-base font-semibold">暂无创作草稿</h2>
                <p className="mt-2 text-sm text-muted-foreground">创建一份草稿后即可进入 live 编辑和 proposal 审查。</p>
                <Button className="mt-4" onClick={onCreate} isLoading={pending}>
                    <FilePlus2 className="mr-1.5 h-4 w-4" />
                    新建草稿
                </Button>
            </div>
        </div>
    )
}

function titleFromGoal(goal: string) {
    const normalized = goal.trim().replace(/\s+/g, ' ')
    if (!normalized) return '无标题创作'
    return normalized.length > 36 ? `${normalized.slice(0, 36)}...` : normalized
}

function sourceNames(projects: Project[], ids: string[]) {
    if (!ids.length) return []
    const namesById = new Map(projects.map((project) => [project.id, project.name]))
    return ids.map((id) => namesById.get(id) ?? id.slice(0, 8)).filter(Boolean)
}

function diagramSetNames(diagramSets: DiagramSetDetail[], ids: string[]) {
    if (!ids.length) return []
    const namesById = new Map(diagramSets.map((diagramSet) => [diagramSet.id, diagramSet.name]))
    return ids.map((id) => namesById.get(id) ?? id.slice(0, 8)).filter(Boolean)
}

function templateName(
    templates: Array<{ id: string; template_name: string; template_slug: string; version_no: number }>,
    templateVersionId?: string,
    fallbackSlug?: string,
) {
    const template = templateVersionId ? templates.find((item) => item.id === templateVersionId) : undefined
    if (template) return `${template.template_name} v${template.version_no}`
    return fallbackSlug || ''
}

function creationPlanJson(
    raw: unknown,
    input: { sourceProjectIds: string[]; templateSlug?: string; diagramSetIds: string[] },
) {
    const base = isRecord(raw) ? raw : {}
    return {
        ...base,
        ui_mode: 'live',
        template_slug: input.templateSlug,
        source_project_ids: input.sourceProjectIds,
        diagram_set_ids: input.diagramSetIds,
        trace_level: 'visible',
    }
}

function planDiagramSetIds(raw: unknown) {
    if (!isRecord(raw) || !Array.isArray(raw.diagram_set_ids)) return []
    return raw.diagram_set_ids.filter((value): value is string => typeof value === 'string')
}

function planTemplateSlug(raw: unknown) {
    if (!isRecord(raw) || typeof raw.template_slug !== 'string' || !raw.template_slug) return undefined
    return raw.template_slug
}

function proposalPatch(raw: unknown): ProposalPatchView {
    const patch = isRecord(raw) ? raw : {}
    return {
        operationType: stringValue(patch.operation_type),
        goal: stringValue(patch.goal),
        planId: stringValue(patch.plan_id),
        sourceProjectIds: stringArrayFromUnknown(patch.source_project_ids),
        documentTemplateVersionId: stringValue(patch.document_template_version_id),
        documentTemplateSlug: stringValue(patch.document_template_slug),
        documentTemplateName: stringValue(patch.document_template_name),
        documentTemplateVersionNo: numberValue(patch.document_template_version_no),
        diagramSetIds: stringArrayFromUnknown(patch.diagram_set_ids),
        diagramUsages: recordsFromUnknown(patch.diagram_usages),
        generatedAt: stringValue(patch.generated_at),
    }
}

function proposalEvidenceRefs(raw: unknown): ProposalEvidenceView[] {
    if (!Array.isArray(raw)) return []
    return raw.filter(isRecord).map((ref, index) => {
        const type = stringValue(ref.type) || 'unknown'
        const id = evidenceRefID(ref, index)
        return {
            type,
            id,
            label: evidenceLabel(type, ref, id),
            title: JSON.stringify(ref),
        }
    })
}

function evidenceRefID(ref: Record<string, unknown>, index: number) {
    return (
        stringValue(ref.project_id) ||
        stringValue(ref.template_version_id) ||
        stringValue(ref.template_id) ||
        stringValue(ref.diagram_set_id) ||
        `ref-${index + 1}`
    )
}

function evidenceLabel(type: string, ref: Record<string, unknown>, id: string) {
    if (type === 'project') return `项目 ${shortId(stringValue(ref.project_id) || id)}`
    if (type === 'document_template') {
        return stringValue(ref.template_name) || stringValue(ref.template_slug) || `文档模板 ${shortId(id)}`
    }
    if (type === 'diagram_set') return `图表模板 ${shortId(stringValue(ref.diagram_set_id) || id)}`
    return `${type} ${shortId(id)}`
}

function stringArrayFromUnknown(raw: unknown) {
    if (!Array.isArray(raw)) return []
    return raw.filter((value): value is string => typeof value === 'string' && value.trim() !== '')
}

function recordsFromUnknown(raw: unknown) {
    if (!Array.isArray(raw)) return []
    return raw.filter(isRecord)
}

function stringValue(raw: unknown) {
    return typeof raw === 'string' ? raw.trim() : ''
}

function numberValue(raw: unknown) {
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : null
}

function shortId(value: string) {
    return value ? value.slice(0, 8) : ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function sameStringArray(left: string[], right: string[]) {
    if (left.length !== right.length) return false
    return left.every((value, index) => value === right[index])
}

function errorMessage(err: unknown, fallback: string) {
    return err instanceof Error && err.message ? err.message : fallback
}

function asApplyMode(value: string): ApplyMode {
    return value === 'auto' ? 'auto' : 'confirm'
}

function asWebPolicy(value: string): 'off' | 'ask' | 'auto' {
    return value === 'ask' || value === 'auto' ? value : 'off'
}

function asOperationIntent(value: string): OperationIntent {
    return value === 'rewrite_document' || value === 'append_section' || value === 'replace_section' ? value : 'create'
}

function stableJSONStringify(value: unknown) {
    return JSON.stringify(stableNormalize(value), null, 2)
}

function stableNormalize(raw: unknown): unknown {
    if (Array.isArray(raw)) {
        return raw.map(stableNormalize)
    }

    if (!isRecord(raw)) {
        return raw
    }

    const normalized: Record<string, unknown> = {}
    for (const key of Object.keys(raw).sort()) {
        normalized[key] = stableNormalize(raw[key])
    }
    return normalized
}

function sameStructuredObject(left: unknown, right: unknown) {
    return stableJSONStringify(left) === stableJSONStringify(right)
}
