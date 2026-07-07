'use client'

import { Skeleton } from '@/components/ui/skeleton'

/** 工作台加载中骨架屏（详情查询未就绪时展示） */
export function DiagramParadigmWorkbenchSkeleton() {
    return (
        <div className="flex h-[calc(100vh-3.5rem)] flex-col bg-white">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-black/[0.08] px-4">
                <Skeleton className="h-7 w-48 rounded-md" />
                <Skeleton className="h-7 w-24 rounded-md" />
            </div>
            <div className="flex min-h-0 flex-1">
                <main className="min-w-0 flex-1 p-6">
                    <Skeleton className="h-full min-h-[520px] rounded-xl" />
                </main>
                <aside className="w-[360px] border-l border-black/[0.08] bg-[#fcfcfb] p-4">
                    <Skeleton className="h-full rounded-xl" />
                </aside>
            </div>
        </div>
    )
}
