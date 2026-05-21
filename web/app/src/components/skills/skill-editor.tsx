'use client'

// 共享技能编辑器组件。
// 抽取自 codesets/[id]/agent/decks 页面原本内联的 DeckEditor，使「项目工作台」与
// 「/skills 详情弹窗」复用同一套编辑逻辑（task 202605202302-skills-card-detail-customize）。

import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Skill, type StrategyStep, type ToolInfo } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'

/** 解析技能的 steps JSON 字段为 StrategyStep[]。 */
export function parseSteps(skill: Skill): StrategyStep[] {
    try { return JSON.parse(skill.steps || '[]') } catch { return [] }
}

/** 解析技能的 allowed_tools JSON 字段为字符串数组。 */
export function parseTools(skill: Skill): string[] {
    try { return JSON.parse(skill.allowed_tools || '[]') } catch { return [] }
}

export interface SkillEditorProps {
    /** 待编辑技能；null 表示新建。 */
    skill: Skill | null
    availableTools: ToolInfo[]
    onSave: () => void
    onCancel: () => void
}

/**
 * SkillEditor 编辑技能的可变字段（名称、描述、执行模式、输出格式、步骤、合成提示）。
 * 不负责权限判断——调用方需保证只对可编辑技能（visibility !== 'system'）渲染本组件。
 */
