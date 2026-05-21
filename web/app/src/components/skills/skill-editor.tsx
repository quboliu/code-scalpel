'use client'

// 共享技能编辑器（task 202605210011 / 202605210040）。
// 三视图：表单 / JSON / SKILL.md，三视图编辑同一份 draft 草稿（唯一真相）。
// - 表单：所有技能可用，覆盖全部可编辑字段。
// - JSON：所有技能可用，draft 的完整投影。
// - SKILL.md：仅 freeform 技能可用，frontmatter + 正文的有损视图。
// 支持 readOnly 只读模式：内置技能复用本组件做完整字段展示，全部控件禁用。
// 被 skill-detail-modal 与项目工作台 decks 页面共用。

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { useMutation } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Code2, FileText, ImageIcon, LayoutList, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Skill, type StrategyStep, type ToolInfo } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { getConfiguredSkillCoverId, getDefaultSkillCover, getSkillCoverById, SKILL_COVERS } from '@/lib/skill-covers'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { markdownToSkill, skillToMarkdown } from '@/components/skills/skill-md'

// Monaco 仅在客户端加载，避免 SSR 报错。
const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false })

// ---------- 解析辅助（导出供 skill-detail-modal / decks 页面复用） ----------

/** 解析技能的 steps JSON 字段为 StrategyStep[]。 */
export function parseSteps(skill: Skill): StrategyStep[] {
    try { return JSON.parse(skill.steps || '[]') } catch { return [] }
}

/** 解析技能的 allowed_tools JSON 字段为字符串数组。 */
export function parseTools(skill: Skill): string[] {
    try { return JSON.parse(skill.allowed_tools || '[]') } catch { return [] }
}

function parseConfig(skill: Skill): Record<string, unknown> {
    try {
        const v: unknown = JSON.parse(skill.config || '{}')
        return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
    } catch { return {} }
}

// ---------- 草稿模型 ----------

interface SkillDraft {
    slug: string
    name: string
    description: string
    category: string
    target_type: string
    execution_mode: string
    output_format: string
    allowed_tools: string[]
    steps: StrategyStep[]
    prompt: string
    config: Record<string, unknown>
    model_provider: string
    model_name: string
    icon: string
    color: string
}

function skillToDraft(skill: Skill | null): SkillDraft {
    return {
        slug: skill?.slug ?? '',
        name: skill?.name ?? '',
        description: skill?.description ?? '',
        category: skill?.category ?? 'custom',
        target_type: skill?.target_type ?? 'codeset',
        execution_mode: skill?.execution_mode ?? 'strategy',
        output_format: skill?.output_format ?? 'markdown_report',
        allowed_tools: skill ? parseTools(skill) : ['*'],
        steps: skill ? parseSteps(skill) : [],
        prompt: skill?.prompt ?? '',
        config: skill ? parseConfig(skill) : {},
        model_provider: skill?.model_provider ?? '',
        model_name: skill?.model_name ?? '',
        icon: skill?.icon ?? '',
        color: skill?.color ?? '',
    }
}

const str = (v: unknown, dflt = ''): string => (typeof v === 'string' ? v : dflt)
const asRecord = (v: unknown): Record<string, unknown> =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}

function normalizeStep(v: unknown): StrategyStep {
    const o = asRecord(v)
    return { tool_name: str(o.tool_name), description: str(o.description), args_template: str(o.args_template) }
}

/** 把 JSON 视图解析出的对象规范化为完整 draft（缺字段兜默认值）。 */
function normalizeJson(raw: unknown, base: SkillDraft): SkillDraft {
    const o = asRecord(raw)
    return {
        slug: str(o.slug, base.slug),
        name: str(o.name),
        description: str(o.description),
        category: str(o.category, 'custom'),
        target_type: o.target_type === 'document' ? 'document' : 'codeset',
        execution_mode: o.execution_mode === 'freeform' ? 'freeform' : 'strategy',
        output_format: o.output_format === 'artifact' ? 'artifact' : 'markdown_report',
        allowed_tools: Array.isArray(o.allowed_tools) ? o.allowed_tools.map((x) => String(x)) : [],
        steps: Array.isArray(o.steps) ? o.steps.map(normalizeStep) : [],
        prompt: str(o.prompt),
        config: asRecord(o.config),
        model_provider: str(o.model_provider),
        model_name: str(o.model_name),
        icon: str(o.icon),
        color: str(o.color),
    }
}

