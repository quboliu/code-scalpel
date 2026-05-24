'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export default function WorkbenchLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t } = useI18n()
    const pathname = usePathname()

    const tabs = [
        { href: '/workbench', label: t('workbench.tabOverview'), exact: true },
        { href: '/workbench/draw', label: t('workbench.tabDraw') },
        { href: '/workbench/doc', label: t('workbench.tabDoc') },
        { href: '/workbench/code', label: t('workbench.tabCode') },
    ]

    const isTabActive = (tab: { href: string; exact?: boolean }) => {
        if (tab.exact) return pathname === tab.href
        return pathname === tab.href || pathname.startsWith(tab.href + '/')
    }

    return (
        <div className="flex h-full min-h-0 flex-1 flex-col">
            <div className="flex h-9 items-center overflow-x-auto rounded-lg bg-muted/50 px-1">
                {tabs.map((tab) => (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        className={cn(
                            'inline-flex h-8 items-center justify-center whitespace-nowrap rounded-md px-3 text-sm transition-all duration-150',
                            isTabActive(tab)
                                ? 'bg-background font-medium text-foreground shadow-sm'
                                : 'font-normal text-muted-foreground hover:text-foreground'
                        )}
                    >
                        {tab.label}
                    </Link>
                ))}
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
        </div>
    )
}
