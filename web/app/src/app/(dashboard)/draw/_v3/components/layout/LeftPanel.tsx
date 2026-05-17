'use client'

import { ProjectSidebar } from '@/app/(dashboard)/draw/_v2/components/ProjectSidebar'
import type { useDrawProject } from '@/app/(dashboard)/draw/_v2/hooks/useDrawProject'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/_v2/lib/engines/registry'

type Props = {
    currentEngine: RegisteredEngineId
    currentSource: string
    project: ReturnType<typeof useDrawProject>
}

/**
 * Draw V3 左栏。P3 阶段先全量沿用 V2 的 ProjectSidebar，并预留另外两个 Tab
 * 的位置（我的图集 / 模板库），它们会在 P5 里换成真正的 DiagramLibraryPanel。
 *
 * 出于 P3 范围限制，这里没有 Tab 切换 —— 只展示 ProjectSidebar；
 * 顶端那条「P5 即将引入」的 hint 让评审者一眼看到这是占位。
 */
export function LeftPanel({ currentEngine, currentSource, project }: Props) {
    return (
        <div className="flex h-full flex-col bg-background">
            <div className="border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
                项目 · 图集 / 模板库（P5）
            </div>
            <div className="min-h-0 flex-1">
                <ProjectSidebar
                    projects={project.projects}
                    activeId={project.activeId}
                    currentEngine={currentEngine}
                    currentSource={currentSource}
                    onSelect={project.select}
                    onCreate={project.create}
                    onDelete={project.remove}
                    onRename={project.rename}
                />
            </div>
        </div>
    )
}
