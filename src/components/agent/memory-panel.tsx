'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api, AgentMemoryEntry } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { toast } from 'sonner'
import {
    Brain,
    Plus,
    Trash2,
    X,
    Loader2,
    Tag,
    Clock,
    Hash,
} from 'lucide-react'

interface MemoryPanelProps {
    projectId: string
}

const MEMORY_TYPES = [
    { value: 'project_insight', label: '项目洞察', color: 'bg-blue-100 text-blue-700' },
    { value: 'analysis_pattern', label: '分析模式', color: 'bg-green-100 text-green-700' },
    { value: 'entity_note', label: '实体备注', color: 'bg-orange-100 text-orange-700' },
]

export function MemoryPanel({ projectId }: MemoryPanelProps) {
    const queryClient = useQueryClient()
    const [showForm, setShowForm] = useState(false)
    const [formType, setFormType] = useState('project_insight')
    const [formTitle, setFormTitle] = useState('')
    const [formContent, setFormContent] = useState('')
    const [formTags, setFormTags] = useState('')

    const { data, isLoading } = useQuery({
        queryKey: ['agent-memories', projectId],
        queryFn: () => api.agent.listMemories(projectId),
    })

    const createMutation = useMutation({
        mutationFn: (data: { type: string; title: string; content: string; tags?: string[] }) =>
            api.agent.createMemory(projectId, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['agent-memories', projectId] })
            setShowForm(false)
            setFormTitle('')
            setFormContent('')
            setFormTags('')
            toast.success('记忆已保存')
        },
        onError: () => toast.error('保存失败'),
    })

    const deleteMutation = useMutation({
        mutationFn: (memoryId: string) => api.agent.deleteMemory(projectId, memoryId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['agent-memories', projectId] })
            toast.success('记忆已删除')
        },
        onError: () => toast.error('删除失败'),
    })

    const memories = data?.memories ?? []

    const handleSubmit = () => {
        if (!formTitle.trim() || !formContent.trim()) return
        const tags = formTags.split(',').map(t => t.trim()).filter(Boolean)
        createMutation.mutate({
            type: formType,
            title: formTitle.trim(),
            content: formContent.trim(),
            tags: tags.length > 0 ? tags : undefined,
        })
    }

    const typeInfo = (type: string) => MEMORY_TYPES.find(t => t.value === type) || { label: type, color: 'bg-gray-100 text-gray-700' }

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                        <Brain className="h-4 w-4 text-purple-500" />
                        Agent 记忆
                        <Badge variant="secondary" className="text-xs">{memories.length}</Badge>
                    </CardTitle>
                    <Button
                        variant={showForm ? 'ghost' : 'outline'}
                        size="sm"
                        onClick={() => setShowForm(!showForm)}
                    >
                        {showForm ? <X className="h-4 w-4" /> : <><Plus className="h-4 w-4 mr-1" /> 添加</>}
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="space-y-3">
                {/* Create form */}
                {showForm && (
                    <div className="rounded-lg border border-purple-200 bg-purple-50/30 p-3 space-y-2">
                        <div className="flex gap-2">
                            {MEMORY_TYPES.map(t => (
                                <button
                                    key={t.value}
                                    onClick={() => setFormType(t.value)}
                                    className={`text-xs px-2 py-1 rounded-full border transition-colors ${
                                        formType === t.value ? t.color + ' border-current font-medium' : 'bg-white border-gray-200 text-gray-500 hover:bg-gray-50'
                                    }`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>
                        <Input
                            placeholder="标题"
                            value={formTitle}
                            onChange={e => setFormTitle(e.target.value)}
                            className="text-sm"
                        />
                        <Textarea
                            placeholder="内容 — 记录分析发现、项目特征、常用模式等"
                            value={formContent}
                            onChange={e => setFormContent(e.target.value)}
                            rows={3}
                            className="text-sm"
                        />
                        <Input
                            placeholder="标签（逗号分隔，可选）"
                            value={formTags}
                            onChange={e => setFormTags(e.target.value)}
                            className="text-sm"
                        />
                        <div className="flex justify-end">
                            <Button size="sm" onClick={handleSubmit} disabled={createMutation.isPending || !formTitle.trim() || !formContent.trim()}>
                                {createMutation.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                                保存记忆
                            </Button>
                        </div>
                    </div>
                )}

                {/* Memory list */}
                {isLoading ? (
                    <div className="flex items-center justify-center py-6 text-muted-foreground">
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" /> 加载中...
                    </div>
                ) : memories.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground text-sm">
                        <Brain className="h-8 w-8 mx-auto mb-2 opacity-30" />
                        暂无记忆。Agent 在分析时会自动回忆相关记忆，你也可以手动添加。
                    </div>
                ) : (
                    <div className="space-y-2">
                        {memories.map(m => {
                            const ti = typeInfo(m.type ?? 'entity_note')
                            return (
                                <div key={m.id} className="group rounded-lg border bg-white p-3 hover:shadow-sm transition-shadow">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${ti.color}`}>{ti.label}</span>
                                                <span className="text-sm font-medium truncate">{m.title}</span>
                                            </div>
                                            <p className="text-xs text-muted-foreground line-clamp-2">{m.content}</p>
                                            <div className="flex items-center gap-3 mt-1.5 text-[10px] text-muted-foreground">
                                                {m.tags && m.tags.length > 0 && (
                                                    <span className="flex items-center gap-0.5">
                                                        <Tag className="h-3 w-3" />
                                                        {m.tags.join(', ')}
                                                    </span>
                                                )}
                                                <span className="flex items-center gap-0.5">
                                                    <Hash className="h-3 w-3" />
                                                    使用 {m.use_count} 次
                                                </span>
                                            </div>
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="opacity-0 group-hover:opacity-100 transition-opacity h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                                            onClick={() => deleteMutation.mutate(m.id)}
                                            disabled={deleteMutation.isPending}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