export function SkillEditor({ skill, availableTools, onSave, onCancel }: SkillEditorProps) {
    const { t } = useI18n()
    const isNew = !skill
    const [name, setName] = useState(skill?.name || '')
    const [description, setDescription] = useState(skill?.description || '')
    const [executionMode, setExecutionMode] = useState<string>(skill?.execution_mode || 'strategy')
    const [outputFormat, setOutputFormat] = useState<string>(skill?.output_format || 'markdown_report')
    const [synthesisPrompt, setSynthesisPrompt] = useState(skill?.prompt || '')
    const [steps, setSteps] = useState<StrategyStep[]>(skill ? parseSteps(skill) : [])
    const [allowedTools, setAllowedTools] = useState<string[]>(skill ? parseTools(skill) : ['*'])

    const createMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => api.agent.createSkill(data as Parameters<typeof api.agent.createSkill>[0]),
        onSuccess: () => { toast.success(t('agent.deckSaved')); onSave() },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const updateMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => api.agent.updateSkill(skill!.id, data),
        onSuccess: () => { toast.success(t('agent.deckSaved')); onSave() },
        onError: (e) => toast.error(e instanceof Error ? e.message : 'Failed'),
    })

    const handleSave = () => {
        const data: Record<string, unknown> = {
            name,
            description,
            execution_mode: executionMode,
            output_format: outputFormat,
            prompt: synthesisPrompt,
            steps,
            allowed_tools: allowedTools,
        }
        if (isNew) {
            createMutation.mutate(data)
        } else {
            updateMutation.mutate(data)
        }
    }

    const addStep = () => {
        setSteps([...steps, { tool_name: availableTools[0]?.name || '', description: '', args_template: '{"project_id":"{{project_id}}"}' }])
    }

    const removeStep = (index: number) => {
        setSteps(steps.filter((_, i) => i !== index))
    }

    const moveStep = (index: number, direction: -1 | 1) => {
        const newIndex = index + direction
        if (newIndex < 0 || newIndex >= steps.length) return
        const updated = [...steps]
        const [moved] = updated.splice(index, 1)
        updated.splice(newIndex, 0, moved)
        setSteps(updated)
    }

    const updateStep = (index: number, field: keyof StrategyStep, value: string) => {
        const updated = [...steps]
        updated[index] = { ...updated[index], [field]: value }
        setSteps(updated)
    }

    return (
        <Card className="border-primary/30">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-base">{isNew ? t('agent.createDeck') : t('agent.editDeck')}</CardTitle>
                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={onCancel}>
                    <X className="h-4 w-4" />
                </Button>
            </CardHeader>
            <CardContent className="space-y-4">
                {/* Basic Info */}
                <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                        <label className="text-xs font-medium text-muted-foreground">{t('agent.deckName')}</label>
                        <input value={name} onChange={e => setName(e.target.value)}
                            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm" />
                    </div>
                    <div>
                        <label className="text-xs font-medium text-muted-foreground">{t('agent.executionMode')}</label>
                        <select value={executionMode} onChange={e => setExecutionMode(e.target.value)}
                            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm">
                            <option value="strategy">{t('agent.strategyMode')}</option>
                            <option value="freeform">{t('agent.freeformMode')}</option>
                        </select>
                    </div>
                </div>

                <div>
                    <label className="text-xs font-medium text-muted-foreground">{t('agent.deckDescription')}</label>
                    <Textarea value={description} onChange={e => setDescription(e.target.value)}
                        className="mt-1 min-h-[60px]" />
                </div>

                {/* Output Format */}
                <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                        <label className="text-xs font-medium text-muted-foreground">{t('agent.outputFormat')}</label>
                        <select value={outputFormat} onChange={e => setOutputFormat(e.target.value)}
                            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm">
                            <option value="markdown_report">{t('agent.reportFormat')}</option>
                            <option value="artifact">{t('agent.artifactFormat')}</option>
                        </select>
                    </div>
                </div>

                {/* Steps (Strategy Mode) */}
                {executionMode === 'strategy' && (
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-medium text-muted-foreground">{t('agent.deckSteps')}</label>
                            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={addStep}>
                                <Plus className="h-3 w-3" /> {t('agent.addStep')}
                            </Button>
                        </div>
                        <div className="space-y-2">
                            {steps.map((step, i) => (
                                <div key={i} className="rounded-lg border border-border/60 p-3 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-muted-foreground font-mono w-5">#{i + 1}</span>
                                        <select value={step.tool_name}
                                            onChange={e => updateStep(i, 'tool_name', e.target.value)}
                                            className="flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs">
                                            {availableTools.map(tool => (
                                                <option key={tool.name} value={tool.name}>{tool.name}</option>
                                            ))}
                                        </select>
                                        <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => moveStep(i, -1)} disabled={i === 0}>
                                            <ChevronUp className="h-3 w-3" />
                                        </Button>
                                        <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => moveStep(i, 1)} disabled={i === steps.length - 1}>
                                            <ChevronDown className="h-3 w-3" />
                                        </Button>
                                        <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive" onClick={() => removeStep(i)}>
                                            <Trash2 className="h-3 w-3" />
                                        </Button>
                                    </div>
                                    <input value={step.description} onChange={e => updateStep(i, 'description', e.target.value)}
                                        placeholder="Step description..."
                                        className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs" />
                                    <Textarea value={step.args_template} onChange={e => updateStep(i, 'args_template', e.target.value)}
                                        placeholder='{"project_id":"{{project_id}}"}'
                                        className="min-h-[40px] font-mono text-xs" />
                                </div>
                            ))}
                        </div>
                        <p className="mt-2 text-[10px] text-muted-foreground">{t('agent.templateVariables')}</p>
                    </div>
                )}

                {/* Synthesis Prompt */}
                <div>
                    <label className="text-xs font-medium text-muted-foreground">{t('agent.deckSynthesis')}</label>
                    <Textarea value={synthesisPrompt} onChange={e => setSynthesisPrompt(e.target.value)}
                        className="mt-1 min-h-[80px]" placeholder="Instructions for the final synthesis step..." />
                </div>

                {/* Actions */}
                <div className="flex justify-end gap-2 pt-2">
                    <Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
                    <Button onClick={handleSave} disabled={!name.trim()}
                        isLoading={createMutation.isPending || updateMutation.isPending}>
                        {isNew ? t('agent.createDeck') : t('agent.editDeck')}
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}
