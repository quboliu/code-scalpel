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
    type DLPDraftResponse,
    type DiscoverProjectsResponse,
    type DocumentCommentThread,
    type DiagramSetDetail,
    type DocCreationCollaborator,
    type DocCreationDocumentResponse,
    type DocCreationPlan,
    type DocCreationPreset,
    type DocCreationProposal,
    type DocCreationProposalTrace,
    type DocumentItem,
    type Project,
    type WebSearchPlanResponse,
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
    generatedBy: string
    agentSessionId: string
    patchStatus: string
    conflictReason: string
    generatedAt: string
    namespaceChain: string[]
}
type ProposalEvidenceView = {
    type: string
    id: string
    citationId: string
    label: string
    title: string
    summary: string
    reference: string
}
type ProposalDiagramBlockView = {
    index: number
    title: string
    engine: string
    source: string
    diagramSetId?: string
}
type CreateDraftInput = string | { title?: string; markdown?: string } | undefined
type PublishDraftInput = {
    project_id: string
    path?: string
    revision_id?: string
    proposal_id?: string
    visibility?: 'project' | 'private'
    overwrite?: boolean
}
type SaveProposalDiagramInput = {
    diagram_index: number
    name?: string
    description?: string
    tags?: string[]
}
type WorkbenchRevisionView = {
    id: string
    change_kind: string
    summary?: string
    created_at: string
    markdown_snapshot?: string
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
    const [dlpResult, setDlpResult] = useState<DLPDraftResponse | null>(null)
    const [webSearchResult, setWebSearchResult] = useState<WebSearchPlanResponse | null>(null)
    const [projectDiscoveryResult, setProjectDiscoveryResult] = useState<DiscoverProjectsResponse | null>(null)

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

    const collaboratorsQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'collaborators', selectedDocumentId],
        queryFn: () => api.docCreation.listCollaborators(selectedDocumentId as string),
        enabled: Boolean(selectedDocumentId),
    })

    const commentsQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'comments', selectedDocumentId],
        queryFn: () => api.docCreation.listComments(selectedDocumentId as string),
        enabled: Boolean(selectedDocumentId),
    })

    const presetsQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'presets'],
        queryFn: () => api.docCreation.listPresets(),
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
    const presets = presetsQuery.data?.presets ?? []
    const collaborators = collaboratorsQuery.data?.collaborators ?? []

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
        mutationFn: (input?: CreateDraftInput) => {
            const title = typeof input === 'string' ? input : input?.title
            const markdown = typeof input === 'string' ? '' : input?.markdown ?? ''
            return api.docCreation.createDraft({
                title: title?.trim() || '无标题创作',
                markdown,
                content: {},
                tags: ['creation-draft'],
            })
        },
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

    const createPresetMutation = useMutation({
        mutationFn: (name: string) => {
            if (!activePlan) throw new Error('请先创建计划')
            return api.docCreation.createPreset({
                from_plan_id: activePlan.id,
                name: name.trim() || titleFromGoal(activePlan.goal),
                tags: ['workbench-doc'],
            })
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'presets'] })
            toast.success('已保存创作 preset')
        },
        onError: (err) => toast.error(errorMessage(err, '保存 preset 失败')),
    })

    const usePresetMutation = useMutation({
        mutationFn: (presetId: string) =>
            api.docCreation.usePreset(presetId, {
                target_document_id: selectedDocumentId ?? undefined,
            }),
        onSuccess: (res) => {
            const plan = res.plan
            setActivePlan(plan)
            setGoal(plan.goal)
            setOutputLanguage(plan.output_language === 'en' ? 'en' : 'zh')
            setApplyMode(asApplyMode(plan.apply_mode))
            setOperationIntent(asOperationIntent(plan.operation_intent))
            setSelectedSourceProjectIds(plan.source_project_ids ?? [])
            setSelectedTemplateVersionId(plan.document_template_version_id ?? '')
            setSelectedDiagramSetIds(planDiagramSetIds(plan.plan_json))
            toast.success(`已套用 preset：${res.preset.name}`)
        },
        onError: (err) => toast.error(errorMessage(err, '套用 preset 失败')),
    })

    const createTemplateFromDraftMutation = useMutation({
        mutationFn: (input: { name: string; slug?: string; description?: string; sanitize: boolean }) => {
            if (!selectedDocumentId) throw new Error('请先选择草稿')
            return api.docCreation.createTemplateFromDraft(selectedDocumentId, {
                name: input.name.trim(),
                slug: input.slug?.trim() || undefined,
                description: input.description?.trim() || undefined,
                sanitize: input.sanitize,
                tags: ['workbench-doc'],
            })
        },
        onSuccess: async (res) => {
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'templates'] })
            setSelectedTemplateVersionId(res.template_version.id)
            if (res.dlp_scan_run) {
                setDlpResult({
                    scan_run: res.dlp_scan_run,
                    findings: res.dlp_findings ?? [],
                    redacted_markdown: '',
                })
            }
            toast.success(`已保存为模板：${res.template.name}`)
        },
        onError: (err) => toast.error(errorMessage(err, '保存模板失败')),
    })

    const scanDlpMutation = useMutation({
        mutationFn: () => {
            if (!selectedDocumentId) throw new Error('请先选择草稿')
            return api.docCreation.scanDraftDlp(selectedDocumentId, { mode: 'semantic' })
        },
        onSuccess: (res) => {
            setDlpResult(res)
            toast.success(`DLP 扫描完成：${res.findings.length} 个发现`)
        },
        onError: (err) => toast.error(errorMessage(err, 'DLP 扫描失败')),
    })

    const redactDlpMutation = useMutation({
        mutationFn: (apply: boolean) => {
            if (!selectedDocumentId) throw new Error('请先选择草稿')
            return api.docCreation.redactDraftDlp(selectedDocumentId, {
                mode: 'semantic',
                apply,
                summary: 'DLP 脱敏',
            })
        },
        onSuccess: async (res) => {
            setDlpResult(res)
            if (res.revision) {
                await Promise.all([
                    queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'document', selectedDocumentId] }),
                    queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'revisions', selectedDocumentId] }),
                ])
                setLiveMarkdown(res.redacted_markdown)
                toast.success('DLP 脱敏已应用为新版本')
            } else {
                toast.success(`DLP 脱敏预览完成：${res.findings.length} 个替换`)
            }
        },
        onError: (err) => toast.error(errorMessage(err, 'DLP 脱敏失败')),
    })

    const webSearchMutation = useMutation({
        mutationFn: () => {
            if (!activePlan) throw new Error('请先生成或选择计划')
            return api.docCreation.runPlanWebSearch(activePlan.id, {
                query: goal.trim() || activePlan.goal,
                max_results: 5,
                snapshot: true,
            })
        },
        onSuccess: async (res) => {
            setWebSearchResult(res)
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'plan', activePlan?.id] })
            toast.success(`联网搜索完成：${res.snapshots.length} 个快照`)
        },
        onError: (err) => toast.error(errorMessage(err, '联网搜索失败')),
    })

    const discoverProjectsMutation = useMutation({
        mutationFn: () => {
            if (!activePlan) throw new Error('请先生成或选择计划')
            return api.docCreation.discoverProjects(activePlan.id, { limit: 6, include_public: true })
        },
        onSuccess: (res) => {
            setProjectDiscoveryResult(res)
            setActivePlan(res.plan)
            toast.success(`自动发现完成：${res.candidates.length} 个候选项目`)
        },
        onError: (err) => toast.error(errorMessage(err, '自动发现项目失败')),
    })

    const createCommentMutation = useMutation({
        mutationFn: (body: string) => {
            if (!selectedDocumentId) throw new Error('请先选择草稿')
            return api.docCreation.createCommentThread(selectedDocumentId, {
                anchor_type: 'document',
                anchor_json: { type: 'document' },
                body,
            })
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'comments', selectedDocumentId] })
            toast.success('评论已创建')
        },
        onError: (err) => toast.error(errorMessage(err, '创建评论失败')),
    })

    const replyCommentMutation = useMutation({
        mutationFn: ({ threadId, body }: { threadId: string; body: string }) =>
            api.docCreation.replyCommentThread(threadId, { body }),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'comments', selectedDocumentId] })
            toast.success('回复已添加')
        },
        onError: (err) => toast.error(errorMessage(err, '回复失败')),
    })

    const resolveCommentMutation = useMutation({
        mutationFn: (threadId: string) => api.docCreation.resolveCommentThread(threadId),
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'comments', selectedDocumentId] })
            toast.success('评论线程已解决')
        },
        onError: (err) => toast.error(errorMessage(err, '解决评论失败')),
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

    const publishDraftMutation = useMutation({
        mutationFn: (data: PublishDraftInput) => {
            if (!selectedDocumentId) throw new Error('请先选择草稿')
            return api.docCreation.publishDraft(selectedDocumentId, data)
        },
        onSuccess: (res) => {
            toast.success(`已发布到 Space：${res.space_item.path}`)
        },
        onError: (err) => toast.error(errorMessage(err, '发布到 Space 失败')),
    })

    const saveProposalDiagramMutation = useMutation({
        mutationFn: ({ proposalId, input }: { proposalId: string; input: SaveProposalDiagramInput }) =>
            api.docCreation.saveProposalDiagramAsset(proposalId, input),
        onSuccess: (res) => {
            toast.success(`已保存图表资产：${res.diagram_set.name}`)
        },
        onError: (err) => toast.error(errorMessage(err, '保存图表资产失败')),
    })

    const addCollaboratorMutation = useMutation({
        mutationFn: (input: { user_id: string; role: 'viewer' | 'commenter' | 'editor' | 'owner' }) => {
            if (!selectedDocumentId) throw new Error('请先选择草稿')
            return api.docCreation.addCollaborator(selectedDocumentId, input)
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'collaborators', selectedDocumentId] })
            toast.success('已添加协作者')
        },
        onError: (err) => toast.error(errorMessage(err, '添加协作者失败')),
    })

    const removeCollaboratorMutation = useMutation({
        mutationFn: (userId: string) => {
            if (!selectedDocumentId) throw new Error('请先选择草稿')
            return api.docCreation.removeCollaborator(selectedDocumentId, userId)
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: [...PLAN_QUERY_KEY, 'collaborators', selectedDocumentId] })
            toast.success('已移除协作者')
        },
        onError: (err) => toast.error(errorMessage(err, '移除协作者失败')),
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
                        documentTitle={selectedDocument?.title ?? ''}
                        onPublish={(input) => publishDraftMutation.mutate(input)}
                        publishPending={publishDraftMutation.isPending}
                        onSaveDiagramAsset={(proposalId, input) =>
                            saveProposalDiagramMutation.mutate({ proposalId, input })
                        }
                        saveDiagramPending={saveProposalDiagramMutation.isPending}
                        collaborators={collaborators}
                        collaboratorsLoading={collaboratorsQuery.isLoading}
                        onAddCollaborator={(input) => addCollaboratorMutation.mutate(input)}
                        onRemoveCollaborator={(userId) => removeCollaboratorMutation.mutate(userId)}
                        collaboratorPending={addCollaboratorMutation.isPending || removeCollaboratorMutation.isPending}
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
                            onCreate={(input) => createDraftMutation.mutate(input)}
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
                        projectDiscoveryResult={projectDiscoveryResult}
                        onDiscoverProjects={() => discoverProjectsMutation.mutate()}
                        onUseDiscoveredProjects={(ids) => setSelectedSourceProjectIds(ids)}
                        discoverProjectsPending={discoverProjectsMutation.isPending}
                        diagramSets={diagramSets}
                        selectedDiagramSetIds={selectedDiagramSetIds}
                        setSelectedDiagramSetIds={setSelectedDiagramSetIds}
                        diagramSetsLoading={diagramSetsQuery.isLoading}
                        activePlan={activePlan}
                        presets={presets}
                        presetsLoading={presetsQuery.isLoading}
                        onSavePreset={(name) => createPresetMutation.mutate(name)}
                        onUsePreset={(presetId) => usePresetMutation.mutate(presetId)}
                        savePresetPending={createPresetMutation.isPending}
                        usePresetPending={usePresetMutation.isPending}
                        selectedDocumentId={selectedDocumentId}
                        onCreateTemplate={(input) => createTemplateFromDraftMutation.mutate(input)}
                        createTemplatePending={createTemplateFromDraftMutation.isPending}
                        dlpResult={dlpResult}
                        onScanDlp={() => scanDlpMutation.mutate()}
                        onPreviewDlpRedaction={() => redactDlpMutation.mutate(false)}
                        onApplyDlpRedaction={() => redactDlpMutation.mutate(true)}
                        dlpScanPending={scanDlpMutation.isPending}
                        dlpRedactPending={redactDlpMutation.isPending}
                        webSearchResult={webSearchResult}
                        onRunWebSearch={() => webSearchMutation.mutate()}
                        webSearchPending={webSearchMutation.isPending}
                        commentThreads={commentsQuery.data?.threads ?? []}
                        commentsLoading={commentsQuery.isLoading}
                        onCreateComment={(body) => createCommentMutation.mutate(body)}
                        onReplyComment={(threadId, body) => replyCommentMutation.mutate({ threadId, body })}
                        onResolveComment={(threadId) => resolveCommentMutation.mutate(threadId)}
                        commentPending={createCommentMutation.isPending || replyCommentMutation.isPending || resolveCommentMutation.isPending}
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
    projectDiscoveryResult,
    onDiscoverProjects,
    onUseDiscoveredProjects,
    discoverProjectsPending,
    diagramSets,
    selectedDiagramSetIds,
    setSelectedDiagramSetIds,
    diagramSetsLoading,
    activePlan,
    presets,
    presetsLoading,
    onSavePreset,
    onUsePreset,
    savePresetPending,
    usePresetPending,
    selectedDocumentId,
    onCreateTemplate,
    createTemplatePending,
    dlpResult,
    onScanDlp,
    onPreviewDlpRedaction,
    onApplyDlpRedaction,
    dlpScanPending,
    dlpRedactPending,
    webSearchResult,
    onRunWebSearch,
    webSearchPending,
    commentThreads,
    commentsLoading,
    onCreateComment,
    onReplyComment,
    onResolveComment,
    commentPending,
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
    projectDiscoveryResult: DiscoverProjectsResponse | null
    onDiscoverProjects: () => void
    onUseDiscoveredProjects: (ids: string[]) => void
    discoverProjectsPending: boolean
    diagramSets: DiagramSetDetail[]
    selectedDiagramSetIds: string[]
    setSelectedDiagramSetIds: (value: string[]) => void
    diagramSetsLoading: boolean
    activePlan: DocCreationPlan | null
    presets: DocCreationPreset[]
    presetsLoading: boolean
    onSavePreset: (name: string) => void
    onUsePreset: (presetId: string) => void
    savePresetPending: boolean
    usePresetPending: boolean
    selectedDocumentId: string | null
    onCreateTemplate: (input: { name: string; slug?: string; description?: string; sanitize: boolean }) => void
    createTemplatePending: boolean
    dlpResult: DLPDraftResponse | null
    onScanDlp: () => void
    onPreviewDlpRedaction: () => void
    onApplyDlpRedaction: () => void
    dlpScanPending: boolean
    dlpRedactPending: boolean
    webSearchResult: WebSearchPlanResponse | null
    onRunWebSearch: () => void
    webSearchPending: boolean
    commentThreads: DocumentCommentThread[]
    commentsLoading: boolean
    onCreateComment: (body: string) => void
    onReplyComment: (threadId: string, body: string) => void
    onResolveComment: (threadId: string) => void
    commentPending: boolean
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
    const activeTemplateRecommendation = activePlan ? planTemplateRecommendation(activePlan.plan_json) : null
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
                discoveryResult={projectDiscoveryResult}
                onDiscover={onDiscoverProjects}
                onUseDiscovered={onUseDiscoveredProjects}
                discoverPending={discoverProjectsPending}
                disabled={!activePlan}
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

            <CreationPresetPanel
                activePlan={activePlan}
                presets={presets}
                loading={presetsLoading}
                onSavePreset={onSavePreset}
                onUsePreset={onUsePreset}
                savePending={savePresetPending}
                usePending={usePresetPending}
            />

            <TemplateFromDraftPanel
                selectedDocumentId={selectedDocumentId}
                onCreateTemplate={onCreateTemplate}
                pending={createTemplatePending}
                dlpResult={dlpResult}
                onScanDlp={onScanDlp}
                onPreviewDlpRedaction={onPreviewDlpRedaction}
                onApplyDlpRedaction={onApplyDlpRedaction}
                dlpScanPending={dlpScanPending}
                dlpRedactPending={dlpRedactPending}
            />

            <WebSearchPanel
                activePlan={activePlan}
                result={webSearchResult}
                onRun={onRunWebSearch}
                pending={webSearchPending}
            />

            <CommentThreadsPanel
                selectedDocumentId={selectedDocumentId}
                threads={commentThreads}
                loading={commentsLoading}
                onCreate={onCreateComment}
                onReply={onReplyComment}
                onResolve={onResolveComment}
                pending={commentPending}
            />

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
                        {activeTemplateRecommendation ? (
                            <p className="line-clamp-2">
                                模板推荐：{activeTemplateRecommendation.templateName || shortId(activeTemplateRecommendation.templateVersionId)} · {activeTemplateRecommendation.reason}
                            </p>
                        ) : null}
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

