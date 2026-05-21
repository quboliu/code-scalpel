'use client'

// 技能详情弹窗（task 202605202302-skills-card-detail-customize）。
// - 内置技能（visibility=system）：只读展示 + 「复制到项目并自定义」入口。
// - 自定义技能：只读展示 + 「编辑」入口（复用共享 SkillEditor）。

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, FolderInput, Pencil, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Skill } from '@/lib/api'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { SkillEditor, parseSteps, parseTools } from '@/components/skills/skill-editor'

const CATEGORY_LABELS: Record<string, string> = {
    analysis: '分析',
    generation: '生成',
    exploration: '探索',
    custom: '自定义',
}

const TARGET_LABELS: Record<string, string> = {
    codeset: '代码集',
    document: '文档',
}

export interface SkillDetailModalProps {
    /** 当前展示的技能；null 表示弹窗关闭。 */
    skill: Skill
    /** 该技能绑定项目的名称（若有 project_id）。 */
    projectName?: string
    onClose: () => void
}

type Mode = 'view' | 'edit' | 'copy'

/** 只读字段行。 */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            <div className="mt-1 text-sm text-foreground">{children}</div>
        </div>
    )
}

export function SkillDetailModal({ skill, projectName, onClose }: SkillDetailModalProps) {
    const queryClient = useQueryClient()
    const [mode, setMode] = useState<Mode>('view')
    const isSystem = skill.visibility === 'system'

    // 编辑态需要工具清单；仅在进入编辑态时才真正发起请求。
    const { data: toolsData } = useQuery({
        queryKey: ['agent-tools'],
        queryFn: () => api.agent.listTools(),
        enabled: mode === 'edit',
    })
    const availableTools = toolsData?.tools || []

    // 复制态需要用户的代码集项目清单。
    const { data: projectsData } = useQuery({
        queryKey: ['projects', 'for-skill-copy'],
        queryFn: () => api.projects.list({ page_size: 100 }),
        enabled: mode === 'copy',
    })
    const projects = projectsData?.projects || []

    const [copyName, setCopyName] = useState(`${skill.name} (副本)`)
    const [copyProjectId, setCopyProjectId] = useState('')

    const copyMutation = useMutation({
        mutationFn: () =>
            api.agent.copySkill(skill.id, { name: copyName.trim(), project_id: copyProjectId }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['skills'] })
            toast.success('已复制到项目，可在列表中编辑该副本')
            onClose()
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : '复制失败'),
    })

    const steps = parseSteps(skill)
    const tools = parseTools(skill)

    return (
        // 编辑/复制态屏蔽遮罩与 Esc 关闭，避免误操作丢失未保存输入；
        // 此时也隐藏右上角 X，用户须经组件内「取消 / 返回」退回只读态再关闭。
        <Dialog open onOpenChange={(o) => { if (!o && mode === 'view') onClose() }}>
            <DialogContent
                showCloseButton={mode === 'view'}
                className="max-w-2xl max-h-[85vh] overflow-y-auto"
            >
                {/* ---------- 编辑态：复用共享 SkillEditor ---------- */}
                {mode === 'edit' ? (
                    <SkillEditor
                        skill={skill}
                        availableTools={availableTools}
                        onSave={() => {
                            queryClient.invalidateQueries({ queryKey: ['skills'] })
                            onClose()
                        }}
                        onCancel={() => setMode('view')}
                    />
                ) : mode === 'copy' ? (
                    /* ---------- 复制态：选择目标项目 ---------- */
                    <div className="space-y-4">
                        <div>
                            <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                                <FolderInput className="h-5 w-5" /> 复制到项目并自定义
                            </h2>
                            <p className="mt-1 text-xs text-muted-foreground">
                                将内置技能「{skill.name}」复制一份到所选代码集项目，复制出的副本可自由编辑。
                            </p>
                        </div>
                        <div>
                            <label className="text-xs font-medium text-muted-foreground">副本名称</label>
                            <input
                                value={copyName}
                                onChange={(e) => setCopyName(e.target.value)}
                                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-xs font-medium text-muted-foreground">目标代码集项目</label>
                            <select
                                value={copyProjectId}
                                onChange={(e) => setCopyProjectId(e.target.value)}
                                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                            >
                                <option value="">请选择项目…</option>
                                {projects.map((p) => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                            </select>
                            {projects.length === 0 && (
                                <p className="mt-1 text-[11px] text-muted-foreground">
                                    暂无代码集项目，请先在「代码集」中创建项目。
                                </p>
                            )}
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="outline" onClick={() => setMode('view')}>返回</Button>
                            <Button
                                onClick={() => copyMutation.mutate()}
                                disabled={!copyName.trim() || !copyProjectId}
                                isLoading={copyMutation.isPending}
                            >
                                确认复制
                            </Button>
                        </div>
                    </div>
                ) : (
                    /* ---------- 只读态 ---------- */
                    <div className="space-y-4">
                        {/* 标题区 */}
                        <div className="pr-8">
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="outline" className="text-[10px]">
                                    {CATEGORY_LABELS[skill.category] || skill.category}
                                </Badge>
                                <Badge variant="outline" className="text-[10px]">
                                    {skill.execution_mode === 'freeform' ? '自主式' : '流程式'}
                                </Badge>
                                {isSystem ? (
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                                        <Sparkles className="h-2.5 w-2.5" /> 内置（只读）
                                    </span>
                                ) : (
                                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                        自定义
                                    </span>
                                )}
                            </div>
                            <h2 className="mt-2 text-lg font-semibold text-foreground">{skill.name}</h2>
                            {skill.description && (
                                <p className="mt-1 text-sm text-muted-foreground">{skill.description}</p>
                            )}
                        </div>

                        {/* 元信息 */}
                        <div className="grid grid-cols-2 gap-4 rounded-lg border border-border/60 bg-muted/30 p-3 sm:grid-cols-3">
                            <Field label="作用对象">{TARGET_LABELS[skill.target_type] || skill.target_type}</Field>
                            <Field label="输出格式">{skill.output_format === 'artifact' ? '制品输出' : '报告输出'}</Field>
                            <Field label="标识 slug"><span className="font-mono text-xs">{skill.slug}</span></Field>
                            {(skill.model_provider || skill.model_name) && (
                                <Field label="模型">
                                    {[skill.model_provider, skill.model_name].filter(Boolean).join(' / ')}
                                </Field>
                            )}
                            {projectName && <Field label="所属项目">{projectName}</Field>}
                        </div>

                        {/* 步骤 / 工具 */}
                        {skill.execution_mode === 'strategy' ? (
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                    执行步骤（{steps.length}）
                                </p>
                                <ol className="mt-2 space-y-1.5">
                                    {steps.length === 0 && (
                                        <li className="text-sm text-muted-foreground">（无步骤）</li>
                                    )}
                                    {steps.map((s, i) => (
                                        <li key={i} className="rounded-md border border-border/60 px-3 py-2 text-sm">
                                            <span className="mr-2 font-mono text-xs text-muted-foreground">#{i + 1}</span>
                                            <span className="font-medium">{s.tool_name}</span>
                                            {s.description && (
                                                <span className="ml-2 text-muted-foreground">{s.description}</span>
                                            )}
                                        </li>
                                    ))}
                                </ol>
                            </div>
                        ) : (
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                    工具白名单
                                </p>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {tools.length === 0 || tools.includes('*') ? (
                                        <Badge variant="outline" className="text-[10px]">全部工具</Badge>
                                    ) : (
                                        tools.map((tname) => (
                                            <Badge key={tname} variant="outline" className="text-[10px] font-mono">
                                                {tname}
                                            </Badge>
                                        ))
                                    )}
                                </div>
                            </div>
                        )}

                        {/* 提示词 */}
                        {skill.prompt && (
                            <div>
                                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                    提示词
                                </p>
                                <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-md border border-border/60 bg-muted/30 p-3 text-xs leading-relaxed text-foreground">
                                    {skill.prompt}
                                </pre>
                            </div>
                        )}

                        {/* 操作区 */}
                        <div className="flex justify-end gap-2 border-t border-border/40 pt-3">
                            <Button variant="outline" onClick={onClose}>关闭</Button>
                            {isSystem ? (
                                <Button className="gap-1.5" onClick={() => setMode('copy')}>
                                    <Copy className="h-4 w-4" /> 复制到项目并自定义
                                </Button>
                            ) : (
                                <Button className="gap-1.5" onClick={() => setMode('edit')}>
                                    <Pencil className="h-4 w-4" /> 编辑
                                </Button>
                            )}
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
}
