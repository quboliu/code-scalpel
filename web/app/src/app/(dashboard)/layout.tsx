'use client'

import { useEffect, useMemo } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ActivitySquare, BarChart3, FileCode2, FolderGit2, GitBranch, LogOut, PlusCircle, UploadCloud, User2 } from 'lucide-react'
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

    useEffect(() => {
        checkAuth()
    }, [checkAuth])

    useEffect(() => {
        if (!isAuthenticated) {
            router.push('/login')
        }
    }, [isAuthenticated, router])

    const projectIdFromPath = useMemo(() => {
        const match = pathname.match(/\/projects\/([^/]+)/)
        return match?.[1] || ''
    }, [pathname])

    const navItems = [
        { href: '/projects', label: t('layout.projects'), icon: FolderGit2 },
        { href: '/projects/new', label: t('layout.newProject'), icon: PlusCircle },
        { href: '/observability', label: t('layout.observability'), icon: ActivitySquare },
    ]

    const projectItems = projectIdFromPath
        ? [
              { href: `/projects/${projectIdFromPath}`, label: t('layout.overview'), icon: BarChart3 },
              { href: `/projects/${projectIdFromPath}/upload`, label: t('layout.upload'), icon: UploadCloud },
              { href: `/projects/${projectIdFromPath}/graph`, label: t('layout.graph'), icon: GitBranch },
              { href: `/projects/${projectIdFromPath}/files`, label: t('layout.files'), icon: FileCode2 },
          ]
        : []

    const handleLogout = () => {
        logout()
        router.push('/')
    }

    if (!isAuthenticated) {
        return (
            <div className="flex min-h-screen items-center justify-center">
                <div className="h-9 w-9 animate-spin rounded-full border-b-2 border-primary-600" />
            </div>
        )
    }

    return (
        <div className="mx-auto grid min-h-screen max-w-[1500px] grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-[240px_minmax(0,1fr)]">
            <aside className="app-shell p-3 sm:p-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3">
                    <Link href="/projects" className="flex items-center gap-2.5">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary-600 text-white">
                            <FolderGit2 className="h-4.5 w-4.5" />
                        </span>
                        <span>
                            <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{t('layout.workspace')}</span>
                            <span className="block text-base font-extrabold text-slate-900">Code Scalpel</span>
                        </span>
                    </Link>
                </div>

                <div className="mt-4">
                    <LanguageToggle />
                </div>

                <nav className="mt-4 space-y-1.5">
                    {navItems.map((item) => {
                        const active = pathname === item.href
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                                    active
                                        ? 'bg-primary-100 text-primary-800'
                                        : 'text-slate-700 hover:bg-slate-100'
                                }`}
                            >
                                <item.icon className="h-4 w-4" />
                                {item.label}
                            </Link>
                        )
                    })}
                </nav>

                {projectItems.length > 0 && (
                    <div className="mt-5">
                        <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-500">{t('layout.currentProject')}</p>
                        <nav className="mt-2 space-y-1.5">
                            {projectItems.map((item) => {
                                const active = pathname === item.href
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                                            active
                                                ? 'bg-primary-100 text-primary-800'
                                                : 'text-slate-700 hover:bg-slate-100'
                                        }`}
                                    >
                                        <item.icon className="h-4 w-4" />
                                        {item.label}
                                    </Link>
                                )
                            })}
                        </nav>
                    </div>
                )}

                <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{t('layout.signedInAs')}</p>
                    <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-800">
                        <User2 className="h-4 w-4 text-slate-500" />
                        {user?.display_name || user?.email}
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500">{user?.email}</p>
                    <Button variant="outline" size="sm" onClick={handleLogout} className="mt-3 w-full">
                        <LogOut className="mr-1.5 h-3.5 w-3.5" />
                        {t('layout.logOut')}
                    </Button>
                </div>
            </aside>

            <div className="app-shell flex min-h-[calc(100vh-2rem)] flex-col p-3 sm:p-5">
                {children}
            </div>
        </div>
    )
}
