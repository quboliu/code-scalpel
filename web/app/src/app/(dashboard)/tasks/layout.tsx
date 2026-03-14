'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export default function TasksLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t } = useI18n()
    const pathname = usePathname()

    const tabs = [
        { href: '/tasks', label: t('layout.tasksOverview'), exact: true },
        { href: '/tasks/jobs', label: t('layout.tasksJobs') },
        { href: '/tasks/generation', label: t('layout.tasksGeneration') },
        { href: '/tasks/services', label: t('layout.tasksServices') },
    ]

    const isTabActive = (tab: { href: string; exact?: boolean }) => {
        if (tab.exact) return pathname === tab.href
        return pathname === tab.href || pathname.startsWith(tab.href + '/')
    }

    return (
        <div className="space-y-4">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t('layout.tasks')}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{t('tasks.subtitle')}</p>
            </div>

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

            {children}
        </div>
    )
}
