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
        <div className="space-y-5">
            {/* Breadcrumb */}
            <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href="/codesets" className="hover:text-foreground transition-colors">
                    {t('layout.codesets')}
                </Link>
                <ChevronRight className="h-3 w-3" />
                <span className="text-foreground font-medium">
                    {project?.name || codesetId.slice(0, 8)}
                </span>
            </nav>

            {/* Horizontal tabs — HuggingFace style with subtle bg on active */}
            <div className="flex gap-1 overflow-x-auto rounded-lg bg-muted/50 p-1">
                {tabs.map((tab) => (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        className={cn(
                            'whitespace-nowrap rounded-md px-3.5 py-1.5 text-sm transition-all duration-150',
                            isTabActive(tab)
                                ? 'bg-background font-medium text-foreground shadow-sm'
                                : 'font-normal text-muted-foreground hover:text-foreground'
                        )}
                    >
                        {tab.label}
                    </Link>
                ))}
            </div>

            {/* Page content */}
            {children}
        </div>
    )
}
