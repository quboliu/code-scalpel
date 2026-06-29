'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, GitBranch, Globe, Globe2, LayoutDashboard, Lightbulb, Terminal } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { AnimatedSegmentedSwitch } from '@/components/codeset-workspace/AnimatedSegmentedSwitch'

export function GraphModuleNav({ codesetId }: { codesetId: string }) {
    const { t } = useI18n()
    const pathname = usePathname()

    const subTabs = [
        { href: `/codesets/${codesetId}/explorer`, label: t('graphDb.explorer'), icon: Globe },
        { href: `/codesets/${codesetId}/catalog`, label: t('graphDb.catalog'), icon: BookOpen },
        { href: `/codesets/${codesetId}/query`, label: t('graphDb.text2cypher'), icon: Terminal },
        { href: `/codesets/${codesetId}/insights`, label: t('graphDb.insights'), icon: Lightbulb },
    ]

    const isActive = (tab: { href: string; exact?: boolean }) => {
        if (tab.exact) return pathname === tab.href || pathname.startsWith(tab.href + '/')
        return pathname === tab.href || pathname.startsWith(tab.href + '/')
    }
    const primaryActive = pathname.includes('/graph')
        ? 'map'
        : 'graph'

    return (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <AnimatedSegmentedSwitch
                items={[
                    { key: 'graph', href: `/codesets/${codesetId}/catalog`, label: 'Graph', icon: GitBranch },
                    { key: 'map', href: `/codesets/${codesetId}/graph`, label: 'Map', icon: Globe2 },
                    { key: 'cards', href: `/codesets/${codesetId}/graph?view=cards`, label: 'Card', icon: LayoutDashboard },
                ]}
                activeKey={primaryActive}
                ariaLabel="Visual view switch"
                showLabels
                variant="compact"
            />
            <div className="flex min-w-0 flex-wrap items-center gap-1 rounded-xl border border-black/[0.06] bg-white p-1">
                {subTabs.map((tab) => {
                    const Icon = tab.icon
                    const active = isActive(tab)
                    return (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            className={cn(
                                'flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors',
                                active
                                    ? 'bg-neutral-100 text-neutral-950'
                                    : 'text-muted-foreground hover:bg-neutral-50 hover:text-foreground'
                            )}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            {tab.label}
                        </Link>
                    )
                })}
            </div>
        </div>
    )
}
