'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, GitBranch, Pencil, Plus, Sparkles, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import { ApiError, api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { PRESET_DOC_TEMPLATES, PRESET_DIAGRAM_TEMPLATES, type PresetTemplate } from '@/lib/preset-templates'

export default function ProjectStudioPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()

    // --- State ---
    const [mode, setMode] = useState<'document' | 'diagram'>('document')
    const [selectedTemplateId, setSelectedTemplateId] = useState('')
    const [selectedPresetIdx, setSelectedPresetIdx] = useState<number | null>(null)
    const [outputLanguage, setOutputLanguage] = useState('zh')
    const [goal, setGoal] = useState('')
    const [scopeNotes, setScopeNotes] = useState('')
    const [flexibility, setFlexibility] = useState(50)
    const [editableBody, setEditableBody] = useState('')
    const [isEditingTemplate, setIsEditingTemplate] = useState(false)

    // --- Queries ---
    const projectQuery = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const templatesQuery = useQuery({
        queryKey: ['templates', 'studio'],
        queryFn: () => api.templates.list({ page: 1, page_size: 100 }),
    })

    const userTemplates = useMemo(() => {
        return (templatesQuery.data?.templates || []).filter((tmpl) => tmpl.kind === mode)
    }, [mode, templatesQuery.data?.templates])

    const presets = useMemo(() => {
        return mode === 'document' ? PRESET_DOC_TEMPLATES : PRESET_DIAGRAM_TEMPLATES
    }, [mode])

    // Auto-select first template
    useEffect(() => {
        if (userTemplates.length > 0) {
            if (!selectedTemplateId || !userTemplates.some((t) => t.id === selectedTemplateId)) {
                setSelectedTemplateId(userTemplates[0].id)
                setSelectedPresetIdx(null)
            }
        } else if (presets.length > 0) {
            setSelectedTemplateId('')
            setSelectedPresetIdx(0)
        }
    }, [userTemplates, presets, selectedTemplateId])

    const selectedTemplateQuery = useQuery({
        queryKey: ['template', selectedTemplateId, 'studio'],
        queryFn: () => api.templates.get(selectedTemplateId),
        enabled: Boolean(selectedTemplateId),
    })

    const previewVersionId = selectedTemplateQuery.data?.default_version?.id || selectedTemplateQuery.data?.latest_version?.id || ''

    const previewVersionQuery = useQuery({
        queryKey: ['template-version', selectedTemplateId, previewVersionId, 'studio'],
        queryFn: () => api.templates.getVersion(selectedTemplateId, previewVersionId),
        enabled: Boolean(selectedTemplateId && previewVersionId),
    })

    // Determine active template body (user template or preset)
    const activePreset: PresetTemplate | null = selectedPresetIdx !== null ? presets[selectedPresetIdx] || null : null
    const templateBody = useMemo(() => {
        if (isEditingTemplate) return editableBody
        if (activePreset) return activePreset.templateBody
        return previewVersionQuery.data?.template_body || ''
    }, [isEditingTemplate, editableBody, activePreset, previewVersionQuery.data])

    const activeTemplateName = activePreset?.name || selectedTemplateQuery.data?.name || ''

    // Update editable body when template selection changes
    useEffect(() => {
        setEditableBody(templateBody)
        setIsEditingTemplate(false)
    }, [selectedTemplateId, selectedPresetIdx]) // eslint-disable-line react-hooks/exhaustive-deps

    const canGenerate = Boolean(goal.trim() && (selectedTemplateId || activePreset))

    // --- Recent results ---
    const runsQuery = useQuery({
        queryKey: ['generation-runs', projectId],
        queryFn: () => api.generation.list(projectId),
        refetchInterval: 10000,
    })

    const artifactsQuery = useQuery({
        queryKey: ['artifacts', projectId],
        queryFn: () => api.artifacts.list(projectId, { page: 1, page_size: 4 }),
        refetchInterval: 10000,
    })

    const latestArtifact = (artifactsQuery.data?.artifacts || [])[0]

    // --- Mutations ---
    const createRunMutation = useMutation({
        mutationFn: () => {
            const template = selectedTemplateQuery.data
            if (!template || !previewVersionId) {
                throw new Error(t('studio.generateDisabled'))
            }
            return api.generation.create(projectId, {
                mode,
                target_kind: template.slug,
                template_id: template.id,
                template_version_id: previewVersionId,
                output_language: outputLanguage as 'zh' | 'en',
                request_config: {
                    goal: goal.trim(),
                    scope_notes: scopeNotes.trim(),
                    template_slug: template.slug,
                    flexibility,
                    custom_template_body: isEditingTemplate ? editableBody : undefined,
                },
            })
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['generation-runs', projectId] })
            queryClient.invalidateQueries({ queryKey: ['artifacts', projectId] })
            toast.success(t('studio.generateSuccess'))
        },
        onError: (error) => {
            toast.error(error instanceof ApiError ? error.message : error instanceof Error ? error.message : t('studio.generateError'))
        },
    })

    // --- Loading ---
    if (projectQuery.isLoading || templatesQuery.isLoading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-8 w-48" />
                <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
                    <Skeleton className="h-96" />
                    <Skeleton className="h-96" />
                </div>
            </div>
        )
    }

    if (!projectQuery.data) {
        return <div className="rounded-lg border border-destructive bg-destructive/10 p-6 text-sm font-medium text-destructive">{t('studio.projectMissing')}</div>
    }

    const project = projectQuery.data
    const recentRuns = runsQuery.data?.runs || []

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">
                        {locale === 'zh' ? '文档生成工作台' : 'Document Studio'}
                    </h1>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                        {locale === 'zh' ? `基于 ${project.name} 的代码分析，生成图文文档` : `Generate documents from ${project.name} code analysis`}
                    </p>
                </div>
                <Button onClick={() => createRunMutation.mutate()} isLoading={createRunMutation.isPending} disabled={!canGenerate}>
                    <Sparkles className="mr-1.5 h-4 w-4" />
                    {locale === 'zh' ? '开始生成' : 'Generate'}
                </Button>
            </div>

            {/* Main 2-column layout */}
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                {/* Left: Configuration */}
                <div className="space-y-4">
                    {/* Mode + Language row */}
                    <div className="grid gap-3 grid-cols-2">
                        <div className="rounded-xl border p-3">
                            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                                {locale === 'zh' ? '生成类型' : 'Type'}
                            </label>
                            <div className="mt-1.5 flex gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setMode('document')}
                                    className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-all ${mode === 'document' ? 'bg-foreground text-background shadow-sm' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
                                >
                                    <FileText className="h-3.5 w-3.5" />
                                    {locale === 'zh' ? '文档' : 'Doc'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMode('diagram')}
                                    className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-all ${mode === 'diagram' ? 'bg-foreground text-background shadow-sm' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
                                >
                                    <GitBranch className="h-3.5 w-3.5" />
                                    {locale === 'zh' ? '图形' : 'Diagram'}
                                </button>
                            </div>
                        </div>
                        <div className="rounded-xl border p-3">
                            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                                {locale === 'zh' ? '输出语言' : 'Language'}
                            </label>
                            <div className="mt-1.5 flex gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setOutputLanguage('zh')}
                                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium transition-all ${outputLanguage === 'zh' ? 'bg-foreground text-background shadow-sm' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
                                >
                                    中文
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setOutputLanguage('en')}
                                    className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium transition-all ${outputLanguage === 'en' ? 'bg-foreground text-background shadow-sm' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
                                >
                                    EN
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Template selector */}
                    <div className="rounded-xl border p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                                {locale === 'zh' ? '选择模板' : 'Template'}
                            </label>
                            <Link href={mode === 'document' ? '/doc-templates' : '/graph-templates'}>
                                <span className="text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                                    {locale === 'zh' ? '管理模板 →' : 'Manage →'}
                                </span>
                            </Link>
                        </div>
                        <div className="space-y-1 max-h-[200px] overflow-auto">
                            {/* Preset templates */}
                            {presets.map((preset, idx) => (
                                <button
                                    key={`preset-${idx}`}
                                    type="button"
                                    onClick={() => { setSelectedPresetIdx(idx); setSelectedTemplateId('') }}
                                    className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-all ${selectedPresetIdx === idx && !selectedTemplateId ? 'bg-foreground/[0.06] ring-1 ring-foreground/10' : 'hover:bg-muted/60'}`}
                                >
                                    <Wand2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-500" />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-medium text-foreground truncate">{preset.name}</p>
                                        <p className="text-[10px] text-muted-foreground line-clamp-1">{preset.summary}</p>
                                    </div>
                                    <Badge variant="secondary" className="shrink-0 text-[9px]">{locale === 'zh' ? '内置' : 'Built-in'}</Badge>
                                </button>
                            ))}
                            {/* User templates */}
                            {userTemplates.map((tmpl) => (
                                <button
                                    key={tmpl.id}
                                    type="button"
                                    onClick={() => { setSelectedTemplateId(tmpl.id); setSelectedPresetIdx(null) }}
                                    className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-all ${selectedTemplateId === tmpl.id ? 'bg-foreground/[0.06] ring-1 ring-foreground/10' : 'hover:bg-muted/60'}`}
                                >
                                    {tmpl.engine === 'mermaid' ? <GitBranch className="h-3.5 w-3.5 shrink-0 mt-0.5 text-purple-500" /> : <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5 text-blue-500" />}
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-medium text-foreground truncate">{tmpl.name}</p>
                                        <p className="text-[10px] text-muted-foreground line-clamp-1">{tmpl.summary || tmpl.slug}</p>
                                    </div>
                                    <Badge variant="outline" className="shrink-0 text-[9px]">v{tmpl.latest_version_no}</Badge>
                                </button>
                            ))}
                            {userTemplates.length === 0 && presets.length === 0 && (
                                <p className="text-xs text-muted-foreground text-center py-3">{t('studio.noTemplates')}</p>
                            )}
                        </div>
                    </div>

                    {/* Generation goal */}
                    <div className="rounded-xl border p-3 space-y-2">
                        <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                            {locale === 'zh' ? '生成目标' : 'Generation Goal'}
                        </label>
                        <Textarea
                            className="min-h-[80px] text-sm"
                            value={goal}
                            onChange={(e) => setGoal(e.target.value)}
                            placeholder={locale === 'zh' ? '描述你想要生成的文档内容和重点...' : 'Describe what document you want to generate...'}
                        />
                        <Textarea
                            className="min-h-[60px] text-sm"
                            value={scopeNotes}
                            onChange={(e) => setScopeNotes(e.target.value)}
                            placeholder={locale === 'zh' ? '（可选）指定关注的包、文件或功能范围' : '(Optional) Specify packages, files, or scope to focus on'}
                        />
                    </div>

                    {/* Flexibility slider */}
                    <div className="rounded-xl border p-3 space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                                {locale === 'zh' ? '模板宽松度' : 'Template Flexibility'}
                            </label>
                            <span className="text-[11px] font-mono text-muted-foreground">{flexibility}%</span>
                        </div>
                        <input
                            type="range"
                            min="0"
                            max="100"
                            step="10"
                            value={flexibility}
                            onChange={(e) => setFlexibility(Number(e.target.value))}
                            className="w-full accent-foreground h-1.5"
                        />
                        <div className="flex justify-between text-[10px] text-muted-foreground">
                            <span>{locale === 'zh' ? '严格按模板' : 'Strict'}</span>
                            <span>{locale === 'zh' ? '自由发挥' : 'Creative'}</span>
                        </div>
                    </div>
                </div>

                {/* Right: Template editor + Preview */}
                <div className="space-y-4">
                    {/* Template body editor */}
                    <div className="rounded-xl border overflow-hidden">
                        <div className="flex items-center justify-between bg-muted/30 px-4 py-2 border-b">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-foreground">
                                    {activeTemplateName || (locale === 'zh' ? '模板内容' : 'Template Body')}
                                </span>
                                {activePreset && <Badge variant="secondary" className="text-[9px]">{locale === 'zh' ? '内置' : 'Built-in'}</Badge>}
                            </div>
                            <div className="flex items-center gap-1.5">
                                {!isEditingTemplate ? (
                                    <button
                                        type="button"
                                        onClick={() => { setEditableBody(templateBody); setIsEditingTemplate(true) }}
                                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                    >
                                        <Pencil className="h-3 w-3" />
                                        {locale === 'zh' ? '编辑' : 'Edit'}
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setIsEditingTemplate(false)}
                                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                    >
                                        {locale === 'zh' ? '取消编辑' : 'Cancel'}
                                    </button>
                                )}
                            </div>
                        </div>
                        {isEditingTemplate ? (
                            <textarea
                                className="w-full min-h-[400px] bg-background p-4 font-mono text-xs leading-relaxed text-foreground outline-none resize-none"
                                value={editableBody}
                                onChange={(e) => setEditableBody(e.target.value)}
                            />
                        ) : (
                            <div className="bg-zinc-950 p-4 max-h-[400px] overflow-auto">
                                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-zinc-100">
                                    {templateBody || (locale === 'zh' ? '选择一个模板以查看内容' : 'Select a template to preview')}
                                </pre>
                            </div>
                        )}
                    </div>

                    {/* Recent results */}
                    {(recentRuns.length > 0 || latestArtifact) && (
                        <div className="rounded-xl border p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-foreground">{locale === 'zh' ? '最近生成' : 'Recent Results'}</span>
                                <Link href={`/codesets/${projectId}/studio/runs/${recentRuns[0]?.id || ''}`}>
                                    <span className="text-[11px] text-muted-foreground hover:text-foreground transition-colors">
                                        {locale === 'zh' ? '查看全部 →' : 'View all →'}
                                    </span>
                                </Link>
                            </div>
                            {recentRuns.slice(0, 3).map((run) => (
                                <Link key={run.id} href={`/codesets/${projectId}/studio/runs/${run.id}`}>
                                    <div className="flex items-center gap-3 rounded-lg border px-3 py-2 text-xs transition-colors hover:bg-muted/50">
                                        <span className={`inline-block h-2 w-2 rounded-full ${run.status === 'success' ? 'bg-emerald-500' : run.status === 'failed' ? 'bg-red-500' : run.status === 'running' || run.status === 'planning' ? 'bg-amber-500 animate-pulse' : 'bg-muted-foreground'}`} />
                                        <span className="flex-1 min-w-0 truncate text-foreground">{run.template?.name || run.target_kind}</span>
                                        <span className="text-muted-foreground">{run.status}</span>
                                    </div>
                                </Link>
                            ))}
                            {latestArtifact && (
                                <Link href={`/codesets/${projectId}/studio/artifacts/${latestArtifact.id}`}>
                                    <div className="flex items-center gap-3 rounded-lg bg-muted/50 px-3 py-2 text-xs transition-colors hover:bg-muted">
                                        <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                                        <span className="flex-1 min-w-0 truncate text-foreground">{latestArtifact.title}</span>
                                        <Badge variant="outline" className="text-[9px]">v{latestArtifact.version_no}</Badge>
                                    </div>
                                </Link>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
