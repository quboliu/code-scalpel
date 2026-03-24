'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, CheckCircle2, FolderPlus, RotateCcw, Save, FileText, BookOpen, LayoutTemplate, Pencil, Eye } from 'lucide-react'
import { toast } from 'sonner'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { api, type Project, type TemplateVersion } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { GraphRenderer, ENGINE_META, type GraphEngine } from '@/components/graph-renderer'
import { ParamPanel, serializeParams } from '@/components/graph-renderer/param-panel'

const DOC_ENGINE_META: Record<string, { label: string; color: string; icon: string }> = {
    markdown: { label: 'Markdown', color: 'bg-slate-500', icon: '📝' },
    mermaid: ENGINE_META.mermaid,
}

const markdownClasses = [
    'prose prose-sm max-w-none',
    '[&_h1]:text-xl [&_h1]:font-bold [&_h1]:mb-3 [&_h1]:mt-5 [&_h1]:text-foreground',
    '[&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-foreground',
    '[&_h3]:text-base [&_h3]:font-semibold [&_h3]:mb-1.5 [&_h3]:mt-3 [&_h3]:text-foreground',
    '[&_p]:text-[13px] [&_p]:leading-7 [&_p]:text-foreground/80 [&_p]:mb-2',
    '[&_ul]:text-[13px] [&_ul]:leading-7 [&_ul]:text-foreground/80 [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5',
    '[&_ol]:text-[13px] [&_ol]:leading-7 [&_ol]:text-foreground/80 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5',
    '[&_li]:mb-0.5',
    '[&_strong]:font-semibold [&_strong]:text-foreground',
    '[&_code]:text-[12px] [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:font-mono',
    '[&_pre]:bg-[#1e1e2e] [&_pre]:text-[#cdd6f4] [&_pre]:p-4 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:text-[12px] [&_pre]:leading-6 [&_pre]:mb-3',
    '[&_pre_code]:bg-transparent [&_pre_code]:p-0',
    '[&_table]:w-full [&_table]:text-[12px] [&_table]:border-collapse [&_table]:mb-3',
    '[&_th]:border [&_th]:border-border [&_th]:bg-muted/50 [&_th]:px-3 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold',
    '[&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-1.5',
    '[&_blockquote]:border-l-4 [&_blockquote]:border-primary/30 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-muted-foreground',
    '[&_hr]:border-border [&_hr]:my-4',
    '[&_a]:text-primary [&_a]:underline',
].join(' ')

/** Extract framework from theme_config.framework */
function extractFramework(themeConfig: unknown): string {
    if (!themeConfig || typeof themeConfig !== 'object') return ''
    const tc = themeConfig as Record<string, unknown>
    if (typeof tc.framework === 'string') return tc.framework
    return ''
}


