'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { BookOpen, FolderGit2 } from 'lucide-react'

import StudioShell from '@/components/studio/StudioShell'
import type { StudioNode } from '@/lib/studio/store'
import { useI18n } from '@/lib/i18n'
import { ResponsivePaneDrawer } from '@/components/hf/ResponsivePaneDrawer'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'
import type { PageResource } from '@/lib/cody/page-context'
import { SpaceLexiconPanel } from './lexicon/SpaceLexiconPanel'

/* codeset Space 页统一壳视图（task 202607050629 需求①③）：
   与 /studio 同一个 StudioShell，钉死当前 codeset 的项目空间 + 只读模式。
   保留：查看全类型文件 / 上传 / 删除 / Lexicon 面板 / Cody 对话（layout 层侧栏，
   这里负责注入 codeset + space_file 页面上下文）。
   创作修改：点「编辑」跳 /studio?space=<projectId>&path=<path> 原地写回。
   T5-D：只读说明升级为 i18n 信息条；Lexicon 触发器迁入 StudioShell toolbarActions
   （桌面在资产区 header，窄屏在画布上方工具条）；窄屏 Lexicon 经 ResponsivePaneDrawer。 */

/** <lg（1024px）为窄屏：与 StudioShell 内部同一判定。jsdom 无 matchMedia 时按桌面处理。 */
function useNarrowViewport(): boolean {
    const [narrow, setNarrow] = useState(false)
    useEffect(() => {
        if (typeof window.matchMedia !== 'function') return
        const mq = window.matchMedia('(max-width: 1023px)')
        const update = () => setNarrow(mq.matches)
        update()
        mq.addEventListener('change', update)
        return () => mq.removeEventListener('change', update)
    }, [])
    return narrow
}

export function SpaceStudioView({ projectId }: { projectId: string }) {
    const router = useRouter()
    const initialPath = useSearchParams().get('path')
    const { t } = useI18n()
    const [lexiconOpen, setLexiconOpen] = useState(false)
    const narrowViewport = useNarrowViewport()
    const setCodyExtraResources = useCodyPageContextStore((s) => s.setExtraResources)
    const [selectedNode, setSelectedNode] = useState<StudioNode | null>(null)

    useEffect(() => {
        const resources: PageResource[] = [{ type: 'codeset', id: projectId }]
        if (selectedNode?.spacePath) {
            resources.push({
                type: 'space_file',
                id: selectedNode.spacePath,
                name: selectedNode.name,
                path: selectedNode.spacePath,
                file_kind: selectedNode.spaceFileKind ?? selectedNode.engine ?? 'markdown',
            })
        }
        setCodyExtraResources(resources)
        return () => setCodyExtraResources([])
    }, [projectId, selectedNode, setCodyExtraResources])

    const jumpToStudio = useCallback(
        (node: StudioNode) => {
            router.push(`/studio?space=${projectId}&path=${encodeURIComponent(node.spacePath ?? node.id)}`)
        },
        [projectId, router],
    )

    const lexiconTrigger = (
        <button
            type="button"
            onClick={() => setLexiconOpen((v) => !v)}
            data-testid="space-lexicon-toggle"
            aria-pressed={lexiconOpen}
            aria-controls="space-lexicon-panel"
            aria-label={t('studio.space.lexiconToggleTitle')}
            title={t('studio.space.lexiconToggleTitle')}
            className={`flex flex-none items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] transition-colors ${
                lexiconOpen
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-900 dark:border-gray-700 dark:text-gray-300'
            }`}
        >
            <BookOpen size={13} /> {t('studio.space.lexiconLabel')}
        </button>
    )

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
            <div
                data-testid="space-readonly-bar"
                className="flex flex-none items-center gap-2 border-b border-gray-100 bg-gray-50/60 px-4 py-1.5 text-[12px] text-gray-500 dark:border-gray-800"
            >
                <FolderGit2 size={13} className="flex-none text-emerald-600" />
                <span className="truncate">
                    <span className="font-medium text-gray-700 dark:text-gray-300">{t('studio.space.readOnlyTitle')}</span>
                    <span className="text-gray-400"> — {t('studio.space.readOnlyHint')}</span>
                </span>
            </div>
            <div className="flex min-h-0 flex-1 overflow-hidden">
                <StudioShell
                    key={JSON.stringify([projectId, initialPath])}
                    initialPath={initialPath}
                    initialScope={{ kind: 'codeset', projectId }}
                    lockScope
                    readOnly
                    allowDelete
                    allowUpload
                    hideAi
                    onRequestEdit={jumpToStudio}
                    onSelectedNodeChange={setSelectedNode}
                    toolbarActions={lexiconTrigger}
                />
                {lexiconOpen && !narrowViewport && (
                    <SpaceLexiconPanel
                        id="space-lexicon-panel"
                        projectId={projectId}
                        variant="sidebar"
                        onClose={() => setLexiconOpen(false)}
                    />
                )}
            </div>
            <ResponsivePaneDrawer
                open={lexiconOpen && narrowViewport}
                onOpenChange={(open) => {
                    if (!open) setLexiconOpen(false)
                }}
                title={t('studio.lexicon.title')}
                side="right"
            >
                <SpaceLexiconPanel
                    id="space-lexicon-panel"
                    projectId={projectId}
                    variant="drawer"
                    onClose={() => setLexiconOpen(false)}
                />
            </ResponsivePaneDrawer>
        </div>
    )
}
