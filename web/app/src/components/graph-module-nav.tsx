'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { GitBranch, Globe, BookOpen, Terminal, Lightbulb, MessageSquare } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export function GraphModuleNav({ codesetId }: { codesetId: string }) {
    const { t } = useI18n()
    const pathname = usePathname()

    const subTabs = [
        { href: `/codesets/${codesetId}/graph`, label: t('graphDb.visualization'), icon: GitBranch, exact: true },
        { href: `/codesets/${codesetId}/explorer`, label: t('graphDb.explorer'), icon: Globe },
        { href: `/codesets/${codesetId}/catalog`, label: t('graphDb.catalog'), icon: BookOpen },
        { href: `/codesets/${codesetId}/query`, label: t('graphDb.text2cypher'), icon: Terminal },
        { href: `/codesets/${codesetId}/insights`, label: t('graphDb.insights'), icon: Lightbulb },
        { href: `/codesets/${codesetId}/qa`, label: t('layout.qa'), icon: MessageSquare },
    ]

    const isActive = (tab: { href: string; exact?: boolean }) => {
        if (tab.exact) return pathname === tab.href || pathname.startsWith(tab.href + '/')
        return pathname === tab.href || pathname.startsWith(tab.href + '/')
    }

    return (
        <div className="mb-4 flex gap-1 rounded-lg bg-muted/40 p-1">
            {subTabs.map((tab) => {
                const Icon = tab.icon
                const active = isActive(tab)
                return (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        className={cn(
                            'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                            active
                                ? 'bg-background text-foreground shadow-sm'
                                : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <Icon className="h-3.5 w-3.5" />
                        {tab.label}
                    </Link>
                )
            })}
        </div>
    )
}
