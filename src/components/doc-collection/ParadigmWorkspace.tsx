'use client'

import { useEffect, useState } from 'react'
import { ParadigmGallery } from './ParadigmGallery'
import { ParadigmWorkbench } from './ParadigmWorkbench'

type WorkspaceState =
    | { view: 'gallery' }
    | { view: 'workbench'; templateId: string | null }

export function ParadigmWorkspace({
    onWorkbenchActiveChange,
}: {
    onWorkbenchActiveChange?: (active: boolean) => void
} = {}) {
    const [workspace, setWorkspace] = useState<WorkspaceState>({ view: 'gallery' })

    // 通知父页：进入范式工作台时隐藏页面级头部，让工作台沉浸全屏（返回按钮回到真正的顶部）
    useEffect(() => {
        onWorkbenchActiveChange?.(workspace.view === 'workbench')
    }, [workspace.view, onWorkbenchActiveChange])

    if (workspace.view === 'workbench') {
        return (
            <ParadigmWorkbench
                key={workspace.templateId ?? 'new'}
                templateId={workspace.templateId}
                onBack={() => setWorkspace({ view: 'gallery' })}
                onOpenWorkbench={(templateId) => setWorkspace({ view: 'workbench', templateId })}
            />
        )
    }

    return (
        <ParadigmGallery
            onCreate={() => setWorkspace({ view: 'workbench', templateId: null })}
            onOpen={(templateId) => setWorkspace({ view: 'workbench', templateId })}
        />
    )
}
