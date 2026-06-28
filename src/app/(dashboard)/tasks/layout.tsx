'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Activity, Bot, ListChecks, Repeat, ServerCog } from 'lucide-react'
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
        { href: '/tasks', label: t('layout.tasksOverview'), exact: true, icon: Activity, tone: 'text-cyan-500' },
        { href: '/tasks/all', label: t('layout.tasksAll'), icon: ListChecks, tone: 'text-blue-500' },
        { href: '/tasks/routines', label: t('layout.tasksRoutines'), icon: Repeat, tone: 'text-emerald-500' },
        { href: '/tasks/agent', label: t('layout.tasksAgent'), icon: Bot, tone: 'text-violet-500' },
        { href: '/tasks/services', label: t('layout.tasksServices'), icon: ServerCog, tone: 'text-rose-500' },
    ]

    const isTabActive = (tab: { href: string; exact?: boolean }) => {
        if (tab.exact) return pathname === tab.href
        return pathname === tab.href || pathname.startsWith(tab.href + '/')
    }

    return (
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
            <aside className="mb-4 lg:col-span-3 lg:mb-0 lg:sticky lg:top-6 lg:self-start">
                <div className="mb-2 flex items-center gap-2 px-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Monitor</span>
                    <span className="text-[11px] text-gray-300">· Execution layer</span>
                </div>
                <nav className="space-y-0.5" aria-label={t('layout.tasks')}>
                    {tabs.map((tab) => {
                        const Icon = tab.icon
                        const active = isTabActive(tab)
                        return (
                            <Link
                                key={tab.href}
                                href={tab.href}
                                className={cn(
                                    'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors',
                                    active
                                        ? 'bg-gray-100 font-medium text-black dark:bg-gray-800 dark:text-white'
                                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-900',
                                )}
                            >
                                <Icon className={cn('h-4 w-4 shrink-0', tab.tone)} strokeWidth={1.9} />
                                <span className="truncate">{tab.label}</span>
                            </Link>
                        )
                    })}
                </nav>
            </aside>

            <section className="min-w-0 lg:col-span-9">{children}</section>
        </div>
    )
}
