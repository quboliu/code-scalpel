'use client'

/**
 * Workbench IDE 外壳。
 *
 * 对标 VSCode / Antigravity：左侧 MyBucket Explorer 常驻侧栏（可折叠 / 收起），
 * 右侧为 children（欢迎页 / Draw / Doc / Code 子页主区）。
 * 侧栏只在 /workbench 段内常驻，不影响 /market /codesets 等其它顶导航页。
 *
 * 折叠交互：
 *   - 展开态（260px）：Explorer 头部有「收起」按钮。
 *   - 收起态（窄轨 44px）：只剩展开按钮 + 竖排标题，把空间还给主区。
 *   - 折叠状态写 localStorage，跨页面 / 刷新保持。
 */

import { useEffect, useState } from 'react'
import { PanelLeftOpen } from 'lucide-react'
import { BucketExplorer } from '@/components/workbench/BucketExplorer'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const COLLAPSE_KEY = 'workbench.bucket.collapsed'

export default function WorkbenchLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t } = useI18n()
    // 默认展开，挂载后再读 localStorage（避免 SSR 注水不一致的闪烁）。
    const [collapsed, setCollapsed] = useState(false)

    useEffect(() => {
        if (typeof window === 'undefined') return
        setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === '1')
    }, [])

    const toggle = (next: boolean) => {
        setCollapsed(next)
        if (typeof window !== 'undefined') {
            window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0')
        }
    }

    return (
        <div className="flex h-full min-h-0 flex-1">
            {collapsed ? (
                /* 收起态：窄轨，只占 44px */
                <aside className="flex w-11 shrink-0 flex-col items-center border-r border-border/60 bg-card/40 py-2">
                    <button
                        type="button"
                        onClick={() => toggle(false)}
                        aria-label={t('workbench.explorer.expand')}
                        title={t('workbench.explorer.expand')}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
                    >
                        <PanelLeftOpen className="h-4 w-4" />
                    </button>
                    <span
                        className="mt-3 select-none text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70"
                        style={{ writingMode: 'vertical-rl' }}
                    >
                        {t('workbench.explorer.title')}
                    </span>
                </aside>
            ) : (
                /* 展开态：260px Explorer */
                <aside className="flex w-[260px] shrink-0 flex-col border-r border-border/60 bg-card/40">
                    <BucketExplorer onCollapse={() => toggle(true)} />
                </aside>
            )}

            {/* 右侧主区 */}
            <main className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto">{children}</main>
        </div>
    )
}
