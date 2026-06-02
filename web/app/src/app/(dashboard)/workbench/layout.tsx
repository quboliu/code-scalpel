'use client'

/**
 * Workbench IDE 外壳。
 *
 * 对标 VSCode / Antigravity：左侧 MyBucket Explorer 常驻侧栏（可折叠），
 * 右侧为 children（欢迎页 / Draw / Doc / Code 子页主区）。
 * 侧栏只在 /workbench 段内常驻，不影响 /market /codesets 等其它顶导航页。
 */

import { useState } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { BucketExplorer } from '@/components/workbench/BucketExplorer'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export default function WorkbenchLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t } = useI18n()
    const [collapsed, setCollapsed] = useState(false)

    return (
        <div className="flex h-full min-h-0 flex-1">
            {/* 左侧 Explorer 侧栏（~260px，可折叠） */}
            <aside
                className={cn(
                    'relative flex h-full min-h-0 shrink-0 flex-col border-r border-border/60 bg-card/40 transition-[width] duration-200',
                    collapsed ? 'w-0 overflow-hidden border-r-0' : 'w-[260px]',
                )}
            >
                {!collapsed ? <BucketExplorer /> : null}
            </aside>

            {/* 折叠/展开把手 */}
            <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                aria-label={t(collapsed ? 'workbench.explorer.expand' : 'workbench.explorer.collapse')}
                title={t(collapsed ? 'workbench.explorer.expand' : 'workbench.explorer.collapse')}
                className="flex w-6 shrink-0 items-center justify-center border-r border-border/60 bg-card/40 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
                {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>

            {/* 右侧主区 */}
            <main className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto">{children}</main>
        </div>
    )
}
