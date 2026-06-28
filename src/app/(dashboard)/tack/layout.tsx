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
        <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
            <aside className="hidden lg:block">
                <div className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain pr-4 no-scrollbar">
                    <div className="mb-4">
                        <h1 className="text-xl font-semibold tracking-tight text-gray-950">{t('layout.tack')}</h1>
                        <p className="mt-1 text-sm leading-6 text-gray-500">{t('tack.subtitle')}</p>
                    </div>
                    <nav className="space-y-1" aria-label={t('layout.tack')}>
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
                            className={cn(
                                'tag whitespace-nowrap',
                                isTabActive(tab) ? 'tag-active' : 'tag-white',
                            )}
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