function CreationPresetPanel({
    activePlan,
    presets,
    loading,
    onSavePreset,
    onUsePreset,
    savePending,
    usePending,
}: {
    activePlan: DocCreationPlan | null
    presets: DocCreationPreset[]
    loading: boolean
    onSavePreset: (name: string) => void
    onUsePreset: (presetId: string) => void
    savePending: boolean
    usePending: boolean
}) {
    const [presetName, setPresetName] = useState('')
    const [selectedPresetId, setSelectedPresetId] = useState('')
    const defaultPresetName = activePlan ? titleFromGoal(activePlan.goal) : ''
    const selectedPreset = presets.find((preset) => preset.id === selectedPresetId) ?? null

    return (
        <div className="rounded-md border border-border bg-background p-3">
            <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium">创作 preset</span>
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : (
                    <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">{presets.length} 个</Badge>
                )}
            </div>
            <div className="space-y-2">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <Input
                        value={presetName}
                        onChange={(event) => setPresetName(event.target.value)}
                        placeholder={defaultPresetName || 'Preset 名称'}
                        className="h-8 text-xs"
                        aria-label="Preset 名称"
                    />
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-8 px-2 text-[11px]"
                        disabled={!activePlan || savePending}
                        isLoading={savePending}
                        onClick={() => onSavePreset(presetName.trim() || defaultPresetName)}
                    >
                        保存
                    </Button>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <Select
                        value={selectedPresetId}
                        onChange={(event) => setSelectedPresetId(event.target.value)}
                        className="h-8 text-xs"
                        aria-label="选择 preset"
                    >
                        <option value="">选择 preset</option>
                        {presets.map((preset) => (
                            <option key={preset.id} value={preset.id}>
                                {preset.name}
                            </option>
                        ))}
                    </Select>
                    <Button
                        size="sm"
                        className="h-8 px-2 text-[11px]"
                        disabled={!selectedPresetId || usePending}
                        isLoading={usePending}
                        onClick={() => selectedPresetId && onUsePreset(selectedPresetId)}
                    >
                        套用
                    </Button>
                </div>
                {selectedPreset ? (
                    <p className="line-clamp-2 text-[11px] text-muted-foreground">
                        {selectedPreset.operation_intent} · {selectedPreset.apply_mode} · {selectedPreset.goal}
                    </p>
                ) : (
                    <p className="text-[11px] text-muted-foreground">Preset 会保存目标、模板、来源、图表和 plan_json。</p>
                )}
            </div>
        </div>
    )
}

