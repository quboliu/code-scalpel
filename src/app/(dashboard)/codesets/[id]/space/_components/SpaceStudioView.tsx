'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BookOpen, FolderGit2 } from 'lucide-react'

import StudioShell from '@/components/studio/StudioShell'
import type { StudioNode } from '@/lib/studio/store'
import { useI18n } from '@/lib/i18n'
import { useCodyPageContextStore } from '@/stores/useCodyPageContextStore'
import type { PageResource } from '@/lib/cody/page-context'
import { SpaceLexiconPanel } from './lexicon/SpaceLexiconPanel'

/* codeset Space 页统一壳视图（task 202607050629 需求①③）：
   与 /studio 同一个 StudioShell，钉死当前 codeset 的项目空间 + 只读模式。
   保留：查看全类型文件 / 上传 / 删除 / Lexicon 面板 / Cody 对话（layout 层侧栏，
   这里负责注入 codeset + space_file 页面上下文）。
   创作修改：点「编辑」跳 /studio?space=<projectId>&path=<path> 原地写回。 */

export function SpaceStudioView({ projectId }: { projectId: string }) {
    const router = useRouter()
    const { locale } = useI18n()
    const zh = locale === 'zh'
    const [lexiconOpen, setLexiconOpen] = useState(false)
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

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
            <div className="flex flex-none items-center gap-2 border-b border-gray-100 px-4 py-1.5 text-[12px] text-gray-500 dark:border-gray-800">
                <FolderGit2 size={13} className="flex-none text-emerald-600" />
                <span className="truncate">
                    {zh ? '项目空间 · 只读预览' : 'Project space · read-only preview'}
                    <span className="text-gray-400">
                        {zh ? ' — 点文件右上「编辑」在 Studio 中修改' : ' — click “Edit” on a file to modify it in Studio'}
                    </span>
                </span>
                <button
                    onClick={() => setLexiconOpen((v) => !v)}
                    data-testid="space-lexicon-toggle"
                    className={`ml-auto flex flex-none items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] transition-colors ${
                        lexiconOpen
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:text-gray-900 dark:border-gray-700 dark:text-gray-300'
                    }`}
                >
                    <BookOpen size={13} /> Lexicon
                </button>
            </div>
            <div className="flex min-h-0 flex-1 overflow-hidden">
                <StudioShell
                    initialScope={{ kind: 'codeset', projectId }}
                    lockScope
                    readOnly
                    allowDelete
                    allowUpload
                    hideAi
                    onRequestEdit={jumpToStudio}
                    onSelectedNodeChange={setSelectedNode}
                />
                {lexiconOpen && <SpaceLexiconPanel projectId={projectId} onClose={() => setLexiconOpen(false)} />}
            </div>
        </div>
    )
}
