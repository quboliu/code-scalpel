'use client'

import Link from 'next/link'
import { useParams, usePathname } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { api } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export default function CodesetDetailLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t } = useI18n()
    const params = useParams()
    const pathname = usePathname()
    const codesetId = params.id as string

    const { data: project } = useQuery({
        queryKey: ['project', codesetId],
        queryFn: () => api.projects.get(codesetId),
    })

    const tabs = [
        { href: `/codesets/${codesetId}`, label: t('layout.overview'), exact: true },
        { href: `/codesets/${codesetId}/upload`, label: t('layout.upload') },
        { href: `/codesets/${codesetId}/graph`, label: t('layout.graph') },
        { href: `/codesets/${codesetId}/files`, label: t('layout.files') },
        { href: `/codesets/${codesetId}/qa`, label: t('layout.qa') },
        { href: `/codesets/${codesetId}/profile`, label: t('layout.profile') },
        { href: `/codesets/${codesetId}/studio`, label: t('layout.studio') },
    ]

    const isTabActive = (tab: { href: string; exact?: boolean }) => {
        if (tab.exact) return pathname === tab.href
        return pathname === tab.href || pathname.startsWith(tab.href + '/')
    }

    return (
        <div className="space-y-4">
            {/* Breadcrumb */}
            <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href="/codesets" className="hover:text-foreground transition-colors">
                    {t('layout.codesets')}
                </Link>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="text-foreground font-medium">
                    {project?.name || codesetId.slice(0, 8)}
                </span>
            </nav>

            {/* Horizontal tabs */}
            <div className="border-b">
                <nav className="-mb-px flex gap-0 overflow-x-auto">
                    {tabs.map((tab) => (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            className={cn(
                                'whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
                                isTabActive(tab)
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-muted-foreground hover:border-muted-foreground/30 hover:text-foreground'
                            )}
                        >
                            {tab.label}
                        </Link>
                    ))}
                </nav>
            </div>

            {/* Page content */}
            {children}
        </div>
    )
}
