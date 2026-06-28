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
        <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
            <aside className="hidden lg:block">
                <div className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain pr-4 no-scrollbar">
                    <div className="mb-4">
                        <h1 className="text-xl font-semibold tracking-tight text-gray-950">{t('layout.tasks')}</h1>
                        <p className="mt-1 text-sm leading-6 text-gray-500">{t('tasks.subtitle')}</p>
                    </div>
                    <nav className="space-y-1" aria-label={t('layout.tasks')}>
                        {tabs.map((tab) => {
                            const Icon = tab.icon
                            const active = isTabActive(tab)
                            return (
                                <Link
                                    key={tab.href}
                                    href={tab.href}
                                    className={cn(
                                        'group flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors',
                                        active ? 'border border-gray-200 bg-white text-gray-950 shadow-sm' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-950',
                                    )}
                                >
                                    <Icon className={cn('h-4 w-4 shrink-0', active ? tab.tone : 'text-gray-400')} />
                                    <span className="truncate">{tab.label}</span>
                                </Link>
                            )
                        })}
                    </nav>
                </div>
            </aside>

            <section className="min-w-0 space-y-5">
                <div className="flex gap-1 overflow-x-auto border-b border-gray-100 pb-3 lg:hidden">
                    {tabs.map((tab) => (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            className={cn('tag whitespace-nowrap', isTabActive(tab) ? 'tag-active' : 'tag-white')}
                        >
                            {tab.label}
                        </Link>
                    ))}
                </div>

                {children}
            </section>
        </div>
    )
}
