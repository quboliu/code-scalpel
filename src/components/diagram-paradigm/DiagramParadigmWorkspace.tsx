'use client'

/**
 * DiagramParadigmWorkspace — 图范式画廊 + 蒸馏工作台
 *
 * 镜像 /components/doc-collection/ParadigmWorkspace.tsx（写作范式）。
 * 关键差异：
 *  - engine-bound：每个图范式绑定一个固定引擎（ADR 0014 §一）
 *  - 蒸馏源图选择器（SourceDiagramPickerDialog）仅列同引擎 DiagramSet（scope=mine）
 *  - 前端也挡跨引擎选源（与后端 400 一致，UI 友好提示）
 * task: 202606012100-phase-c-aggregation（Slice 2b 前端）
 * TODO(diagram-paradigm S3): 绑定（DiagramSet↔图范式）+ Draw agent 消费 + @图范式
 *
 * 子组件拆分（各自就近放置在本目录下）：
 *  - EngineBadge.tsx — 引擎徽标
 *  - DiagramParadigmGallery.tsx / DiagramParadigmCard.tsx — 画廊 + 卡片
 *  - DiagramParadigmWorkbench.tsx — 工作台（状态/查询/mutation + 组合渲染）
 *  - DiagramParadigmWorkbenchHeader.tsx — 工作台头部（切换器/版本/保存）
 *  - DiagramParadigmDistillRail.tsx — 蒸馏侧栏
 *  - diagramParadigmUtils.ts — 纯函数工具
 */

import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, type DiagramParadigmListItem } from '@/lib/api'
import { DiagramParadigmGallery } from './DiagramParadigmGallery'
import { DiagramParadigmWorkbench } from './DiagramParadigmWorkbench'

type WorkspaceState =
    | { view: 'gallery' }
    | { view: 'workbench'; paradigmId: string | null }

export function DiagramParadigmWorkspace({
    onWorkbenchActiveChange,
}: {
    onWorkbenchActiveChange?: (active: boolean) => void
} = {}) {
    const queryClient = useQueryClient()
    const [workspace, setWorkspace] = useState<WorkspaceState>({ view: 'gallery' })
    const [forkingId, setForkingId] = useState<string | null>(null)

    useEffect(() => {
        onWorkbenchActiveChange?.(workspace.view === 'workbench')
    }, [workspace.view, onWorkbenchActiveChange])

    // fork 图范式（ADR 0014 §一 §3，Slice 4）
    const handleFork = async (paradigm: DiagramParadigmListItem) => {
        if (forkingId) return
        setForkingId(paradigm.id)
        try {
            await api.diagramParadigms.fork(paradigm.id)
            toast.success(`已 fork「${paradigm.name}」到我的图范式`)
            queryClient.invalidateQueries({ queryKey: ['diagram-paradigms'] })
        } catch (err: unknown) {
            if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 409) {
                toast.info(err instanceof Error && err.message ? err.message : '你已经 fork 过这个图范式了')
            } else {
                toast.error(err instanceof Error && err.message ? err.message : 'fork 失败，请稍后再试')
            }
        } finally {
            setForkingId(null)
        }
    }

    if (workspace.view === 'workbench') {
        return (
            <DiagramParadigmWorkbench
                key={workspace.paradigmId ?? 'new'}
                paradigmId={workspace.paradigmId}
                onBack={() => setWorkspace({ view: 'gallery' })}
                onOpenWorkbench={(paradigmId) => setWorkspace({ view: 'workbench', paradigmId })}
            />
        )
    }

    return (
        <DiagramParadigmGallery
            onCreate={() => setWorkspace({ view: 'workbench', paradigmId: null })}
            onOpen={(paradigmId) => setWorkspace({ view: 'workbench', paradigmId })}
            onFork={handleFork}
            forkingId={forkingId}
        />
    )
}
