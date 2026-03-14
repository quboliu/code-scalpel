'use client'

import Link from 'next/link'
import { useParams, usePathname } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export default function GraphDbDetailLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t } = useI18n()
    const params = useParams()
    const pathname = usePathname()
    const codesetId = params.codesetId as string

    const { data: project } = useQuery({
        queryKey: ['project', codesetId],
        queryFn: () => api.projects.get(codesetId),
    })

    const tabs = [
        { href: `/graph-db/${codesetId}/explorer`, label: t('graphDb.explorer') },
        { href: `/graph-db/${codesetId}/catalog`, label: t('graphDb.catalog') },
        { href: `/graph-db/${codesetId}/query`, label: t('graphDb.query') },
        { href: `/graph-db/${codesetId}/qa`, label: t('graphDb.qa') },
        { href: `/graph-db/${codesetId}/insights`, label: t('graphDb.insights') },
    ]

    const isTabActive = (href: string) => {
        return pathname === href || pathname.startsWith(href + '/')
    }

    return (
        <div className="space-y-5">
            <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href="/graph-db" className="hover:text-foreground transition-colors">
                    {t('layout.graphDb')}
                </Link>
                <ChevronRight className="h-3 w-3" />
                <span className="text-foreground font-medium">
                    {project?.name || codesetId.slice(0, 8)}
                </span>
            </nav>

            <div className="flex gap-1 overflow-x-auto rounded-lg bg-muted/50 p-1">
                {tabs.map((tab) => (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        className={cn(
                            'whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm transition-all duration-150',
                            isTabActive(tab.href)
                                ? 'bg-background font-medium text-foreground shadow-sm'
                                : 'font-normal text-muted-foreground hover:text-foreground'
                        )}
                    >
                        {tab.label}
                    </Link>
                ))}
            </div>

            {children}
        </div>
    )
}