/** draft 的 JSON 视图投影（固定字段顺序）。 */
function draftToJson(d: SkillDraft) {
    return {
        name: d.name,
        slug: d.slug,
        description: d.description,
        category: d.category,
        target_type: d.target_type,
        execution_mode: d.execution_mode,
        output_format: d.output_format,
        allowed_tools: d.allowed_tools,
        steps: d.steps,
        prompt: d.prompt,
        config: d.config,
        model_provider: d.model_provider,
        model_name: d.model_name,
        icon: d.icon,
        color: d.color,
    }
}

const stringList = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x)) : [])

// ---------- 主组件 ----------

export interface SkillEditorProps {
    /** 待编辑技能；null 表示新建。 */
    skill: Skill | null
    availableTools: ToolInfo[]
    onSave: () => void
    onCancel: () => void
    /** 只读模式：所有字段照常展示但不可编辑（用于内置技能）。 */
    readOnly?: boolean
    /** 操作区注入的额外内容（如内置技能的「复制到项目」按钮）。 */
    footerExtra?: React.ReactNode
}

type ViewMode = 'form' | 'json' | 'md'

export function SkillEditor({ skill, availableTools, onSave, onCancel, readOnly = false, footerExtra }: SkillEditorProps) {
    const { t } = useI18n()
    const isNew = !skill

    const [draft, setDraft] = useState<SkillDraft>(() => skillToDraft(skill))
    const [view, setView] = useState<ViewMode>('form')
    const [jsonText, setJsonText] = useState('')
    const [jsonError, setJsonError] = useState<string | null>(null)
    const [mdText, setMdText] = useState('')

    const patch = (p: Partial<SkillDraft>) => setDraft((d) => ({ ...d, ...p }))

    const createMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) =>
            api.agent.createSkill(data as Parameters<typeof api.agent.createSkill>[0]),
        onSuccess: () => { toast.success(t('agent.deckSaved')); onSave() },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })
    const updateMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => api.agent.updateSkill(skill!.id, data),
        onSuccess: () => { toast.success(t('agent.deckSaved')); onSave() },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const mdDisabled = draft.execution_mode !== 'freeform'

    const switchView = (next: ViewMode) => {
        if (next === view) return
        // 离开 JSON 视图前必须语法正确，避免脏状态（只读模式不会产生错误）。
        if (view === 'json' && jsonError) {
            toast.error('JSON 存在语法错误，请先修正')
            return
        }
        if (next === 'json') {
            setJsonText(JSON.stringify(draftToJson(draft), null, 2))
            setJsonError(null)
        } else if (next === 'md') {
            if (mdDisabled) {
                toast.error('SKILL.md 视图仅适用于自主式（freeform）技能')
                return
            }
            setMdText(skillToMarkdown({
                name: draft.name, description: draft.description,
                allowed_tools: draft.allowed_tools, category: draft.category,
                icon: draft.icon, color: draft.color, prompt: draft.prompt,
            }))
        }
        setView(next)
    }

    const onJsonChange = (text: string | undefined) => {
        const v = text ?? ''
        setJsonText(v)
        try {
            setDraft((d) => normalizeJson(JSON.parse(v) as unknown, d))
            setJsonError(null)
        } catch (e) {
            setJsonError(e instanceof Error ? e.message : '非法 JSON')
        }
    }

    const onMdChange = (text: string | undefined) => {
        const v = text ?? ''
        setMdText(v)
        const f = markdownToSkill(v)
        setDraft((d) => ({
            ...d,
            name: f.name,
            description: f.description,
            allowed_tools: f.allowed_tools,
            category: f.category || d.category,
            icon: f.icon,
            color: f.color,
            prompt: f.prompt,
            execution_mode: 'freeform',
        }))
    }

    const handleSave = () => {
        if (view === 'json' && jsonError) {
            toast.error('JSON 存在语法错误，请先修正')
            return
        }
        if (!draft.name.trim()) {
            toast.error('技能名称不能为空')
            return
        }
        const payload: Record<string, unknown> = {
            name: draft.name,
            description: draft.description,
            category: draft.category || 'custom',
            target_type: draft.target_type,
            execution_mode: draft.execution_mode,
            output_format: draft.output_format,
            allowed_tools: draft.allowed_tools,
            steps: draft.steps,
            prompt: draft.prompt,
            config: draft.config,
            model_provider: draft.model_provider,
            model_name: draft.model_name,
            icon: draft.icon,
            color: draft.color,
        }
        if (isNew) {
            payload.slug = draft.slug // 新建可带 slug，留空则后端按 name 生成
            createMutation.mutate(payload)
        } else {
            updateMutation.mutate(payload) // 更新不传 slug（稳定标识）
        }
    }

    const tabs: { key: ViewMode; label: string; icon: typeof LayoutList; disabled?: boolean }[] = [
        { key: 'form', label: '表单', icon: LayoutList },
        { key: 'json', label: 'JSON', icon: Code2 },
        { key: 'md', label: 'SKILL.md', icon: FileText, disabled: mdDisabled },
    ]

    const title = isNew ? t('agent.createDeck') : readOnly ? '查看技能' : t('agent.editDeck')

    return (
        <Card className="border-primary/30">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-base">{title}</CardTitle>
                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onCancel}>
                    <X className="h-4 w-4" />
                </Button>
            </CardHeader>
            <CardContent className="space-y-4">
                {/* 视图切换 */}
                <div className="inline-flex items-center gap-1 rounded-md bg-muted p-1">
                    {tabs.map((tab) => {
                        const Icon = tab.icon
                        const active = view === tab.key
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                disabled={tab.disabled}
                                onClick={() => switchView(tab.key)}
                                title={tab.disabled ? 'SKILL.md 视图仅适用于自主式技能' : undefined}
                                className={cn(
                                    'inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-sm font-medium transition-all',
                                    active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                                    tab.disabled && 'cursor-not-allowed opacity-40 hover:text-muted-foreground',
                                )}
                            >
                                <Icon className="h-3.5 w-3.5" /> {tab.label}
                            </button>
                        )
                    })}
                </div>

                {/* 表单视图 */}
                {view === 'form' && (
                    <SkillForm draft={draft} patch={patch} availableTools={availableTools}
                        isNew={isNew} readOnly={readOnly} t={t} />
                )}

                {/* JSON 视图 */}
                {view === 'json' && (
                    <div className="space-y-2">
                        <p className="text-xs text-muted-foreground">
                            {readOnly
                                ? 'JSON 视图是技能配置的完整投影（只读）。'
                                : 'JSON 视图是技能配置的完整投影，编辑后切回表单即生效。'}
                        </p>
                        <div className="overflow-hidden rounded-md border border-border">
                            <MonacoEditor
                                height="340px"
                                language="json"
                                theme="vs"
                                value={jsonText}
                                onChange={onJsonChange}
                                options={{ minimap: { enabled: false }, fontSize: 13, scrollBeyondLastLine: false, tabSize: 2, readOnly }}
                            />
                        </div>
                        {jsonError && (
                            <p className="text-xs text-destructive">JSON 语法错误：{jsonError}</p>
                        )}
                    </div>
                )}

                {/* SKILL.md 视图 */}
                {view === 'md' && (
                    <div className="space-y-2">
                        <p className="text-xs text-muted-foreground">
                            SKILL.md：YAML frontmatter（name / description / allowed_tools / category /
                            icon / color）+ markdown 正文（系统提示词）。仅覆盖自主式技能相关字段。
                        </p>
                        <div className="overflow-hidden rounded-md border border-border">
                            <MonacoEditor
                                height="340px"
                                language="markdown"
                                theme="vs"
                                value={mdText}
                                onChange={onMdChange}
                                options={{ minimap: { enabled: false }, fontSize: 13, wordWrap: 'on', scrollBeyondLastLine: false, readOnly }}
                            />
                        </div>
                    </div>
                )}

                {/* 操作区 */}
                <div className="flex items-center justify-end gap-2 pt-2">
                    {footerExtra}
                    {readOnly ? (
                        <Button variant="outline" onClick={onCancel}>关闭</Button>
                    ) : (
                        <>
                            <Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
                            <Button onClick={handleSave} isLoading={createMutation.isPending || updateMutation.isPending}>
                                {isNew ? t('agent.createDeck') : t('agent.editDeck')}
                            </Button>
                        </>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}

// ---------- 表单视图 ----------

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <label className="text-xs font-medium text-muted-foreground">{label}</label>
            <div className="mt-1">{children}</div>
        </div>
    )
}

