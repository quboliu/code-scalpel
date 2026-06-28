'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Brain, GitBranch, Home, Settings, Webhook, Wrench, Zap } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

export default function TackLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { t } = useI18n()
    const pathname = usePathname()

    const tabs = [
        { href: '/tack', label: t('tack.tabOverview'), exact: true, icon: Home, tone: 'text-blue-500' },
        { href: '/tack/tools', label: t('tack.tabTools'), icon: Wrench, tone: 'text-sky-500' },
        { href: '/tack/skills', label: t('tack.tabSkills'), icon: Zap, tone: 'text-violet-500' },
        { href: '/tack/workflows', label: t('tack.tabWorkflows'), icon: GitBranch, tone: 'text-indigo-500' },
        { href: '/tack/memory', label: t('tack.tabMemory'), icon: Brain, tone: 'text-fuchsia-500' },
        { href: '/tack/hooks', label: 'Hooks', icon: Webhook, tone: 'text-cyan-500' },
        { href: '/tack/llm', label: t('tack.tabLLM'), icon: Settings, tone: 'text-emerald-500' },
    ]

    const isTabActive = (tab: { href: string; exact?: boolean }) => {
        if (tab.exact) return pathname === tab.href
        return pathname === tab.href || pathname.startsWith(tab.href + '/')
    }

    return (
        <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
            <aside className="mb-4 lg:col-span-3 lg:mb-0 lg:sticky lg:top-6 lg:self-start">
                <div className="mb-2 flex items-center gap-2 px-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">TACK</span>
                    <span className="text-[11px] text-gray-300">· Agent console</span>
                </div>
                <nav className="space-y-0.5" aria-label={t('layout.tack')}>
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
