'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { DiagramParadigmDistillRail, type DistillState } from './DiagramParadigmDistillRail'
import { DiagramParadigmWorkbenchHeader } from './DiagramParadigmWorkbenchHeader'
import { DiagramParadigmWorkbenchSkeleton } from './DiagramParadigmWorkbenchSkeleton'
import { createEmptyDiagramParadigmMarkdown, sortVersions } from './diagramParadigmUtils'

export function DiagramParadigmWorkbench({
    paradigmId,
    onBack,
    onOpenWorkbench,
}: {
    paradigmId: string | null
    onBack: () => void
    onOpenWorkbench: (paradigmId: string | null) => void
}) {
    const queryClient = useQueryClient()
    const initialized = useRef(false)

    // 基础状态
    const [name, setName] = useState('')
    const [engine, setEngine] = useState<string>('mermaid')
    const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null)
    const [draftMarkdown, setDraftMarkdown] = useState(() => createEmptyDiagramParadigmMarkdown())
    const [baselineMarkdown, setBaselineMarkdown] = useState(() => createEmptyDiagramParadigmMarkdown())
    const [railOpen, setRailOpen] = useState(true)
    const [setDefaultOnSave, setSetDefaultOnSave] = useState(true)

    // 蒸馏状态
    const [distillEngine, setDistillEngine] = useState<string>('mermaid')
    const [distillGoal, setDistillGoal] = useState('')
    const [distillSourceIds, setDistillSourceIds] = useState<string[]>([])
    const [distillState, setDistillState] = useState<DistillState>({ phase: 'idle' })
    const [distillMessages, setDistillMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([])

    // 来源错误
    const [sourceEngineError, setSourceEngineError] = useState<string | null>(null)

    const isNew = !paradigmId

    // 查询
    const paradigmsQuery = useQuery({
        queryKey: ['diagram-paradigms'],
        queryFn: () => api.diagramParadigms.list(),
    })
    const detailQuery = useQuery({
        enabled: Boolean(paradigmId),
        queryKey: ['diagram-paradigm', paradigmId],
        queryFn: () => api.diagramParadigms.get(paradigmId!),
    })

    const versions = useMemo(
        () => sortVersions(detailQuery.data?.versions ?? []),
        [detailQuery.data?.versions],
    )
    const template = detailQuery.data?.template ?? null
    const dirty = isNew
        ? Boolean(name.trim()) || draftMarkdown !== baselineMarkdown
        : draftMarkdown !== baselineMarkdown
    const title = name.trim() || template?.name || '未命名图范式'
    const effectiveEngine = isNew ? engine : (template?.engine ?? engine)

    useEffect(() => {
        if (initialized.current) return
        if (!paradigmId) {
            setName('')
            setEngine('mermaid')
            const empty = createEmptyDiagramParadigmMarkdown()
            setDraftMarkdown(empty)
            setBaselineMarkdown(empty)
            setSelectedVersionId(null)
            initialized.current = true
            return
        }
        if (!detailQuery.data) return
        const defaultVersion =
            versions.find((v) => v.id === detailQuery.data!.template.default_version_id) ??
            versions[0] ??
            null
        const markdown = defaultVersion?.body_markdown ?? createEmptyDiagramParadigmMarkdown()
        setName(detailQuery.data.template.name)
        setEngine(detailQuery.data.template.engine)
        setDistillEngine(detailQuery.data.template.engine)
        setDraftMarkdown(markdown)
        setBaselineMarkdown(markdown)
        setSelectedVersionId(defaultVersion?.id ?? null)
        initialized.current = true
    }, [detailQuery.data, paradigmId, versions])

    const refresh = async (id?: string | null) => {
        await queryClient.invalidateQueries({ queryKey: ['diagram-paradigms'] })
        if (id) await queryClient.invalidateQueries({ queryKey: ['diagram-paradigm', id] })
    }

    const saveMutation = useMutation({
        mutationFn: async () => {
            const trimmedName = title.trim()
            if (!trimmedName) throw new Error('请先填写图范式名称')
            if (isNew) {
                return api.diagramParadigms.create({
                    name: trimmedName,
                    engine,
                    body_markdown: draftMarkdown,
                })
            }
            return api.diagramParadigms.createVersion(paradigmId!, {
                body_markdown: draftMarkdown,
                set_default: setDefaultOnSave,
            })
        },
        onSuccess: async (detail) => {
            const nextVersion = sortVersions(detail.versions)[0] ?? null
            const nextMarkdown = nextVersion?.body_markdown ?? createEmptyDiagramParadigmMarkdown()
            setName(detail.template.name)
            setDraftMarkdown(nextMarkdown)
            setBaselineMarkdown(nextMarkdown)
            setSelectedVersionId(nextVersion?.id ?? null)
            setDistillState({ phase: 'idle' })
            await refresh(detail.template.id)
            toast.success(paradigmId ? '新版本已保存' : '图范式已创建')
            if (isNew) onOpenWorkbench(detail.template.id)
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : '保存图范式失败'),
    })

    const setDefaultMutation = useMutation({
        mutationFn: (versionId: string) => {
            if (!paradigmId) throw new Error('新图范式尚未落库')
            return api.diagramParadigms.setDefaultVersion(paradigmId, versionId)
        },
        onSuccess: async () => {
            await refresh(paradigmId)
            toast.success('默认版本已更新')
        },
        onError: (err) => toast.error(err instanceof Error ? err.message : '设置默认版本失败'),
    })

    const distillMutation = useMutation({
        mutationFn: () => {
            if (distillSourceIds.length === 0) throw new Error('请先选择蒸馏源图')
            return api.diagramParadigms.distill({
                engine: distillEngine,
                source_diagram_ids: distillSourceIds,
                ...(paradigmId ? { target_template_id: paradigmId } : {}),
                ...(distillGoal.trim() ? { goal: distillGoal.trim() } : {}),
                ...(name.trim() ? { name: name.trim() } : {}),
            })
        },
        onSuccess: (data) => {
            const userMsg = `蒸馏（${distillEngine}，${distillSourceIds.length} 张图${distillGoal.trim() ? `，目标：${distillGoal.trim()}` : ''}）`
            setDistillMessages((prev) => [
                ...prev,
                { role: 'user', content: userMsg },
                { role: 'assistant', content: data.notice || '已生成候选图范式。' },
            ])
            setDistillState({ phase: 'review', candidateMarkdown: data.candidate_markdown, notice: data.notice })
        },
        onError: (err) => {
            const msg = err instanceof Error ? err.message : '蒸馏失败'
            setDistillMessages((prev) => [
                ...prev,
                { role: 'assistant', content: `蒸馏失败：${msg}` },
            ])
            setDistillState({ phase: 'idle' })
        },
    })

    const acceptCandidate = () => {
        if (distillState.phase !== 'review') return
        setDraftMarkdown(distillState.candidateMarkdown)
        setDistillState({ phase: 'idle' })
    }

    const discardCandidate = () => setDistillState({ phase: 'idle' })

    const confirmDiscard = () => !dirty || confirm('当前图范式有未保存改动，确定继续？')

    const switchVersion = (versionId: string) => {
        const next = versions.find((v) => v.id === versionId)
        if (!next || !confirmDiscard()) return
        const markdown = next.body_markdown ?? createEmptyDiagramParadigmMarkdown()
        setSelectedVersionId(next.id)
        setDraftMarkdown(markdown)
        setBaselineMarkdown(markdown)
        setDistillState({ phase: 'idle' })
    }

    const openParadigm = (nextId: string | null) => {
        if (!confirmDiscard()) return
        onOpenWorkbench(nextId)
    }

    const goBack = () => {
        if (!confirmDiscard()) return
        onBack()
    }

    // 加载中骨架
    if (paradigmId && detailQuery.isLoading && !initialized.current) {
        return <DiagramParadigmWorkbenchSkeleton />
    }

    return (
        <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-white">
            <DiagramParadigmWorkbenchHeader
                title={title}
                isNew={isNew}
                name={name}
                onNameChange={setName}
                engine={engine}
                onEngineChange={(nextEngine) => { setEngine(nextEngine); setDistillEngine(nextEngine) }}
                templateEngine={template?.engine}
                dirty={dirty}
                savePending={saveMutation.isPending}
                onBack={goBack}
                paradigms={paradigmsQuery.data?.paradigms ?? []}
                paradigmId={paradigmId}
                onOpenParadigm={openParadigm}
                versions={versions}
                selectedVersionId={selectedVersionId}
                onSwitchVersion={switchVersion}
                defaultVersionId={template?.default_version_id}
                onSetDefault={(versionId) => setDefaultMutation.mutate(versionId)}
                settingDefault={setDefaultMutation.isPending}
                setDefaultOnSave={setDefaultOnSave}
                onSetDefaultOnSaveChange={setSetDefaultOnSave}
                onSave={() => saveMutation.mutate()}
                railOpen={railOpen}
                onToggleRail={() => setRailOpen((v) => !v)}
            />

            {/* Body */}
            <div className="flex min-h-0 flex-1">
                {/* Markdown 编辑器 */}
                <main className="min-w-0 flex-1 overflow-auto">
                    <div className="h-full p-4">
                        <textarea
                            value={draftMarkdown}
                            onChange={(e) => setDraftMarkdown(e.target.value)}
                            className="markdown-editor-input h-full min-h-[400px] w-full resize-none rounded-lg border border-border/60 bg-background p-4 text-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
                            placeholder="在这里编辑图范式 Markdown…"
                            spellCheck={false}
                        />
                    </div>
                </main>

                {/* 蒸馏侧栏 */}
                {railOpen && (
                    <aside className="flex w-[380px] shrink-0 flex-col border-l border-black/[0.08] bg-[#fcfcfb]">
                        <DiagramParadigmDistillRail
                            effectiveEngine={effectiveEngine}
                            paradigmId={paradigmId}
                            distillEngine={distillEngine}
                            onDistillEngineChange={setDistillEngine}
                            distillGoal={distillGoal}
                            onDistillGoalChange={setDistillGoal}
                            distillSourceIds={distillSourceIds}
                            onDistillSourceIdsChange={(ids, err) => {
                                setDistillSourceIds(ids)
                                setSourceEngineError(err)
                            }}
                            sourceEngineError={sourceEngineError}
                            distillState={distillState}
                            distillMessages={distillMessages}
                            isPending={distillMutation.isPending}
                            onDistill={() => {
                                if (distillSourceIds.length === 0) {
                                    toast.error('请先选择蒸馏源图')
                                    return
                                }
                                if (sourceEngineError) {
                                    toast.error(sourceEngineError)
                                    return
                                }
                                setDistillState({ phase: 'distilling' })
                                distillMutation.mutate()
                            }}
                            onAcceptCandidate={acceptCandidate}
                            onDiscardCandidate={discardCandidate}
                        />
                    </aside>
                )}
            </div>
        </div>
    )
}