const inputCls = 'w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:bg-muted/50 disabled:text-muted-foreground'

function SkillForm({ draft, patch, availableTools, isNew, readOnly, t }: {
    draft: SkillDraft
    patch: (p: Partial<SkillDraft>) => void
    availableTools: ToolInfo[]
    isNew: boolean
    readOnly: boolean
    t: (key: string) => string
}) {
    const addStep = () => patch({
        steps: [...draft.steps, {
            tool_name: availableTools[0]?.name || '',
            description: '',
            args_template: '{"project_id":"{{project_id}}"}',
        }],
    })
    const removeStep = (i: number) => patch({ steps: draft.steps.filter((_, j) => j !== i) })
    const moveStep = (i: number, dir: -1 | 1) => {
        const ni = i + dir
        if (ni < 0 || ni >= draft.steps.length) return
        const next = [...draft.steps]
        const [m] = next.splice(i, 1)
        next.splice(ni, 0, m)
        patch({ steps: next })
    }
    const updateStep = (i: number, field: keyof StrategyStep, value: string) => {
        const next = [...draft.steps]
        next[i] = { ...next[i], [field]: value }
        patch({ steps: next })
    }

    const outputShape = stringList(draft.config.output_shape)
    const setOutputShape = (v: string[]) => patch({ config: { ...draft.config, output_shape: v } })
    const coverId = getConfiguredSkillCoverId(draft.config)
    const activeCover = (coverId && getSkillCoverById(coverId)) || getDefaultSkillCover(draft)
    const setCover = (nextCoverId: string) => {
        const nextConfig = { ...draft.config }
        if (nextCoverId) {
            nextConfig.cover = nextCoverId
        } else {
            delete nextConfig.cover
        }
        patch({ config: nextConfig })
    }

    return (
        <div className="space-y-4">
            {/* 基本信息 */}
            <div className="grid gap-3 sm:grid-cols-2">
                <Labeled label="名称">
                    <input value={draft.name} disabled={readOnly}
                        onChange={(e) => patch({ name: e.target.value })} className={inputCls} />
                </Labeled>
                <Labeled label={isNew ? '标识 slug（留空自动生成）' : '标识 slug（不可修改）'}>
                    <input value={draft.slug} disabled={readOnly || !isNew}
                        onChange={(e) => patch({ slug: e.target.value })} className={inputCls} />
                </Labeled>
            </div>

            <Labeled label="描述">
                <Textarea value={draft.description} disabled={readOnly}
                    onChange={(e) => patch({ description: e.target.value })} className="min-h-[60px]" />
            </Labeled>

            <div className="grid gap-3 sm:grid-cols-3">
                <Labeled label="分类">
                    <select value={draft.category} disabled={readOnly}
                        onChange={(e) => patch({ category: e.target.value })} className={inputCls}>
                        <option value="analysis">分析</option>
                        <option value="generation">生成</option>
                        <option value="exploration">探索</option>
                        <option value="custom">自定义</option>
                    </select>
                </Labeled>
                <Labeled label="作用对象">
                    <select value={draft.target_type} disabled={readOnly}
                        onChange={(e) => patch({ target_type: e.target.value })} className={inputCls}>
                        <option value="codeset">代码集</option>
                        <option value="document">文档</option>
                    </select>
                </Labeled>
                <Labeled label={t('agent.executionMode')}>
                    <select value={draft.execution_mode} disabled={readOnly}
                        onChange={(e) => patch({ execution_mode: e.target.value })} className={inputCls}>
                        <option value="strategy">{t('agent.strategyMode')}</option>
                        <option value="freeform">{t('agent.freeformMode')}</option>
                    </select>
                </Labeled>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
                <Labeled label={t('agent.outputFormat')}>
                    <select value={draft.output_format} disabled={readOnly}
                        onChange={(e) => patch({ output_format: e.target.value })} className={inputCls}>
                        <option value="markdown_report">{t('agent.reportFormat')}</option>
                        <option value="artifact">{t('agent.artifactFormat')}</option>
                    </select>
                </Labeled>
                <Labeled label="模型提供商（留空用默认）">
                    <input value={draft.model_provider} disabled={readOnly}
                        onChange={(e) => patch({ model_provider: e.target.value })} className={inputCls} placeholder="如 deepseek" />
                </Labeled>
                <Labeled label="模型名称（留空用默认）">
                    <input value={draft.model_name} disabled={readOnly}
                        onChange={(e) => patch({ model_name: e.target.value })} className={inputCls} placeholder="如 deepseek-chat" />
                </Labeled>
            </div>

            {/* 步骤（strategy）/ 工具白名单（freeform） */}
            {draft.execution_mode === 'strategy' ? (
                <div>
                    <div className="mb-2 flex items-center justify-between">
                        <label className="text-xs font-medium text-muted-foreground">{t('agent.deckSteps')}</label>
                        {!readOnly && (
                            <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={addStep}>
                                <Plus className="h-3 w-3" /> {t('agent.addStep')}
                            </Button>
                        )}
                    </div>
                    <div className="space-y-2">
                        {draft.steps.map((step, i) => (
                            <div key={i} className="space-y-2 rounded-lg border border-border/60 p-3">
                                <div className="flex items-center gap-2">
                                    <span className="w-5 font-mono text-xs text-muted-foreground">#{i + 1}</span>
                                    <select value={step.tool_name} disabled={readOnly}
                                        onChange={(e) => updateStep(i, 'tool_name', e.target.value)}
                                        className="flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs disabled:bg-muted/50 disabled:text-muted-foreground">
                                        {availableTools.map((tool) => (
                                            <option key={tool.name} value={tool.name}>{tool.name}</option>
                                        ))}
                                        {availableTools.length === 0 && <option value={step.tool_name}>{step.tool_name}</option>}
                                    </select>
                                    {!readOnly && (
                                        <>
                                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => moveStep(i, -1)} disabled={i === 0}>
                                                <ChevronUp className="h-3 w-3" />
                                            </Button>
                                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => moveStep(i, 1)} disabled={i === draft.steps.length - 1}>
                                                <ChevronDown className="h-3 w-3" />
                                            </Button>
                                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive" onClick={() => removeStep(i)}>
                                                <Trash2 className="h-3 w-3" />
                                            </Button>
                                        </>
                                    )}
                                </div>
                                <input value={step.description} disabled={readOnly}
                                    onChange={(e) => updateStep(i, 'description', e.target.value)}
                                    placeholder="步骤说明…"
                                    className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs disabled:bg-muted/50 disabled:text-muted-foreground" />
                                <Textarea value={step.args_template} disabled={readOnly}
                                    onChange={(e) => updateStep(i, 'args_template', e.target.value)}
                                    placeholder='{"project_id":"{{project_id}}"}' className="min-h-[40px] font-mono text-xs" />
                            </div>
                        ))}
                        {draft.steps.length === 0 && <p className="text-xs text-muted-foreground">暂无步骤</p>}
                    </div>
                    {!readOnly && <p className="mt-2 text-[10px] text-muted-foreground">{t('agent.templateVariables')}</p>}
                </div>
            ) : (
                <ToolWhitelistField tools={draft.allowed_tools} available={availableTools}
                    readOnly={readOnly} onChange={(v) => patch({ allowed_tools: v })} />
            )}

            {/* 提示词 */}
            <Labeled label={draft.execution_mode === 'strategy' ? '合成提示词' : '系统提示词'}>
                <Textarea value={draft.prompt} disabled={readOnly}
                    onChange={(e) => patch({ prompt: e.target.value })}
                    className="min-h-[100px]" placeholder="给 agent 的指令…" />
            </Labeled>

            {/* 文档技能的输出结构 */}
            {draft.target_type === 'document' && (
                <OutputShapeField value={outputShape} readOnly={readOnly} onChange={setOutputShape} />
            )}

            {/* 外观 */}
            <div className="grid gap-3 sm:grid-cols-2">
                <Labeled label="图标（lucide 图标名）">
                    <input value={draft.icon} disabled={readOnly}
                        onChange={(e) => patch({ icon: e.target.value })} className={inputCls} placeholder="如 Building2" />
                </Labeled>
                <Labeled label="颜色（tailwind 色键）">
                    <input value={draft.color} disabled={readOnly}
                        onChange={(e) => patch({ color: e.target.value })} className={inputCls} placeholder="如 blue" />
                </Labeled>
            </div>

            <Labeled label="封面">
                <div className="space-y-2">
                    <div
                        className="flex h-20 items-start justify-between overflow-hidden rounded-lg border border-border/70 bg-slate-950 bg-cover bg-center p-3"
                        style={{ backgroundImage: `url(${activeCover.src})` }}
                    >
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-2 py-1 text-[11px] font-medium text-white shadow-sm backdrop-blur">
                            <ImageIcon className="h-3 w-3" />
                            {coverId ? activeCover.name : `自动匹配 · ${activeCover.name}`}
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <button
                            type="button"
                            disabled={readOnly}
                            onClick={() => setCover('')}
                            className={cn(
                                'flex h-14 items-center justify-center rounded-md border text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                                !coverId
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground',
                            )}
                        >
                            自动匹配
                        </button>
                        {SKILL_COVERS.map((cover) => (
                            <button
                                key={cover.id}
                                type="button"
                                disabled={readOnly}
                                onClick={() => setCover(cover.id)}
                                className={cn(
                                    'relative h-14 overflow-hidden rounded-md border bg-slate-950 bg-cover bg-center text-left transition-all disabled:cursor-not-allowed disabled:opacity-60',
                                    coverId === cover.id ? 'border-primary ring-2 ring-primary/30' : 'border-border hover:border-primary/50',
                                )}
                                style={{ backgroundImage: `url(${cover.src})` }}
                            >
                                <span className="absolute inset-x-0 bottom-0 truncate bg-black/45 px-2 py-1 text-[10px] font-medium text-white backdrop-blur">
                                    {cover.name}
                                </span>
                            </button>
                        ))}
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                        封面素材为仓库内置 SVG。选择「自动匹配」时，系统会按分类与 slug 稳定分配默认封面。
                    </p>
                </div>
            </Labeled>
        </div>
    )
}