function TemplateFromDraftPanel({
    selectedDocumentId,
    onCreateTemplate,
    pending,
    dlpResult,
    onScanDlp,
    onPreviewDlpRedaction,
    onApplyDlpRedaction,
    dlpScanPending,
    dlpRedactPending,
}: {
    selectedDocumentId: string | null
    onCreateTemplate: (input: { name: string; slug?: string; description?: string; sanitize: boolean }) => void
    pending: boolean
    dlpResult: DLPDraftResponse | null
    onScanDlp: () => void
    onPreviewDlpRedaction: () => void
    onApplyDlpRedaction: () => void
    dlpScanPending: boolean
    dlpRedactPending: boolean
}) {
    const [name, setName] = useState('')
    const [slug, setSlug] = useState('')
    const [description, setDescription] = useState('')
    const [sanitize, setSanitize] = useState(true)
    const cleanName = name.trim()

    return (
        <div className="rounded-md border border-border bg-background p-3">
            <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium">保存为模板</span>
                <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">private</Badge>
            </div>
            <div className="space-y-2">
                <Input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="模板名称"
                    className="h-8 text-xs"
                    aria-label="模板名称"
                />
                <Input
                    value={slug}
                    onChange={(event) => setSlug(event.target.value)}
                    placeholder="slug，可留空"
                    className="h-8 text-xs"
                    aria-label="模板 slug"
                />
                <Textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="模板描述，可留空"
                    className="min-h-16 resize-none text-xs"
                    aria-label="模板描述"
                />
                <label className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5 text-[11px] text-muted-foreground">
                    <input
                        type="checkbox"
                        checked={sanitize}
                        onChange={(event) => setSanitize(event.target.checked)}
                        className="h-3.5 w-3.5 accent-foreground"
                    />
                    保存模板前执行 Workbench provenance 清理 + DLP 脱敏
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-1.5 text-[10px]"
                        disabled={!selectedDocumentId || dlpScanPending}
                        isLoading={dlpScanPending}
                        onClick={onScanDlp}
                    >
                        DLP 扫描
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-1.5 text-[10px]"
                        disabled={!selectedDocumentId || dlpRedactPending}
                        isLoading={dlpRedactPending}
                        onClick={onPreviewDlpRedaction}
                    >
                        预览脱敏
                    </Button>
                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 px-1.5 text-[10px]"
                        disabled={!selectedDocumentId || dlpRedactPending}
                        isLoading={dlpRedactPending}
                        onClick={onApplyDlpRedaction}
                    >
                        应用脱敏
                    </Button>
                </div>
                {dlpResult ? (
                    <div className="space-y-1 rounded-md border border-border bg-muted/30 p-2 text-[11px] text-muted-foreground">
                        <div className="flex flex-wrap gap-1">
                            <Badge variant="secondary" className="text-[10px]">{dlpResult.scan_run.findings_count} findings</Badge>
                            <Badge variant="outline" className="text-[10px]">high {dlpResult.scan_run.high_count}</Badge>
                            <Badge variant="outline" className="text-[10px]">medium {dlpResult.scan_run.medium_count}</Badge>
                            <Badge variant="outline" className="text-[10px]">low {dlpResult.scan_run.low_count}</Badge>
                        </div>
                        {dlpResult.findings.length ? (
                            <div className="space-y-1">
                                {dlpResult.findings.slice(0, 4).map((finding) => (
                                    <div key={finding.id} className="flex items-center justify-between gap-2 rounded bg-background px-2 py-1">
                                        <span className="truncate">{finding.finding_type} · line {finding.line_number}</span>
                                        <Badge variant="outline" className="h-5 text-[10px]">{finding.severity}</Badge>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p>未发现需要脱敏的内容。</p>
                        )}
                    </div>
                ) : null}
                <Button
                    size="sm"
                    className="h-8 w-full text-xs"
                    isLoading={pending}
                    disabled={!selectedDocumentId || !cleanName || pending}
                    onClick={() =>
                        onCreateTemplate({
                            name: cleanName,
                            slug,
                            description,
                            sanitize,
                        })
                    }
                >
                    从当前草稿保存模板
                </Button>
                <p className="text-[11px] text-muted-foreground">
                    模板会保存为你的 private 模板，并在上方模板选择器中可用。
                </p>
            </div>
        </div>
    )
}

function WebSearchPanel({
    activePlan,
    result,
    onRun,
    pending,
}: {
    activePlan: DocCreationPlan | null
    result: WebSearchPlanResponse | null
    onRun: () => void
    pending: boolean
}) {
    const webEnabled = activePlan && activePlan.web_policy !== 'off'

    return (
        <div className="rounded-md border border-border bg-background p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium">联网搜索与快照</span>
                <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">
                    {activePlan?.web_policy ?? 'off'}
                </Badge>
            </div>
            <div className="space-y-2">
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 w-full text-xs"
                    disabled={!webEnabled || pending}
                    isLoading={pending}
                    onClick={onRun}
                >
                    执行 DLP 后联网搜索
                </Button>
                {result ? (
                    <div className="space-y-1 rounded-md border border-border bg-muted/30 p-2 text-[11px] text-muted-foreground">
                        <div className="flex flex-wrap gap-1">
                            <Badge variant="secondary" className="text-[10px]">{result.run.provider}</Badge>
                            <Badge variant="outline" className="text-[10px]">{result.run.status}</Badge>
                            <Badge variant="outline" className="text-[10px]">{result.snapshots.length} snapshots</Badge>
                        </div>
                        {result.snapshots.length ? (
                            <div className="space-y-1">
                                {result.snapshots.slice(0, 4).map((snapshot) => (
                                    <div key={snapshot.id} className="rounded bg-background px-2 py-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="truncate font-medium text-foreground">{snapshot.title || snapshot.url}</span>
                                            <Badge variant="outline" className="h-5 text-[10px]">{snapshot.status}</Badge>
                                        </div>
                                        <p className="mt-0.5 truncate" title={snapshot.url}>
                                            {snapshot.content_sha256 ? `sha256:${snapshot.content_sha256.slice(0, 12)}` : snapshot.error_message || snapshot.url}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p>暂无快照结果。</p>
                        )}
                    </div>
                ) : (
                    <p className="text-[11px] text-muted-foreground">
                        仅当当前计划的 web_policy 不是 off 时可执行；query 会先经过 DLP redaction。
                    </p>
                )}
            </div>
        </div>
    )
}

function CommentThreadsPanel({
    selectedDocumentId,
    threads,
    loading,
    onCreate,
    onReply,
    onResolve,
    pending,
}: {
    selectedDocumentId: string | null
    threads: DocumentCommentThread[]
    loading: boolean
    onCreate: (body: string) => void
    onReply: (threadId: string, body: string) => void
    onResolve: (threadId: string) => void
    pending: boolean
}) {
    const [body, setBody] = useState('')
    const [replyByThread, setReplyByThread] = useState<Record<string, string>>({})
    const cleanBody = body.trim()

    return (
        <div className="rounded-md border border-border bg-background p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium">评论线程</span>
                <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">
                    {loading ? 'loading' : `${threads.length} threads`}
                </Badge>
            </div>
            <div className="space-y-2">
                <Textarea
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    placeholder="添加文档级评论"
                    className="min-h-16 resize-none text-xs"
                    aria-label="添加评论"
                />
                <Button
                    type="button"
                    size="sm"
                    className="h-8 w-full text-xs"
                    disabled={!selectedDocumentId || !cleanBody || pending}
                    isLoading={pending}
                    onClick={() => {
                        onCreate(cleanBody)
                        setBody('')
                    }}
                >
                    新建评论线程
                </Button>
                {threads.length ? (
                    <div className="max-h-72 space-y-2 overflow-y-auto">
                        {threads.slice(0, 6).map((thread) => {
                            const reply = replyByThread[thread.id] ?? ''
                            return (
                                <div key={thread.id} className="space-y-1 rounded-md border border-border bg-muted/30 p-2 text-[11px]">
                                    <div className="flex items-center justify-between gap-2">
                                        <Badge variant={thread.status === 'resolved' ? 'secondary' : 'outline'} className="h-5 text-[10px]">
                                            {thread.status}
                                        </Badge>
                                        <span className="text-[10px] text-muted-foreground">{thread.comments.length} comments</span>
                                    </div>
                                    {thread.comments.slice(0, 3).map((comment) => (
                                        <p key={comment.id} className="rounded bg-background px-2 py-1 text-muted-foreground">
                                            {comment.body}
                                        </p>
                                    ))}
                                    {thread.status !== 'resolved' ? (
                                        <div className="space-y-1">
                                            <Input
                                                value={reply}
                                                onChange={(event) => setReplyByThread({ ...replyByThread, [thread.id]: event.target.value })}
                                                placeholder="回复"
                                                className="h-7 text-[11px]"
                                            />
                                            <div className="flex gap-1">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-7 flex-1 px-2 text-[10px]"
                                                    disabled={!reply.trim() || pending}
                                                    onClick={() => {
                                                        onReply(thread.id, reply.trim())
                                                        setReplyByThread({ ...replyByThread, [thread.id]: '' })
                                                    }}
                                                >
                                                    回复
                                                </Button>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="secondary"
                                                    className="h-7 flex-1 px-2 text-[10px]"
                                                    disabled={pending}
                                                    onClick={() => onResolve(thread.id)}
                                                >
                                                    Resolve
                                                </Button>
                                            </div>
                                        </div>
                                    ) : null}
                                </div>
                            )
                        })}
                    </div>
                ) : (
                    <p className="text-[11px] text-muted-foreground">暂无评论线程。</p>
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
    discoveryResult,
    onDiscover,
    onUseDiscovered,
    discoverPending,
    disabled,
}: {
    projects: Project[]
    selectedIds: string[]
    onChange: (value: string[]) => void
    loading: boolean
    discoveryResult: DiscoverProjectsResponse | null
    onDiscover: () => void
    onUseDiscovered: (ids: string[]) => void
    discoverPending: boolean
    disabled: boolean
}) {
    const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
    const discoveredIds = discoveryResult?.candidates.map((candidate) => candidate.project_id) ?? []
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
                <div className="flex items-center gap-1">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-[10px]"
                        disabled={disabled || discoverPending}
                        isLoading={discoverPending}
                        onClick={onDiscover}
                    >
                        自动发现
                    </Button>
                    <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">{selectedIds.length} 已选</Badge>
                </div>
            </div>

            {discoveryResult ? (
                <div className="space-y-1 rounded-md border border-border bg-muted/30 p-2 text-[11px] text-muted-foreground">
                    <div className="flex items-center justify-between gap-2">
                        <span>{discoveryResult.candidates.length} 个候选项目</span>
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-6 px-2 text-[10px]"
                            disabled={!discoveredIds.length}
                            onClick={() => onUseDiscovered(discoveredIds)}
                        >
                            采用推荐
                        </Button>
                    </div>
                    {discoveryResult.candidates.slice(0, 3).map((candidate) => (
                        <div key={candidate.project_id} className="rounded bg-background px-2 py-1">
                            <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-medium text-foreground">{candidate.name}</span>
                                <Badge variant="outline" className="h-5 text-[10px]">{Math.round(candidate.confidence * 100)}%</Badge>
                            </div>
                            <p className="mt-0.5 line-clamp-2">{candidate.reason}</p>
                        </div>
                    ))}
                </div>
            ) : null}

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
    documentTitle,
    onPublish,
    publishPending,
    onSaveDiagramAsset,
    saveDiagramPending,
    collaborators,
    collaboratorsLoading,
    onAddCollaborator,
    onRemoveCollaborator,
    collaboratorPending,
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
    revisions: WorkbenchRevisionView[]
    loading: boolean
    documentTitle: string
    onPublish: (input: PublishDraftInput) => void
    publishPending: boolean
    onSaveDiagramAsset: (proposalId: string, input: SaveProposalDiagramInput) => void
    saveDiagramPending: boolean
    collaborators: DocCreationCollaborator[]
    collaboratorsLoading: boolean
    onAddCollaborator: (input: { user_id: string; role: 'viewer' | 'commenter' | 'editor' | 'owner' }) => void
    onRemoveCollaborator: (userId: string) => void
    collaboratorPending: boolean
}) {
    const [viewRevisionId, setViewRevisionId] = useState<string | null>(null)
    const [compareRevisionId, setCompareRevisionId] = useState<string | null>(null)
    const currentRevision = revisions[0] ?? null
    const hasProposalRecord = proposals.length > 0
    const hasAppliedRevision =
        proposals.some((p) => p.status === 'applied') || revisions.some((r) => r.change_kind === 'agent_suggestion')
    const hasPlanRecord = Boolean(activePlan) || hasProposalRecord
    const traceProposal = useMemo(
        () => (previewProposalId ? proposals.find((proposal) => proposal.id === previewProposalId) : proposals[0]) ?? null,
        [previewProposalId, proposals],
    )
    const proposalTraceQuery = useQuery({
        queryKey: [...PLAN_QUERY_KEY, 'proposal-trace', traceProposal?.id],
        queryFn: () => api.docCreation.getProposalTrace(traceProposal?.id as string),
        enabled: Boolean(traceProposal?.id),
        staleTime: 5000,
    })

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

            <ProposalEvidencePanel
                proposal={traceProposal}
                activePlan={activePlan}
                trace={proposalTraceQuery.data}
                traceLoading={proposalTraceQuery.isFetching}
                onSaveDiagramAsset={onSaveDiagramAsset}
                saveDiagramPending={saveDiagramPending}
            />

            <PublishToSpacePanel
                documentTitle={documentTitle}
                currentRevision={currentRevision}
                onPublish={onPublish}
                pending={publishPending}
            />

            <CollaboratorPanel
                collaborators={collaborators}
                loading={collaboratorsLoading}
                pending={collaboratorPending}
                onAdd={onAddCollaborator}
                onRemove={onRemoveCollaborator}
            />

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
                                        variant={viewRevisionId === revision.id ? 'secondary' : 'outline'}
                                        size="sm"
                                        onClick={() => setViewRevisionId(viewRevisionId === revision.id ? null : revision.id)}
                                        className="h-7 px-2 text-[11px]"
                                    >
                                        <Eye className="mr-1 h-3 w-3" />
                                        查看
                                    </Button>
                                    <Button
                                        variant={compareRevisionId === revision.id ? 'secondary' : 'outline'}
                                        size="sm"
                                        onClick={() => setCompareRevisionId(compareRevisionId === revision.id ? null : revision.id)}
                                        disabled={!currentRevision || currentRevision.id === revision.id}
                                        className="h-7 px-2 text-[11px]"
                                    >
                                        <GitBranch className="mr-1 h-3 w-3" />
                                        对比当前
                                    </Button>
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
                                {viewRevisionId === revision.id ? (
                                    <RevisionSnapshotCard revision={revision} />
                                ) : null}
                                {compareRevisionId === revision.id && currentRevision ? (
                                    <RevisionCompareCard revision={revision} currentRevision={currentRevision} />
                                ) : null}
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

function PublishToSpacePanel({
    documentTitle,
    currentRevision,
    onPublish,
    pending,
}: {
    documentTitle: string
    currentRevision: WorkbenchRevisionView | null
    onPublish: (input: PublishDraftInput) => void
    pending: boolean
}) {
    const [projectId, setProjectId] = useState('')
    const [path, setPath] = useState('')
    const [visibility, setVisibility] = useState<'project' | 'private'>('project')
    const [overwrite, setOverwrite] = useState(false)
    const defaultPath = useMemo(() => defaultPublishPathForTitle(documentTitle), [documentTitle])
    const cleanProjectId = projectId.trim()
    const cleanPath = path.trim()

    return (
        <div className="rounded-md border border-border bg-background p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
                <PanelTitle icon={<FileText className="h-4 w-4" />} title="发布到 Space" />
                <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">
                    {currentRevision ? shortId(currentRevision.id) : '无版本'}
                </Badge>
            </div>
            <div className="space-y-2">
                <Input
                    value={projectId}
                    onChange={(event) => setProjectId(event.target.value)}
                    placeholder="目标 Project ID"
                    aria-label="目标 Project ID"
                    className="h-8 text-xs"
                />
                <Input
                    value={path}
                    onChange={(event) => setPath(event.target.value)}
                    placeholder={defaultPath}
                    aria-label="发布路径"
                    className="h-8 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                    <Select
                        value={visibility}
                        onChange={(event) => setVisibility(event.target.value === 'private' ? 'private' : 'project')}
                        className="h-8 text-xs"
                        aria-label="发布可见性"
                    >
                        <option value="project">项目可见</option>
                        <option value="private">仅自己可见</option>
                    </Select>
                    <label className="flex h-8 items-center gap-2 rounded-md border border-border px-2 text-[11px] text-muted-foreground">
                        <input
                            type="checkbox"
                            checked={overwrite}
                            onChange={(event) => setOverwrite(event.target.checked)}
                            className="h-3.5 w-3.5 accent-foreground"
                        />
                        覆盖同路径
                    </label>
                </div>
                <Button
                    size="sm"
                    className="h-8 w-full text-xs"
                    isLoading={pending}
                    disabled={!cleanProjectId || !currentRevision || pending}
                    onClick={() =>
                        onPublish({
                            project_id: cleanProjectId,
                            path: cleanPath || defaultPath,
                            revision_id: currentRevision?.id,
                            visibility,
                            overwrite,
                        })
                    }
                >
                    发布当前版本
                </Button>
                <p className="text-[11px] text-muted-foreground">
                    发布内容来自当前 document revision；proposal 与 agent session 由后端根据 revision 追溯并写入 Space metadata。
                </p>
            </div>
        </div>
    )
}

function CollaboratorPanel({
    collaborators,
    loading,
    pending,
    onAdd,
    onRemove,
}: {
    collaborators: DocCreationCollaborator[]
    loading: boolean
    pending: boolean
    onAdd: (input: { user_id: string; role: 'viewer' | 'commenter' | 'editor' | 'owner' }) => void
    onRemove: (userId: string) => void
}) {
    const [userId, setUserId] = useState('')
    const [role, setRole] = useState<'viewer' | 'commenter' | 'editor' | 'owner'>('editor')
    const cleanUserId = userId.trim()

    return (
        <div className="rounded-md border border-border bg-background p-3">
            <div className="mb-2 flex items-center justify-between">
                <PanelTitle icon={<GitBranch className="h-4 w-4" />} title="协作者" />
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /> : (
                    <Badge variant="outline" className="h-5 whitespace-nowrap text-[10px]">{collaborators.length} 人</Badge>
                )}
            </div>
            <div className="space-y-2">
                <Input
                    value={userId}
                    onChange={(event) => setUserId(event.target.value)}
                    placeholder="协作者 User ID"
                    className="h-8 text-xs"
                    aria-label="协作者 User ID"
                />
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <Select
                        value={role}
                        onChange={(event) => setRole(asCollaboratorRole(event.target.value))}
                        className="h-8 text-xs"
                        aria-label="协作者角色"
                    >
                        <option value="editor">可编辑</option>
                        <option value="viewer">可查看</option>
                        <option value="commenter">可评论</option>
                        <option value="owner">共同 owner</option>
                    </Select>
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-8 px-2 text-[11px]"
                        disabled={!cleanUserId || pending}
                        isLoading={pending}
                        onClick={() => onAdd({ user_id: cleanUserId, role })}
                    >
                        添加
                    </Button>
                </div>
                {collaborators.length ? (
                    <div className="space-y-1">
                        {collaborators.map((collaborator) => (
                            <div key={collaborator.user_id} className="flex items-center justify-between gap-2 rounded border border-border bg-muted/30 px-2 py-1.5">
                                <div className="min-w-0">
                                    <p className="truncate text-[11px] font-medium">{shortId(collaborator.user_id)}</p>
                                    <p className="text-[10px] text-muted-foreground">{collaborator.role}</p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-[11px]"
                                    disabled={pending}
                                    onClick={() => onRemove(collaborator.user_id)}
                                >
                                    移除
                                </Button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-[11px] text-muted-foreground">owner 可添加协作者；editor 可参与编辑。</p>
                )}
            </div>
        </div>
    )
}

function RevisionSnapshotCard({ revision }: { revision: WorkbenchRevisionView }) {
    const markdown = revision.markdown_snapshot ?? ''
    return (
        <div className="mt-3 rounded-md border border-border bg-muted/30 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted-foreground">版本快照</span>
                <span className="text-[10px] text-muted-foreground">{revisionLineCount(markdown)} 行</span>
            </div>
            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-background p-2 text-[11px] leading-relaxed text-foreground">
                {markdown || '该版本没有 Markdown 内容'}
            </pre>
        </div>
    )
}

function RevisionCompareCard({
    revision,
    currentRevision,
}: {
    revision: WorkbenchRevisionView
    currentRevision: WorkbenchRevisionView
}) {
    const left = revision.markdown_snapshot ?? ''
    const right = currentRevision.markdown_snapshot ?? ''
    const stats = revisionDiffStats(left, right)

    return (
        <div className="mt-3 rounded-md border border-border bg-muted/30 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">对比当前版本</span>
                <Badge variant="secondary" className="h-5 text-[10px]">+{stats.added}</Badge>
                <Badge variant="secondary" className="h-5 text-[10px]">-{stats.removed}</Badge>
                <Badge variant="outline" className="h-5 text-[10px]">{stats.changed} 修改</Badge>
            </div>
            <div className="grid gap-2 lg:grid-cols-2">
                <RevisionComparePane title="历史版本" markdown={left} />
                <RevisionComparePane title="当前版本" markdown={right} />
            </div>
        </div>
    )
}

function RevisionComparePane({ title, markdown }: { title: string; markdown: string }) {
    return (
        <div className="min-w-0 rounded border border-border bg-background">
            <div className="border-b border-border px-2 py-1 text-[10px] font-medium text-muted-foreground">{title}</div>
            <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words p-2 text-[11px] leading-relaxed text-foreground">
                {markdown || '空内容'}
            </pre>
        </div>
    )
}

function revisionLineCount(markdown: string) {
    if (!markdown) return 0
    return markdown.split('\n').length
}

function revisionDiffStats(leftMarkdown: string, rightMarkdown: string) {
    const left = leftMarkdown.split('\n')
    const right = rightMarkdown.split('\n')
    const max = Math.max(left.length, right.length)
    let added = 0
    let removed = 0
    let changed = 0

    for (let index = 0; index < max; index += 1) {
        const hasLeft = index < left.length
        const hasRight = index < right.length
        if (hasLeft && hasRight) {
            if (left[index] !== right[index]) changed += 1
            continue
        }
        if (hasRight) added += 1
        if (hasLeft) removed += 1
    }

    return { added, removed, changed }
}

function ProposalEvidencePanel({
    proposal,
    activePlan,
    trace,
    traceLoading,
    onSaveDiagramAsset,
    saveDiagramPending,
}: {
    proposal: DocCreationProposal | null
    activePlan: DocCreationPlan | null
    trace?: DocCreationProposalTrace
    traceLoading?: boolean
    onSaveDiagramAsset: (proposalId: string, input: SaveProposalDiagramInput) => void
    saveDiagramPending: boolean
}) {
    const [selectedEvidenceId, setSelectedEvidenceId] = useState<string | null>(null)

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
    const evidenceRefs = proposalEvidenceRefs(trace?.evidence_refs ?? proposal.evidence_refs)
    const selectedEvidence = evidenceRefs.find((ref) => ref.id === selectedEvidenceId) ?? null
    const session = trace?.session
    const traceSteps = trace?.steps ?? []
    const traceEvents = trace?.events ?? []
    const traceEdges = trace?.edges ?? []
    const diagramBlocks = proposalDiagramBlocks(proposal.preview_markdown)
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
                <div className="flex items-center gap-1.5">
                    {traceLoading ? <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" /> : null}
                    <StatusBadge status={proposal.status} />
                </div>
            </div>

            <div className="space-y-2 text-xs">
                <TraceFact label="操作" value={patch.operationType || proposal.operation_type || '未记录'} />
                <TraceFact label="Patch" value={patch.patchStatus || '未记录'} title={patch.conflictReason || undefined} />
                <TraceFact label="计划" value={planId ? shortId(planId) : '未记录'} title={planId || undefined} />
                <TraceFact label="目标" value={goal} />
                <TraceFact label="生成" value={generatedAt ? formatDate(generatedAt, 'zh') : '未记录'} />
                <TraceFact
                    label="Agent"
                    value={
                        session
                            ? `${session.status} · ${shortId(session.id)}`
                            : proposal.session_id || patch.agentSessionId
                              ? `等待 session ${shortId(proposal.session_id || patch.agentSessionId)}`
                              : '无 agent session'
                    }
                    title={session?.id || proposal.session_id || patch.agentSessionId || undefined}
                />

                <div className="flex flex-wrap gap-1 pt-1">
                    <Badge variant="secondary" className="text-[10px]">{patch.sourceProjectIds.length} 项目</Badge>
                    <Badge variant="secondary" className="max-w-full truncate text-[10px]">模板：{templateLabel}</Badge>
                    <Badge variant="secondary" className="text-[10px]">{patch.diagramSetIds.length} 图表</Badge>
                    {patch.generatedBy ? (
                        <Badge variant="outline" className="text-[10px]">{patch.generatedBy}</Badge>
                    ) : null}
                    {patch.namespaceChain.map((namespace) => (
                        <Badge key={namespace} variant="outline" className="text-[10px]">ns:{namespace}</Badge>
                    ))}
                    {patch.diagramUsages.length ? (
                        <Badge variant="outline" className="text-[10px]">{patch.diagramUsages.length} 图表用法</Badge>
                    ) : null}
                </div>

                <div className="space-y-1 pt-2">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-medium text-muted-foreground">Execution graph</p>
                        <div className="flex items-center gap-1">
                            <Badge variant="secondary" className="h-5 text-[10px]">{traceEvents.length} events</Badge>
                            <Badge variant="outline" className="h-5 text-[10px]">{traceEdges.length} edges</Badge>
                        </div>
                    </div>
                    {traceEvents.length ? (
                        <ol className="space-y-1">
                            {traceEvents.slice(0, 6).map((event) => (
                                <li key={event.id} className="rounded border border-border bg-muted/30 p-2 text-[11px]">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="truncate font-medium">
                                            #{event.sequence_no} [{event.namespace}] {event.name || event.event_type}
                                        </span>
                                        <Badge variant="outline" className="h-5 text-[10px]">{event.status}</Badge>
                                    </div>
                                    <p className="mt-1 truncate text-muted-foreground" title={event.id}>
                                        {event.event_type}{event.tool_name ? ` · ${event.tool_name}` : ''}{event.duration_ms ? ` · ${event.duration_ms}ms` : ''}
                                    </p>
                                </li>
                            ))}
                        </ol>
                    ) : (
                        <p className="text-[11px] text-muted-foreground">未记录 execution graph</p>
                    )}
                </div>

                <div className="space-y-1 pt-2">
                    <p className="text-[11px] font-medium text-muted-foreground">Agent steps</p>
                    {traceSteps.length ? (
                        <ol className="space-y-1">
                            {traceSteps.slice(0, 5).map((step) => (
                                <li key={`${step.step_number}-${step.step_type}`} className="rounded border border-border bg-muted/30 p-2 text-[11px]">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-medium">#{step.step_number} {step.step_type}</span>
                                        <Badge variant="outline" className="h-5 text-[10px]">{step.status}</Badge>
                                    </div>
                                    <p className="mt-1 truncate text-muted-foreground" title={step.tool_name || step.reasoning || ''}>
                                        {step.tool_name || step.reasoning || '无 step 详情'}
                                    </p>
                                </li>
                            ))}
                        </ol>
                    ) : (
                        <p className="text-[11px] text-muted-foreground">
                            {session ? '未记录 agent steps' : '该 proposal 没有关联 agent session'}
                        </p>
                    )}
                </div>

                <div className="space-y-1 pt-2">
                    <p className="text-[11px] font-medium text-muted-foreground">图表代码块</p>
                    {diagramBlocks.length ? (
                        <div className="space-y-1">
                            {diagramBlocks.slice(0, 4).map((block) => (
                                <div key={`${block.engine}-${block.index}`} className="rounded border border-border bg-muted/30 p-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="truncate text-[11px] font-medium">{block.title || `图表 ${block.index + 1}`}</p>
                                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                                                {block.engine} · {revisionLineCount(block.source)} 行
                                                {block.diagramSetId ? ` · ${shortId(block.diagramSetId)}` : ''}
                                            </p>
                                        </div>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 shrink-0 px-2 text-[11px]"
                                            disabled={saveDiagramPending}
                                            onClick={() =>
                                                onSaveDiagramAsset(proposal.id, {
                                                    diagram_index: block.index,
                                                    name: block.title || proposal.summary || `图表 ${block.index + 1}`,
                                                    tags: ['workbench-doc'],
                                                })
                                            }
                                        >
                                            保存为图表资产
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-[11px] text-muted-foreground">暂无可保存的图表代码块</p>
                    )}
                </div>

                <div className="space-y-1 pt-2">
                    <p className="text-[11px] font-medium text-muted-foreground">证据引用</p>
                    {evidenceRefs.length ? (
                        <ul className="space-y-1">
                            {evidenceRefs.map((ref, index) => (
                                <li key={`${ref.type}-${ref.id}-${index}`}>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedEvidenceId(selectedEvidenceId === ref.id ? null : ref.id)}
                                        className="flex w-full min-w-0 items-center gap-2 rounded text-left text-[11px] hover:bg-muted/60"
                                    >
                                        <Badge variant="outline" className="h-5 shrink-0 text-[10px]">
                                            {ref.citationId ? `[^${ref.citationId}]` : ref.type}
                                        </Badge>
                                        <span className="min-w-0 truncate" title={ref.title}>{ref.label}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-[11px] text-muted-foreground">未记录 evidence refs</p>
                    )}
                    {selectedEvidence ? (
                        <div className="space-y-1 rounded border border-border bg-muted/30 p-2 text-[10px] leading-relaxed text-muted-foreground">
                            <p className="font-medium text-foreground">{selectedEvidence.title}</p>
                            {selectedEvidence.summary ? <p>{selectedEvidence.summary}</p> : null}
                            {selectedEvidence.reference ? <p>来源字段：{selectedEvidence.reference}</p> : null}
                            <p className="break-all">证据 ID：{selectedEvidence.id}</p>
                        </div>
                    ) : null}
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

function EmptyWorkbench({ onCreate, pending }: { onCreate: (input?: CreateDraftInput) => void; pending: boolean }) {
    const [draftTitle, setDraftTitle] = useState('')
    const [draftMarkdown, setDraftMarkdown] = useState('')
    const hasManualInput = Boolean(draftTitle.trim() || draftMarkdown.trim())

    return (
        <div className="flex h-full items-center justify-center p-6">
            <div className="w-full max-w-2xl rounded-md border border-border bg-background p-6">
                <FileText className="mx-auto h-8 w-8 text-muted-foreground" />
                <div className="text-center">
                    <h2 className="mt-3 text-base font-semibold">暂无创作草稿</h2>
                    <p className="mt-2 text-sm text-muted-foreground">可以先写标题或正文，系统会把内容创建为正式草稿。</p>
                </div>
                <div className="mt-5 space-y-3 text-left">
                    <Input
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        placeholder="先写一个标题"
                        aria-label="草稿标题"
                    />
                    <Textarea
                        value={draftMarkdown}
                        onChange={(e) => setDraftMarkdown(e.target.value)}
                        placeholder="# 直接开始写 Markdown..."
                        rows={10}
                        aria-label="草稿正文"
                    />
                </div>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Button
                        onClick={() => onCreate({ title: draftTitle, markdown: draftMarkdown })}
                        isLoading={pending}
                        disabled={!hasManualInput || pending}
                    >
                        <PenLine className="mr-1.5 h-4 w-4" />
                        开始写作
                    </Button>
                    <Button variant="outline" onClick={() => onCreate()} isLoading={pending} disabled={pending}>
                        <FilePlus2 className="mr-1.5 h-4 w-4" />
                        新建空白草稿
                    </Button>
                </div>
            </div>
        </div>
    )
}

function titleFromGoal(goal: string) {
    const normalized = goal.trim().replace(/\s+/g, ' ')
    if (!normalized) return '无标题创作'
    return normalized.length > 36 ? `${normalized.slice(0, 36)}...` : normalized
}

function defaultPublishPathForTitle(title: string) {
    const slug =
        title
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'workbench-doc'
    return `docs/${slug}.md`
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

function planTemplateRecommendation(raw: unknown) {
    if (!isRecord(raw) || !isRecord(raw.template_recommendation)) return null
    const recommendation = raw.template_recommendation
    return {
        templateVersionId: stringValue(recommendation.template_version_id),
        templateName: stringValue(recommendation.template_name) || stringValue(recommendation.template_slug),
        reason: stringValue(recommendation.reason),
        selected: Boolean(recommendation.selected),
    }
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
        generatedBy: stringValue(patch.generated_by),
        agentSessionId: stringValue(patch.agent_session_id),
        patchStatus: stringValue(patch.patch_status),
        conflictReason: stringValue(patch.conflict_reason),
        generatedAt: stringValue(patch.generated_at),
        namespaceChain: stringArrayFromUnknown(patch.namespace_chain),
    }
}

function proposalEvidenceRefs(raw: unknown): ProposalEvidenceView[] {
    if (!Array.isArray(raw)) return []
    return raw.filter(isRecord).map((ref, index) => {
        const type = stringValue(ref.type) || 'unknown'
        const id = evidenceRefID(ref, index)
        const label = stringValue(ref.label) || evidenceLabel(type, ref, id)
        const title = stringValue(ref.title) || label
        return {
            type,
            id,
            citationId: stringValue(ref.citation_id),
            label,
            title,
            summary: stringValue(ref.summary),
            reference: stringValue(ref.reference),
        }
    })
}

function proposalDiagramBlocks(markdown: string): ProposalDiagramBlockView[] {
    const lines = markdown.split('\n')
    const blocks: ProposalDiagramBlockView[] = []
    let currentTitle = ''
    let pendingDiagramSetId = ''

    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index].trim()
        const heading = markdownHeadingTitle(line)
        if (heading) {
            currentTitle = heading
            continue
        }
        if (line.startsWith('<!-- workbench-doc-diagram:')) {
            pendingDiagramSetId = line.replace('<!-- workbench-doc-diagram:', '').replace('-->', '').trim()
            continue
        }
        if (!line.startsWith('```')) continue

        const engine = line.replace(/^```/, '').trim().split(/\s+/)[0]?.toLowerCase() ?? ''
        if (!isDiagramEngine(engine)) continue

        const start = index + 1
        let end = start
        while (end < lines.length && !lines[end].trim().startsWith('```')) {
            end += 1
        }
        if (end >= lines.length) break

        const source = lines.slice(start, end).join('\n').trim()
        if (source) {
            blocks.push({
                index: blocks.length,
                title: currentTitle,
                engine,
                source,
                diagramSetId: pendingDiagramSetId || undefined,
            })
        }
        pendingDiagramSetId = ''
        index = end
    }

    return blocks
}

function markdownHeadingTitle(line: string) {
    if (!line.startsWith('#')) return ''
    const title = line.replace(/^#+\s+/, '').trim()
    return title === line ? '' : title
}

function isDiagramEngine(engine: string) {
    return ['mermaid', 'plantuml', 'graphviz', 'd2', 'markmap', 'excalidraw', 'drawio'].includes(engine)
}

function evidenceRefID(ref: Record<string, unknown>, index: number) {
    return (
        stringValue(ref.id) ||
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

function asCollaboratorRole(value: string): 'viewer' | 'commenter' | 'editor' | 'owner' {
    if (value === 'viewer' || value === 'commenter' || value === 'owner') return value
    return 'editor'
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
