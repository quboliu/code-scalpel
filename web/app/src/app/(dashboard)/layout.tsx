'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
    ActivitySquare,
    BarChart3,
    ChevronDown,
    FileCode2,
    FolderGit2,
    GitBranch,
    LayoutTemplate,
    LogOut,
    Menu,
    PanelLeftClose,
    PanelLeftOpen,
    PlusCircle,
    Sparkles,
    UploadCloud,
    User2,
    X,
} from 'lucide-react'
import { useAuthStore } from '@/stores/useAuthStore'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { LanguageToggle } from '@/components/ui/language-toggle'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useI18n } from '@/lib/i18n'
import { cn } from '@/lib/utils'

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
    const [mobileOpen, setMobileOpen] = useState(false)
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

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

    useEffect(() => {
        setMobileOpen(false)
    }, [pathname])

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
            <div className="flex min-h-screen items-center justify-center bg-background">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
            </div>
        )
    }

    const sidebarContent = (
        <>
            <div className={cn('flex h-14 items-center border-b', sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-4')}>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <FolderGit2 className="h-4 w-4" />
                </div>
                {!sidebarCollapsed && (
                    <Link href="/projects" className="text-sm font-semibold text-foreground">
                        Code Scalpel
                    </Link>
                )}
                {!sidebarCollapsed && (
                    <button
                        onClick={() => setSidebarCollapsed(true)}
                        className="ml-auto inline-flex items-center rounded p-1 text-muted-foreground hover:text-foreground transition-colors"
                        title={t('layout.workspace')}
                    >
                        <PanelLeftClose className="h-3.5 w-3.5" />
                    </button>
                )}
            </div>

            {sidebarCollapsed && (
                <div className="flex justify-center py-3">
                    <button
                        onClick={() => setSidebarCollapsed(false)}
                        className="inline-flex items-center rounded p-1 text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <PanelLeftOpen className="h-4 w-4" />
                    </button>
                </div>
            )}

            <div className={cn('flex-1 overflow-y-auto py-4', sidebarCollapsed ? 'px-1.5' : 'px-3')}>
                <div className="space-y-1">
                    {!sidebarCollapsed && (
                        <p className="mb-2 px-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                            {t('layout.workspace')}
                        </p>
                    )}
                    {navItems.map((item) => {
                        const active = pathname === item.href
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                title={sidebarCollapsed ? item.label : undefined}
                                className={cn(
                                    'flex items-center rounded-md text-sm font-medium transition-colors',
                                    sidebarCollapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2 py-1.5',
                                    active
                                        ? 'bg-accent text-accent-foreground'
                                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                                )}
                            >
                                <item.icon className="h-4 w-4 shrink-0" />
                                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                            </Link>
                        )
                    })}
                </div>

                {projectItems.length > 0 && (
                    <div className="mt-6 space-y-1">
                        {!sidebarCollapsed && (
                            <p className="mb-2 px-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                {t('layout.currentProject')}
                            </p>
                        )}
                        {sidebarCollapsed && <Separator className="my-2" />}
                        {projectItems.map((item) => {
                            const active = pathname === item.href
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    title={sidebarCollapsed ? item.label : undefined}
                                    className={cn(
                                        'flex items-center rounded-md text-sm font-medium transition-colors',
                                        sidebarCollapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2 py-1.5',
                                        active
                                            ? 'bg-accent text-accent-foreground'
                                            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                                    )}
                                >
                                    <item.icon className="h-4 w-4 shrink-0" />
                                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                                </Link>
                            )
                        })}
                    </div>
                )}
            </div>

            <div className={cn('border-t py-3', sidebarCollapsed ? 'px-1.5' : 'px-3')}>
                {!sidebarCollapsed && <LanguageToggle />}
                {!sidebarCollapsed && <Separator className="my-2" />}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button className={cn(
                            'flex w-full items-center rounded-md text-left text-sm transition-colors hover:bg-accent',
                            sidebarCollapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2 py-1.5'
                        )}>
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted">
                                <User2 className="h-3.5 w-3.5 text-muted-foreground" />
                            </div>
                            {!sidebarCollapsed && (
                                <>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-foreground">
                                            {user?.display_name || user?.email}
                                        </p>
                                        <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                                    </div>
                                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                </>
                            )}
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" side="top" className="w-56">
                        <DropdownMenuLabel>
                            <p className="text-sm font-medium">{user?.display_name || user?.email}</p>
                            <p className="text-xs font-normal text-muted-foreground">{user?.email}</p>
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {sidebarCollapsed && (
                            <DropdownMenuItem>
                                <LanguageToggle />
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                            <LogOut className="mr-2 h-4 w-4" />
                            {t('layout.logOut')}
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </>
    )

    return (
        <div className="flex h-[100dvh] bg-background">
            <aside className={cn('hidden shrink-0 flex-col border-r bg-card lg:flex transition-all duration-200', sidebarCollapsed ? 'w-[52px]' : 'w-60')}>
                {sidebarContent}
            </aside>

            <div className="flex flex-1 flex-col overflow-hidden">
                <header className="flex h-14 items-center gap-3 border-b px-4 lg:hidden">
                    <button
                        onClick={() => setMobileOpen(!mobileOpen)}
                        className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent"
                    >
                        {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                    </button>
                    <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                            <FolderGit2 className="h-3.5 w-3.5" />
                        </div>
                        <span className="text-sm font-semibold">Code Scalpel</span>
                    </div>
                </header>

                {mobileOpen && (
                    <div className="absolute inset-0 top-14 z-40 lg:hidden">
                        <div className="absolute inset-0 bg-background/80" onClick={() => setMobileOpen(false)} />
                        <aside className="relative flex h-full w-60 flex-col border-r bg-card shadow-lg">
                            {sidebarContent}
                        </aside>
                    </div>
                )}

                <main className="flex-1 overflow-auto p-4 sm:p-6">
                    {children}
                </main>
            </div>
        </div>
    )
}
