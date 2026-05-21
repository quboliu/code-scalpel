'use client'

// 技能详情弹窗（task 202605202302 / 202605210011 / 202605210040）。
// 点开技能即进入 SkillEditor 三视图界面：
// - 内置技能（visibility=system）：只读展示全部字段 + 「复制到项目并自定义」入口。
// - 自定义技能：可编辑。
// 复制态用于选择目标代码集项目。

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, FolderInput } from 'lucide-react'
import { toast } from 'sonner'
import { api, type Skill } from '@/lib/api'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { SkillEditor } from '@/components/skills/skill-editor'

export interface SkillDetailModalProps {
    /** 当前展示的技能。 */
    skill: Skill
    /** 该技能绑定项目的名称（若有 project_id）。 */
    projectName?: string
    onClose: () => void
}

type Mode = 'main' | 'copy'

export function SkillDetailModal({ skill, projectName, onClose }: SkillDetailModalProps) {
    const queryClient = useQueryClient()
    const [mode, setMode] = useState<Mode>('main')
    const isSystem = skill.visibility === 'system'

    // 技能编辑器需要工具清单（步骤工具选择 / 工具白名单）。
    const { data: toolsData } = useQuery({
        queryKey: ['agent-tools'],
        queryFn: () => api.agent.listTools(),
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

    return (
        // 只读（内置）技能允许遮罩/Esc 关闭；可编辑与复制态须经组件内按钮退出，
        // 避免误操作丢失未保存输入。SkillEditor 自带头部关闭按钮，故 Dialog 不再重复显示。
        <Dialog open onOpenChange={(o) => { if (!o && mode === 'main' && isSystem) onClose() }}>
            <DialogContent showCloseButton={false} className="max-w-2xl max-h-[85vh] overflow-y-auto">
                {mode === 'main' ? (
                    <div className="space-y-3">
                        {projectName && (
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                                <FolderInput className="h-3 w-3" /> 所属项目：{projectName}
                            </p>
                        )}
                        <SkillEditor
                            skill={skill}
                            availableTools={availableTools}
                            readOnly={isSystem}
                            footerExtra={isSystem ? (
                                <Button className="gap-1.5" onClick={() => setMode('copy')}>
                                    <Copy className="h-4 w-4" /> 复制到项目并自定义
                                </Button>
                            ) : undefined}
                            onSave={() => {
                                queryClient.invalidateQueries({ queryKey: ['skills'] })
                                onClose()
                            }}
                            onCancel={onClose}
                        />
                    </div>
                ) : (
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
                            <Button variant="outline" onClick={() => setMode('main')}>返回</Button>
                            <Button
                                onClick={() => copyMutation.mutate()}
                                disabled={!copyName.trim() || !copyProjectId}
                                isLoading={copyMutation.isPending}
                            >
                                确认复制
                            </Button>
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    )
}
