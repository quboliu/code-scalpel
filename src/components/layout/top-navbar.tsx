'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
    ChevronDown,
    LogOut,
    Menu,
    Moon,
    Search,
    Sun,
    X,
} from 'lucide-react'
import { useAuthStore } from '@/stores/useAuthStore'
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
import { getResolvedModuleNav } from '@/platform/modules/nav'
import { Logo } from './logo'

export function TopNavbar() {
    const pathname = usePathname()
    const router = useRouter()
    const { user, isAuthenticated, logout } = useAuthStore()
    const { t } = useI18n()
    const [mobileOpen, setMobileOpen] = useState(false)
    const [globalSearch, setGlobalSearch] = useState('')
    const [dark, setDark] = useState(false)
    const navItems = useMemo(
        () => getResolvedModuleNav().filter((item) => item.href !== '/skills'),
        [],
    )

    useEffect(() => {
        if (typeof document === 'undefined') return
        setDark(document.documentElement.classList.contains('dark'))
    }, [])

    const handleLogout = () => {
        logout()
        router.push('/')
    }

    const toggleDark = () => {
        const next = !dark
        setDark(next)
        document.documentElement.classList.toggle('dark', next)
    }

    const submitGlobalSearch = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        const q = globalSearch.trim()
        if (!q) return
        router.push(`/market?q=${encodeURIComponent(q)}`)
        setMobileOpen(false)
    }

    const isActive = (item: typeof navItems[number]) => {
        if (item.exact) return pathname === item.href
        return pathname === item.href || pathname.startsWith(`${item.href}/`)
    }

    return (
        <>
            <header className="sticky top-0 z-50 flex-none border-b border-gray-100 bg-white/95 backdrop-blur dark:border-gray-800 dark:bg-gray-950/95">
                <div className="container mx-auto flex h-16 items-center px-4">
                    <div className="flex min-w-0 flex-1 items-center">
                        <Link href="/" className="mr-5 flex flex-none items-center transition-opacity hover:opacity-80 lg:mr-6">
                            <Logo className="w-7 shrink-0 md:mr-2" />
                            <span className="hidden whitespace-nowrap text-lg font-bold leading-7 text-gray-950 dark:text-gray-100 md:block">
                                Code Scalpel
                            </span>
                        </Link>

                        <form onSubmit={submitGlobalSearch} className="relative mr-2 hidden flex-1 sm:mr-4 sm:block lg:mr-6 lg:max-w-sm">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                            <input
                                autoComplete="off"
                                className="form-input-alt h-9 w-full bg-white pl-8 pr-3 text-sm text-gray-900 transition focus:shadow-xl dark:bg-gray-950 dark:text-gray-100"
                                placeholder="Search codesets, assets, skills..."
                                spellCheck={false}
                                type="search"
                                value={globalSearch}
                                onChange={(event) => setGlobalSearch(event.target.value)}
                            />
                        </form>
                    </div>

                    <nav className="ml-auto hidden items-center gap-0.5 lg:flex">
                        {navItems.map((item) => {
                            const active = isActive(item)

                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={cn(
                                        'group flex items-center px-2 py-0.5 [font-family:var(--font-nav)] text-sm font-medium leading-5 tracking-normal transition-colors',
                                        active ? item.activeText : cn('text-gray-800 dark:text-gray-200', item.hoverText)
                                    )}
                                >
                                    <item.icon
                                        className={cn(
                                            'mr-1.5 h-4 w-4 shrink-0 text-gray-400 transition-colors dark:text-gray-500',
                                            active ? item.activeIcon : item.iconHover
                                        )}
                                    />
                                    <span>{t(item.labelKey)}</span>
                                </Link>
                            )
                        })}
                    </nav>

                    <div className="ml-6 hidden items-center gap-2 lg:flex">
                        <LanguageToggle />

                        <button
                            type="button"
                            onClick={toggleDark}
                            aria-label={dark ? 'Use light theme' : 'Use dark theme'}
                            title={dark ? 'Use light theme' : 'Use dark theme'}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700 dark:text-gray-300 dark:hover:bg-gray-900 dark:hover:text-white"
                        >
                            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                        </button>

                        <div className="mx-1 h-5 w-0.5 bg-gray-100 dark:bg-gray-800" />

                        {isAuthenticated && user ? (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-base leading-6 transition-colors hover:bg-gray-50 dark:hover:bg-gray-900">
                                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900">
                                            <span className="text-[10px] font-bold">
                                                {(user.display_name || user.email || 'U')[0].toUpperCase()}
                                            </span>
                                        </div>
                                        <ChevronDown className="h-3 w-3 text-gray-400" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                    <DropdownMenuLabel>
                                        <p className="text-sm font-medium">{user.display_name || user.email}</p>
                                        <p className="text-xs font-normal text-muted-foreground">{user.email}</p>
                                    </DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                                        <LogOut className="mr-2 h-3.5 w-3.5" />
                                        {t('layout.logOut')}
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        ) : (
                            <Link
                                href="/login"
                                className="rounded-lg px-2.5 py-1.5 text-[15px] font-medium leading-6 text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-900 dark:hover:text-white"
                            >
                                {t('home.signIn')}
                            </Link>
                        )}
                    </div>

                    {/* Mobile hamburger */}
                    <button
                        onClick={() => setMobileOpen(!mobileOpen)}
                        className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-900 lg:hidden"
                    >
                        {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                    </button>
                </div>
            </header>

            {mobileOpen && (
                <div className="fixed inset-0 top-16 z-40 lg:hidden">
                    <div className="absolute inset-0 bg-foreground/20 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
                    <nav className="relative border-b border-gray-100 bg-white p-3 shadow-lg dark:border-gray-800 dark:bg-gray-950">
                        <form onSubmit={submitGlobalSearch} className="relative mb-3">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                            <input
                                autoComplete="off"
                                className="form-input-alt h-9 w-full bg-white pl-8 pr-3 text-sm dark:bg-gray-950"
                                placeholder="Search codesets, assets, skills..."
                                type="search"
                                value={globalSearch}
                                onChange={(event) => setGlobalSearch(event.target.value)}
                            />
                        </form>
                        <div className="space-y-0.5">
                            {navItems.map((item) => {
                                const active = isActive(item)

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setMobileOpen(false)}
                                        className={cn(
                                            'group flex items-center rounded-lg px-3 py-2 text-[15px] font-medium leading-6 transition-colors',
                                            active ? cn('bg-gray-50 dark:bg-gray-900', item.activeText) : cn('text-gray-800 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-900', item.hoverText)
                                        )}
                                    >
                                        <item.icon
                                            className={cn(
                                                'mr-2 h-4 w-4 shrink-0 text-gray-400 transition-colors dark:text-gray-500',
                                                active ? item.activeIcon : item.iconHover
                                            )}
                                        />
                                        {t(item.labelKey)}
                                    </Link>
                                )
                            })}
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3 dark:border-gray-800">
                            <LanguageToggle />
                            <button
                                type="button"
                                onClick={toggleDark}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-900"
                                aria-label={dark ? 'Use light theme' : 'Use dark theme'}
                            >
                                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                            </button>
                            {isAuthenticated && user ? (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-base leading-6 hover:bg-gray-50 dark:hover:bg-gray-900">
                                            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900">
                                                <span className="text-[10px] font-bold">
                                                    {(user.display_name || user.email || 'U')[0].toUpperCase()}
                                                </span>
                                            </div>
                                            <span className="text-base leading-6 text-foreground">{user.display_name || user.email}</span>
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-56">
                                        <DropdownMenuLabel>
                                            <p className="text-sm font-medium">{user.display_name || user.email}</p>
                                            <p className="text-xs font-normal text-muted-foreground">{user.email}</p>
                                        </DropdownMenuLabel>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                                            <LogOut className="mr-2 h-3.5 w-3.5" />
                                            {t('layout.logOut')}
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            ) : (
                                <Link
                                    href="/login"
                                    onClick={() => setMobileOpen(false)}
                                    className="rounded-lg px-3 py-2 text-[15px] font-medium leading-6 text-foreground hover:bg-muted"
                                >
                                    {t('home.signIn')}
                                </Link>
                            )}
                        </div>
                    </nav>
                </div>
            )}
        </>
    )
}
