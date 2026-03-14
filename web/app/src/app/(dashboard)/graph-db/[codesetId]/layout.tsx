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
        <div className="space-y-4">
            <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href="/graph-db" className="hover:text-foreground transition-colors">
                    {t('layout.graphDb')}
                </Link>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="text-foreground font-medium">
                    {project?.name || codesetId.slice(0, 8)}
                </span>
            </nav>

            <div className="border-b">
                <nav className="-mb-px flex gap-0 overflow-x-auto">
                    {tabs.map((tab) => (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            className={cn(
                                'whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                                isTabActive(tab.href)
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground'
                            )}
                        >
                            {tab.label}
                        </Link>
                    ))}
                </nav>
            </div>

            {children}
        </div>
    )
}