function ToolWhitelistField({ tools, available, readOnly, onChange }: {
    tools: string[]
    available: ToolInfo[]
    readOnly: boolean
    onChange: (tools: string[]) => void
}) {
    const all = tools.includes('*')
    return (
        <div>
            <label className="text-xs font-medium text-muted-foreground">工具白名单</label>
            <label className="mt-1 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={all} disabled={readOnly}
                    onChange={(e) => onChange(e.target.checked ? ['*'] : [])} />
                允许全部工具
            </label>
            {!all && (
                <div className="mt-2 grid max-h-44 grid-cols-2 gap-1 overflow-y-auto rounded-md border border-border/60 p-2">
                    {available.map((tool) => {
                        const on = tools.includes(tool.name)
                        return (
                            <label key={tool.name} className="flex items-center gap-1.5 text-xs">
                                <input
                                    type="checkbox"
                                    checked={on}
                                    disabled={readOnly}
                                    onChange={(e) =>
                                        onChange(e.target.checked
                                            ? [...tools, tool.name]
                                            : tools.filter((x) => x !== tool.name))
                                    }
                                />
                                <span className="truncate font-mono">{tool.name}</span>
                            </label>
                        )
                    })}
                    {available.length === 0 && tools.length > 0 && tools.map((name) => (
                        <span key={name} className="truncate font-mono text-xs text-muted-foreground">{name}</span>
                    ))}
                    {available.length === 0 && tools.length === 0 && (
                        <p className="col-span-2 text-xs text-muted-foreground">工具清单未加载</p>
                    )}
                </div>
            )}
        </div>
    )
}

function OutputShapeField({ value, readOnly, onChange }: {
    value: string[]
    readOnly: boolean
    onChange: (v: string[]) => void
}) {
    return (
        <div>
            <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-medium text-muted-foreground">输出结构（output_shape）</label>
                {!readOnly && (
                    <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={() => onChange([...value, ''])}>
                        <Plus className="h-3 w-3" /> 添加章节
                    </Button>
                )}
            </div>
            <div className="space-y-1.5">
                {value.map((item, i) => (
                    <div key={i} className="flex items-center gap-2">
                        <input
                            value={item}
                            disabled={readOnly}
                            onChange={(e) => {
                                const next = [...value]
                                next[i] = e.target.value
                                onChange(next)
                            }}
                            className="flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs disabled:bg-muted/50 disabled:text-muted-foreground"
                            placeholder="预期输出章节…"
                        />
                        {!readOnly && (
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive"
                                onClick={() => onChange(value.filter((_, j) => j !== i))}>
                                <Trash2 className="h-3 w-3" />
                            </Button>
                        )}
                    </div>
                ))}
                {value.length === 0 && <p className="text-xs text-muted-foreground">暂无输出章节</p>}
            </div>
        </div>
    )
}
