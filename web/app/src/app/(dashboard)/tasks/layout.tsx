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
        { href: '/tasks/active', label: t('layout.tasksActive') },
        { href: '/tasks/jobs', label: t('layout.tasksJobs') },
        { href: '/tasks/generation', label: t('layout.tasksGeneration') },
        { href: '/tasks/profile-cards', label: localeLabel(t('layout.tasksProfileCards'), 'Profile Cards') },
        { href: '/tasks/agent', label: t('layout.tasksAgent') },
        { href: '/tasks/services', label: t('layout.tasksServices') },
    ]

    const isTabActive = (tab: { href: string; exact?: boolean }) => {
        if (tab.exact) return pathname === tab.href
        return pathname === tab.href || pathname.startsWith(tab.href + '/')
    }

    return (
        <div className="space-y-5">
            <div>
                <h1 className="text-xl font-semibold tracking-tight text-foreground">{t('layout.tasks')}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{t('tasks.subtitle')}</p>
            </div>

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

            {children}
        </div>
    )
}

function localeLabel(value: string, fallback: string) {
    return value.startsWith('layout.') ? fallback : value
}
