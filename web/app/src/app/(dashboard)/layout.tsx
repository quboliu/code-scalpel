'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ActivitySquare, BarChart3, FileCode2, FolderGit2, GitBranch, LayoutTemplate, LogOut, PlusCircle, Sparkles, UploadCloud, User2 } from 'lucide-react'
import { useAuthStore } from '@/stores/useAuthStore'
import { Button } from '@/components/ui/button'
import { LanguageToggle } from '@/components/ui/language-toggle'
import { useI18n } from '@/lib/i18n'

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const pathname = usePathname()
    const router = useRouter()
    const { user, isAuthenticated, logout, checkAuth } = useAuthStore()
    const { t } = useI18n()
    const [authResolved, setAuthResolved] = useState(false)

    useEffect(() => {
        let active = true

        void (async () => {
            try {
                await checkAuth()
            } finally {
                if (active) {
                    setAuthResolved(true)
                }
            }
        })()

        return () => {
            active = false
        }
    }, [checkAuth])

    useEffect(() => {
        if (authResolved && !isAuthenticated) {
            router.push('/login')
        }
    }, [authResolved, isAuthenticated, router])

    const projectIdFromPath = useMemo(() => {
        const match = pathname.match(/\/projects\/([^/]+)/)
        return match?.[1] || ''
    }, [pathname])

    const navItems = [
        { href: '/projects', label: t('layout.projects'), icon: FolderGit2 },
        { href: '/projects/new', label: t('layout.newProject'), icon: PlusCircle },
        { href: '/templates', label: t('layout.templates'), icon: LayoutTemplate },
        { href: '/observability', label: t('layout.observability'), icon: ActivitySquare },
    ]

    const projectItems = projectIdFromPath
        ? [
              { href: `/projects/${projectIdFromPath}`, label: t('layout.overview'), icon: BarChart3 },
              { href: `/projects/${projectIdFromPath}/upload`, label: t('layout.upload'), icon: UploadCloud },
              { href: `/projects/${projectIdFromPath}/graph`, label: t('layout.graph'), icon: GitBranch },
              { href: `/projects/${projectIdFromPath}/files`, label: t('layout.files'), icon: FileCode2 },
              { href: `/projects/${projectIdFromPath}/studio`, label: t('layout.studio'), icon: Sparkles },
          ]
        : []

    const handleLogout = () => {
        logout()
        router.push('/')
    }

    if (!authResolved || !isAuthenticated) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <div className="h-9 w-9 animate-spin rounded-full border-b-2 border-primary-600" />
            </div>
        )
    }

    return (
        <div className="mx-auto flex h-[100dvh] max-w-[1640px] flex-col gap-4 overflow-hidden p-3 sm:p-4 xl:flex-row xl:gap-5">
            <aside className="app-shell flex shrink-0 flex-col overflow-hidden xl:h-full xl:w-[292px]">
                <div className="border-b border-[rgba(148,121,92,0.16)] p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                        <Link href="/projects" className="flex min-w-0 items-center gap-3">
                            <span className="inline-flex h-12 w-12 items-center justify-center rounded-[18px] bg-slate-950 text-white shadow-[0_14px_28px_rgba(15,23,42,0.18)]">
                                <FolderGit2 className="h-5 w-5" />
                            </span>
                            <span className="min-w-0">
                                <span className="app-kicker block">{t('layout.workspace')}</span>
                                <span className="block truncate text-lg font-extrabold tracking-[-0.04em] text-slate-900">Code Scalpel</span>
                            </span>
                        </Link>
                    </div>
                    <div className="mt-4">
                        <LanguageToggle />
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
                    <div className="app-panel-muted p-3">
                        <p className="app-kicker">{t('layout.signedInAs')}</p>
                        <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
                            <User2 className="h-4 w-4 text-[var(--primary)]" />
                            {user?.display_name || user?.email}
                        </p>
                        <p className="mt-1 truncate text-xs text-slate-500">{user?.email}</p>
                    </div>

                    <div className="mt-5">
                        <p className="app-kicker px-2">{t('layout.workspace')}</p>
                        <nav className="mt-2 space-y-1.5">
                            {navItems.map((item) => {
                                const active = pathname === item.href
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={`app-nav-link ${active ? 'app-nav-link-active' : ''}`}
                                    >
                                        <item.icon className="h-4 w-4" />
                                        <span className="truncate">{item.label}</span>
                                    </Link>
                                )
                            })}
                        </nav>
                    </div>

                    {projectItems.length > 0 && (
                        <div className="mt-6">
                            <p className="app-kicker px-2">{t('layout.currentProject')}</p>
                            <nav className="mt-2 space-y-1.5">
                                {projectItems.map((item) => {
                                    const active = pathname === item.href
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            className={`app-nav-link ${active ? 'app-nav-link-active' : ''}`}
                                        >
                                            <item.icon className="h-4 w-4" />
                                            <span className="truncate">{item.label}</span>
                                        </Link>
                                    )
                                })}
                            </nav>
                        </div>
                    )}
                </div>

                <div className="border-t border-[rgba(148,121,92,0.16)] p-4 sm:p-5">
                    <Button variant="outline" size="sm" onClick={handleLogout} className="w-full">
                        <LogOut className="mr-1.5 h-3.5 w-3.5" />
                        {t('layout.logOut')}
                    </Button>
                </div>
            </aside>

            <div className="app-shell flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="min-h-0 flex-1 overflow-hidden px-4 pb-4 pt-4 sm:px-6 sm:pb-6 sm:pt-6">
                    {children}
                </div>
            </div>
        </div>
    )
}
