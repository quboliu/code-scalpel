'use client'

import { ProjectSidebar } from '@/app/(dashboard)/draw/_v3/_internal/components/ProjectSidebar'
import type { useDrawProject } from '@/app/(dashboard)/draw/_v3/_internal/hooks/useDrawProject'
import type { RegisteredEngineId } from '@/app/(dashboard)/draw/_v3/_internal/lib/engines/registry'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DiagramLibraryPanel } from '../library/DiagramLibraryPanel'

type Props = {
    currentEngine: RegisteredEngineId
    currentSource: string
    project: ReturnType<typeof useDrawProject>
    onInsertTemplate: (engine: RegisteredEngineId, source: string) => void
}

/**
 * Draw V3 左栏 —— 三个 Tab：项目 / 我的图集 / 模板库。
 *
 * - 项目：复用 V2 ProjectSidebar
 * - 我的图集：DiagramLibraryPanel(sourceKind='user')
 * - 模板库：DiagramLibraryPanel(sourceKind='builtin')
 *
 * 默认 Tab 是「模板库」，因为对新会话来说这是发现点；老用户切回项目 Tab
 * 后 Tabs state 不持久化（V3-α 接受），可在 P5-β 加 useLayoutPersistence 持久化。
 */
export function LeftPanel({ currentEngine, currentSource, project, onInsertTemplate }: Props) {
    return (
        <div className="flex h-full flex-col bg-background">
            <Tabs defaultValue="templates" className="flex h-full flex-col">
                <TabsList className="mx-2 mt-2 grid h-8 grid-cols-3">
                    <TabsTrigger value="templates" className="text-xs">
                        模板库
                    </TabsTrigger>
                    <TabsTrigger value="mine" className="text-xs">
                        我的图集
                    </TabsTrigger>
                    <TabsTrigger value="projects" className="text-xs">
                        项目
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="templates" className="min-h-0 flex-1 overflow-hidden">
                    <DiagramLibraryPanel sourceKind="builtin" onInsert={onInsertTemplate} />
                </TabsContent>
                <TabsContent value="mine" className="min-h-0 flex-1 overflow-hidden">
                    <DiagramLibraryPanel sourceKind="user" onInsert={onInsertTemplate} />
                </TabsContent>
                <TabsContent value="projects" className="min-h-0 flex-1 overflow-hidden">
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
                </TabsContent>
            </Tabs>
        </div>
    )
}
