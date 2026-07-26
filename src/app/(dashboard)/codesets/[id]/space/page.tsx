'use client'

import { useParams } from 'next/navigation'
import { SpaceStudioView } from './_components/SpaceStudioView'

// task 202607050629：Space 页照搬 Studio UI（统一壳只读模式）。
// 旧 SpaceShell（自建树 + 可编辑器 + 保存）已删除；编辑路由到 /studio。
export default function SpacePage() {
    const params = useParams()
    const projectId = params.id as string

    return (
        <div className="flex min-h-0 flex-1 overflow-hidden bg-white">
            <SpaceStudioView projectId={projectId} />
        </div>
    )
}