export default function TemplateDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const templateId = params.templateId as string
    const queryClient = useQueryClient()

    const [userSource, setUserSource] = useState('')
    const [paramValues, setParamValues] = useState<Record<string, Record<string, any>>>({})
    const [saveError, setSaveError] = useState('')
    const [saveName, setSaveName] = useState('')
    const [showSaveDialog, setShowSaveDialog] = useState(false)
    const [targetCodeset, setTargetCodeset] = useState('')
    const [docParams, setDocParams] = useState<Record<string, string>>({})
    const [editableFramework, setEditableFramework] = useState('')
    const [frameworkEditMode, setFrameworkEditMode] = useState(false)


    const projectsQuery = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })
    const projects = projectsQuery.data?.projects || []

    const bindMutation = useMutation({
        mutationFn: (projectId: string) => api.workspace.bindTemplate(projectId, templateId),
        onSuccess: () => {
            toast.success(locale === 'zh' ? '已添加到工作台' : 'Added to workspace')
            setTargetCodeset('')
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : (locale === 'zh' ? '添加失败' : 'Failed to add')),
    })

    const templateQuery = useQuery({
        queryKey: ['template', templateId],
        queryFn: () => api.templates.get(templateId),
    })

    const versionsQuery = useQuery({
        queryKey: ['template-versions', templateId],
        queryFn: () => api.templates.versions(templateId),
    })

    useEffect(() => {
        if (!versionsQuery.data?.versions?.length) return
        if (userSource) return
        const latest = versionsQuery.data.versions[0]
        if (latest?.template_body) setUserSource(latest.template_body)
    }, [versionsQuery.data]) // eslint-disable-line react-hooks/exhaustive-deps

    const framework = useMemo(() => {
        if (!versionsQuery.data?.versions?.length) return ''
        const latest = versionsQuery.data.versions[0]
        return extractFramework(latest?.theme_config)
    }, [versionsQuery.data])

    useEffect(() => {
        if (framework && !editableFramework) setEditableFramework(framework)
    }, [framework]) // eslint-disable-line react-hooks/exhaustive-deps

    const engineKey = templateQuery.data?.engine || 'markdown'
    const isMermaid = engineKey === 'mermaid'
    const isMarkdown = engineKey === 'markdown'
    const hasFramework = isMarkdown && !!(framework || editableFramework)
    const meta = DOC_ENGINE_META[engineKey] || DOC_ENGINE_META.markdown
    const paramPreamble = useMemo(
        () => isMermaid ? serializeParams(engineKey as GraphEngine, paramValues) : '',
        [engineKey, isMermaid, paramValues],
    )
    const renderedSource = paramPreamble + userSource

    const handleParamChange = useCallback((groupId: string, key: string, value: any) => {
        setParamValues((prev) => ({
            ...prev,
            [groupId]: { ...(prev[groupId] || {}), [key]: value },
        }))
    }, [])

    const saveMutation = useMutation({
        mutationFn: () =>
            api.templates.createVersion(templateId, {
                title: saveName.trim() || `${locale === 'zh' ? '存档' : 'Checkpoint'} ${new Date().toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US')}`,
                system_prompt: '',
                instruction_prompt: '',
                content_schema: {},
                template_body: renderedSource,
                theme_config: isMermaid
                    ? { params: paramValues }
                    : (editableFramework ? { framework: editableFramework, doc_params: docParams } : {}),
                validation_rules: {},
                is_default: true,
            }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['template-versions', templateId] })
            queryClient.invalidateQueries({ queryKey: ['template', templateId] })
            queryClient.invalidateQueries({ queryKey: ['templates'] })
            setSaveError('')
            setSaveName('')
            setShowSaveDialog(false)
        },
        onError: (err) => {
            setSaveError(err instanceof Error ? err.message : (locale === 'zh' ? '保存失败' : 'Save failed'))
        },
    })

    const handleRestore = useCallback((version: TemplateVersion) => {
        setUserSource(version.template_body)
        setParamValues({})
        const tc = version.theme_config as Record<string, unknown> | null
        if (tc) {
            if (typeof tc.doc_params === 'object' && tc.doc_params) {
                setDocParams(tc.doc_params as Record<string, string>)
            }
            const fw = extractFramework(tc)
            if (fw) setEditableFramework(fw)
        }
    }, [])

    if (templateQuery.isLoading || versionsQuery.isLoading) {
        return (
            <div className="space-y-4 p-6">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-64" />
                <div className="grid gap-4 lg:grid-cols-2">
                    <Skeleton className="h-[400px]" />
                    <Skeleton className="h-[400px]" />
                </div>
            </div>
        )
    }

    if (!templateQuery.data) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm font-medium text-destructive">
                {t('templateDetail.notFound')}
            </div>
        )
    }

    const template = templateQuery.data
    const versions = versionsQuery.data?.versions || []

    return (
        <div className="space-y-5 p-6">
            {/* ── Header ── */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <Link
                        href="/doc-templates"
                        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
                    <h1 className="text-xl font-bold tracking-tight text-foreground">{template.name}</h1>
                    <Badge className={`text-white ${meta.color}`}>{meta.icon} {meta.label}</Badge>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-1">
                        <FolderPlus className="h-3.5 w-3.5 text-primary" />
                        <select
                            className="h-7 rounded border border-primary/20 bg-background px-2 text-[12px] font-medium text-foreground outline-none focus:ring-1 focus:ring-primary/40"
                            value={targetCodeset}
                            onChange={(e) => {
                                const pid = e.target.value
                                setTargetCodeset(pid)
                                if (pid) bindMutation.mutate(pid)
                            }}
                        >
                            <option value="">{locale === 'zh' ? '添加到 Codeset…' : 'Add to Codeset…'}</option>
                            {projects.map((p: Project) => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                        </select>
                    </div>

                    {showSaveDialog ? (
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                className="h-8 w-48 rounded-md border border-input bg-background px-2.5 text-[13px] outline-none focus:ring-1 focus:ring-ring/40"
                                placeholder={locale === 'zh' ? '存档名称（可选）' : 'Checkpoint name (optional)'}
                                value={saveName}
                                onChange={(e) => setSaveName(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && saveMutation.mutate()}
                                autoFocus
                            />
                            <Button size="sm" onClick={() => saveMutation.mutate()} isLoading={saveMutation.isPending}>
                                <Save className="mr-1 h-3.5 w-3.5" />
                                {locale === 'zh' ? '确认' : 'Save'}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setShowSaveDialog(false)}>
                                {t('common.cancel')}
                            </Button>
                        </div>
                    ) : (
                        <Button size="sm" variant="outline" onClick={() => setShowSaveDialog(true)}>
                            <Save className="mr-1.5 h-3.5 w-3.5" />
                            {locale === 'zh' ? '保存存档' : 'Save Checkpoint'}
                        </Button>
                    )}
                </div>
            </div>
            {saveError && <p className="text-sm text-destructive">{saveError}</p>}

            {/* ── Main Content ── */}
            {hasFramework ? (
                /* Document template with example: left=framework, right=example */
                <div className="grid gap-4 lg:grid-cols-2" style={{ height: 'calc(100vh - 200px)' }}>
                    {/* Left: Template Framework (from theme_config.framework) */}
                    <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                        <div className="flex items-center justify-between border-b border-border/40 bg-muted/30 px-4 py-2.5">
                            <div className="flex items-center gap-2">
                                <LayoutTemplate className="h-3.5 w-3.5 text-muted-foreground" />
                                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                                    {locale === 'zh' ? '模板框架' : 'Template Framework'}
                                </span>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 gap-1 text-xs text-muted-foreground hover:text-foreground"
                                onClick={() => setFrameworkEditMode(!frameworkEditMode)}
                            >
                                {frameworkEditMode ? (
                                    <><Eye className="h-3 w-3" />{locale === 'zh' ? '预览' : 'Preview'}</>
                                ) : (
                                    <><Pencil className="h-3 w-3" />{locale === 'zh' ? '编辑' : 'Edit'}</>
                                )}
                            </Button>
                        </div>
                        {frameworkEditMode ? (
                            <textarea
                                className="flex-1 resize-none bg-[#1e1e2e] p-4 font-mono text-[13px] leading-6 text-[#cdd6f4] outline-none placeholder:text-[#6c7086] overflow-auto"
                                value={editableFramework}
                                onChange={(e) => setEditableFramework(e.target.value)}
                                placeholder={locale === 'zh' ? '输入模板框架 Markdown...' : 'Enter template framework Markdown...'}
                                spellCheck={false}
                            />
                        ) : (
                            <div className="flex-1 overflow-auto p-5">
                                <div className={markdownClasses}>
                                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                        {editableFramework}
                                    </ReactMarkdown>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Right: Example Article (from template_body) */}
                    <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                        <div className="flex items-center gap-2 border-b border-border/40 bg-muted/30 px-4 py-2.5">
                            <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                                {locale === 'zh' ? '范文' : 'Example Article'}
                            </span>
                        </div>
                        <div className="flex-1 overflow-auto p-5">
                            <div className={markdownClasses}>
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                    {userSource}
                                </ReactMarkdown>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                /* Original layout: source editor + preview */
                <div className="grid gap-4 lg:grid-cols-2" style={{ minHeight: 420 }}>
                    <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                        <div className="flex items-center justify-between border-b border-border/40 bg-muted/30 px-4 py-2">
                            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Source</span>
                            <span className="text-[11px] text-muted-foreground">{meta.label}</span>
                        </div>
                        <textarea
                            className="flex-1 resize-none bg-[#1e1e2e] p-4 font-mono text-[13px] leading-6 text-[#cdd6f4] outline-none placeholder:text-[#6c7086]"
                            value={userSource}
                            onChange={(e) => setUserSource(e.target.value)}
                            placeholder={`${locale === 'zh' ? '输入' : 'Enter'} ${meta.label} ${locale === 'zh' ? '源码...' : 'source code...'}`}
                            spellCheck={false}
                        />
                    </div>

                    <div className="flex flex-col rounded-xl border border-border/70 bg-card overflow-hidden">
                        <div className="flex items-center border-b border-border/40 bg-muted/30 px-4 py-2">
                            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Preview</span>
                        </div>
                        {isMermaid ? (
                            <GraphRenderer
                                engine="mermaid"
                                source={renderedSource}
                                className="flex-1 border-0 rounded-none min-h-[380px]"
                            />
                        ) : (
                            <div className="flex-1 overflow-auto bg-white p-6 min-h-[380px]">
                                {renderedSource.trim() ? (
                                    <div className={markdownClasses}>
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                            {renderedSource}
                                        </ReactMarkdown>
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground/40">
                                        <FileText className="h-10 w-10 mb-2" />
                                        <span className="text-sm">No preview</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ── Parameter Panel (mermaid) ── */}
            {isMermaid && (
                <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                    <div className="border-b border-border/40 bg-muted/30 px-4 py-2.5">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            {meta.icon} {meta.label} {locale === 'zh' ? '属性参数' : 'Parameters'}
                        </span>
                    </div>
                    <div className="p-3">
                        <ParamPanel engine="mermaid" values={paramValues} onChange={handleParamChange} />
                    </div>
                </div>
            )}

            {/* ── Document Template Parameters ── */}
            {hasFramework && (
                <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                    <div className="border-b border-border/40 bg-muted/30 px-4 py-2.5">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            {locale === 'zh' ? '模板参数' : 'Template Parameters'}
                        </span>
                    </div>
                    <div className="p-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                                {locale === 'zh' ? '目标读者' : 'Target Audience'}
                            </label>
                            <input
                                type="text"
                                className="w-full h-9 rounded-md border border-input bg-background px-3 text-[13px] outline-none focus:ring-1 focus:ring-ring/40"
                                placeholder={locale === 'zh' ? '例如：高级工程师' : 'e.g. Senior Engineer'}
                                value={docParams.audience || ''}
                                onChange={(e) => setDocParams((p) => ({ ...p, audience: e.target.value }))}
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                                {locale === 'zh' ? '技术深度' : 'Technical Depth'}
                            </label>
                            <select
                                className="w-full h-9 rounded-md border border-input bg-background px-3 text-[13px] outline-none focus:ring-1 focus:ring-ring/40"
                                value={docParams.depth || 'intermediate'}
                                onChange={(e) => setDocParams((p) => ({ ...p, depth: e.target.value }))}
                            >
                                <option value="beginner">{locale === 'zh' ? '入门' : 'Beginner'}</option>
                                <option value="intermediate">{locale === 'zh' ? '中级' : 'Intermediate'}</option>
                                <option value="advanced">{locale === 'zh' ? '高级' : 'Advanced'}</option>
                                <option value="expert">{locale === 'zh' ? '专家' : 'Expert'}</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                                {locale === 'zh' ? '写作风格' : 'Writing Style'}
                            </label>
                            <select
                                className="w-full h-9 rounded-md border border-input bg-background px-3 text-[13px] outline-none focus:ring-1 focus:ring-ring/40"
                                value={docParams.style || 'technical'}
                                onChange={(e) => setDocParams((p) => ({ ...p, style: e.target.value }))}
                            >
                                <option value="technical">{locale === 'zh' ? '技术文档' : 'Technical'}</option>
                                <option value="tutorial">{locale === 'zh' ? '教程' : 'Tutorial'}</option>
                                <option value="blog">{locale === 'zh' ? '博客' : 'Blog Post'}</option>
                                <option value="academic">{locale === 'zh' ? '学术' : 'Academic'}</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                                {locale === 'zh' ? '语言' : 'Language'}
                            </label>
                            <select
                                className="w-full h-9 rounded-md border border-input bg-background px-3 text-[13px] outline-none focus:ring-1 focus:ring-ring/40"
                                value={docParams.language || 'zh'}
                                onChange={(e) => setDocParams((p) => ({ ...p, language: e.target.value }))}
                            >
                                <option value="zh">{locale === 'zh' ? '中文' : 'Chinese'}</option>
                                <option value="en">{locale === 'zh' ? '英文' : 'English'}</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                                {locale === 'zh' ? '预计篇幅' : 'Expected Length'}
                            </label>
                            <select
                                className="w-full h-9 rounded-md border border-input bg-background px-3 text-[13px] outline-none focus:ring-1 focus:ring-ring/40"
                                value={docParams.length || 'medium'}
                                onChange={(e) => setDocParams((p) => ({ ...p, length: e.target.value }))}
                            >
                                <option value="short">{locale === 'zh' ? '简短 (1000-2000字)' : 'Short (1000-2000 words)'}</option>
                                <option value="medium">{locale === 'zh' ? '中等 (3000-5000字)' : 'Medium (3000-5000 words)'}</option>
                                <option value="long">{locale === 'zh' ? '长篇 (5000-10000字)' : 'Long (5000-10000 words)'}</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1">
                                {locale === 'zh' ? '是否包含代码示例' : 'Include Code Examples'}
                            </label>
                            <select
                                className="w-full h-9 rounded-md border border-input bg-background px-3 text-[13px] outline-none focus:ring-1 focus:ring-ring/40"
                                value={docParams.includeCode || 'yes'}
                                onChange={(e) => setDocParams((p) => ({ ...p, includeCode: e.target.value }))}
                            >
                                <option value="yes">{locale === 'zh' ? '是' : 'Yes'}</option>
                                <option value="no">{locale === 'zh' ? '否' : 'No'}</option>
                            </select>
                        </div>
                    </div>
                </div>
            )}


            {/* ── Checkpoints ── */}
            <div className="rounded-xl border border-border/70 bg-card overflow-hidden">
                <div className="border-b border-border/40 bg-muted/30 px-4 py-2.5">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        {locale === 'zh' ? '存档点' : 'Checkpoints'}
                    </span>
                </div>
                <div className="p-4">
                    {versions.length === 0 ? (
                        <p className="text-sm text-muted-foreground/60 text-center py-4">
                            {locale === 'zh' ? '暂无存档' : 'No checkpoints yet'}
                        </p>
                    ) : (
                        <div className="relative space-y-0">
                            <div className="absolute left-[11px] top-3 bottom-3 w-px bg-border/50" />
                            {versions.map((version, idx) => (
                                <div key={version.id} className="relative flex items-start gap-3 py-2.5">
                                    <div className={`relative z-10 mt-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 ${
                                        idx === 0
                                            ? 'border-primary bg-primary'
                                            : 'border-border bg-background'
                                    }`}>
                                        {idx === 0 && <CheckCircle2 className="h-3 w-3 text-white" />}
                                    </div>
                                    <div className="flex flex-1 items-center justify-between gap-3 min-w-0">
                                        <div className="min-w-0">
                                            <p className={`text-[13px] font-medium truncate ${idx === 0 ? 'text-foreground' : 'text-muted-foreground'}`}>
                                                {version.title || `${locale === 'zh' ? '存档' : 'Checkpoint'} v${version.version_no}`}
                                            </p>
                                            <p className="text-[11px] text-muted-foreground/60">
                                                v{version.version_no} · {formatDate(version.created_at, locale)}
                                            </p>
                                        </div>
                                        {idx !== 0 && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="shrink-0 text-xs gap-1 text-muted-foreground hover:text-foreground"
                                                onClick={() => handleRestore(version)}
                                            >
                                                <RotateCcw className="h-3 w-3" />
                                                {locale === 'zh' ? '恢复' : 'Restore'}
                                            </Button>
                                        )}
                                        {idx === 0 && (
                                            <Badge variant="success" className="shrink-0 text-[10px]">
                                                {locale === 'zh' ? '当前' : 'Current'}
                                            </Badge>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
