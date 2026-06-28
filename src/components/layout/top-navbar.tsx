'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
    ChevronDown,
    LogOut,
    Menu,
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
import { useCodyStore } from '@/stores/useCodyStore'
import { CodyParrot, type CodyState } from '@/components/cody/CodyParrot'
import { Logo } from './logo'

const CODY_INLINE_SIZE = 40

export function TopNavbar() {
    const pathname = usePathname()
    const router = useRouter()
    const { user, isAuthenticated, logout } = useAuthStore()
    const { t, locale } = useI18n()
    const codyForm = useCodyStore((s) => s.form)
    const codyStream = useCodyStore((s) => s.stream)
    const summonCody = useCodyStore((s) => s.summon)
    const expandCody = useCodyStore((s) => s.expand)
    const setCodyLaunchAnchor = useCodyStore((s) => s.setLaunchAnchor)
    const codyLauncherRef = useRef<HTMLButtonElement | null>(null)
    const [mobileOpen, setMobileOpen] = useState(false)
    const [globalSearch, setGlobalSearch] = useState('')
    const [dark, setDark] = useState(false)
    const [expandedEditor, setExpandedEditor] = useState(false)
    const navItems = useMemo(
        () => getResolvedModuleNav().filter((item) => item.href !== '/skills'),
        [],
    )

    useEffect(() => {
        if (typeof document === 'undefined') return
        setDark(document.documentElement.classList.contains('dark'))
    }, [])

    useEffect(() => {
        if (typeof window === 'undefined') return
        setExpandedEditor(new URLSearchParams(window.location.search).get('expand') === '1')
    }, [pathname])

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

    const isEditor = pathname.startsWith('/codesets/') && pathname !== '/codesets'
    const inContainer = !(isEditor && expandedEditor)

    const navLinkClass = 'group flex items-center px-2 py-0.5 hover:text-indigo-700 dark:hover:text-gray-400'
    const codyState: CodyState =
        codyStream.status === 'connecting' || codyStream.status === 'streaming'
            ? 'thinking'
            : codyStream.status === 'done' && codyStream.result
              ? 'has-response'
              : 'idle'

    const syncCodyLaunchAnchor = useCallback(() => {
        const node = codyLauncherRef.current
        if (!node) return
        const rect = node.getBoundingClientRect()
        setCodyLaunchAnchor({
            left: Math.round(rect.left + rect.width / 2 - CODY_INLINE_SIZE / 2),
            top: Math.round(rect.top + rect.height / 2 - CODY_INLINE_SIZE / 2),
        })
    }, [setCodyLaunchAnchor])

    useEffect(() => {
        syncCodyLaunchAnchor()
        window.addEventListener('resize', syncCodyLaunchAnchor)
        return () => window.removeEventListener('resize', syncCodyLaunchAnchor)
    }, [syncCodyLaunchAnchor, pathname, mobileOpen])

    const handleCodyLauncherClick = (event: MouseEvent<HTMLButtonElement>) => {
        event.preventDefault()
        event.stopPropagation()
        syncCodyLaunchAnchor()
        if (codyForm === 'inline') {
            summonCody()
        } else if (codyForm === 'bar') {
            expandCody()
        }
        setMobileOpen(false)
    }
    const renderCodyLauncher = () => (
        <button
            ref={codyLauncherRef}
            type="button"
            onClick={handleCodyLauncherClick}
            onMouseDown={(event) => event.preventDefault()}
            aria-label={codyForm === 'inline' ? t('cody.summon') : t('cody.expandCody')}
            title={codyForm === 'inline' ? t('cody.summon') : t('cody.expandCody')}
            className="absolute left-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-gray-900/10 dark:focus:ring-gray-100/20"
        >
            <CodyParrot size={18} state={codyState} />
        </button>
    )

    return (
        <>
            <header className="flex-none border-b border-gray-100 dark:border-gray-800">
                <div className={inContainer ? 'container mx-auto flex h-16 items-center px-4' : 'flex h-16 w-full items-center px-4'}>
                    <div className="flex flex-1 items-center">
                        <Link href="/" className="mr-5 flex flex-none items-center lg:mr-6">
                            <Logo className="w-7 md:mr-2" />
                            <span className="hidden whitespace-nowrap text-lg font-bold md:block">
                                Code Scalpel
                            </span>
                        </Link>

                        <form onSubmit={submitGlobalSearch} className="relative mr-2 flex-1 sm:mr-4 lg:mr-6 lg:max-w-sm">
                            <input
                                autoComplete="off"
                                className="form-input-alt h-9 w-full pl-8 pr-3 focus:shadow-xl dark:bg-gray-950"
                                placeholder="Search codesets, files, symbols..."
                                spellCheck={false}
                                type="text"
                                value={globalSearch}
                                onChange={(event) => setGlobalSearch(event.target.value)}
                            />
                            {renderCodyLauncher()}
                        </form>
                    </div>

                    <nav aria-label="Main" className="ml-auto hidden lg:block">
                        <ul className="flex items-center space-x-2">
                            {navItems.map((item) => (
                                <li key={item.href}>
                                    <Link href={item.href} className={navLinkClass}>
                                        <span className={cn('inline-flex', item.activeIcon)}>
                                            <item.icon className="mr-1.5" />
                                        </span>
                                        {t(item.labelKey)}
                                    </Link>
                                </li>
                            ))}
                            <li>
                                <hr className="h-5 w-0.5 border-none bg-gray-100 dark:bg-gray-800" />
                            </li>
                            <li className="hidden xl:block">
                                <LanguageToggle className="scale-[0.92]" />
                            </li>
                            <li>
                                <button
                                    type="button"
                                    onClick={toggleDark}
                                    aria-label="Toggle theme"
                                    className="flex items-center px-2 py-0.5 text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-white"
                                >
                                    {dark ? (
                                        <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                            <circle cx="12" cy="12" r="4" fill="currentColor" />
                                            <path d="M12 2v2m0 16v2M4 12H2m20 0h-2M5 5l1.5 1.5M19 19l-1.5-1.5M19 5l-1.5 1.5M5 19l1.5-1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                                        </svg>
                                    ) : (
                                        <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                            <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" fill="currentColor" />
                                        </svg>
                                    )}
                                </button>
                            </li>
                            {isAuthenticated && user ? (
                                <li>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <button className="flex items-center px-2 py-0.5 hover:text-gray-500 dark:hover:text-gray-400">
                                                <span className="max-w-24 truncate">{user.display_name || user.email}</span>
                                                <ChevronDown className="ml-1 h-3 w-3 text-gray-400" />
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
                                </li>
                            ) : (
                                <>
                                    <li>
                                        <Link className="block cursor-pointer px-2 py-0.5 hover:text-gray-500 dark:hover:text-gray-400" href="/login">
                                            {t('home.signIn')}
                                        </Link>
                                    </li>
                                    <li>
                                        <Link
                                            className="rounded-full border border-transparent bg-gray-900 px-3 py-1 leading-none text-white hover:border-black hover:bg-white hover:text-black dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-900 dark:hover:text-white"
                                            href="/register"
                                        >
                                            {locale === 'zh' ? '注册' : 'Sign Up'}
                                        </Link>
                                    </li>
                                </>
                            )}
                        </ul>
                    </nav>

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
                            <input
                                autoComplete="off"
                                className="form-input-alt h-9 w-full pl-8 pr-3 dark:bg-gray-950"
                                placeholder="Search codesets, files, symbols..."
                                type="text"
                                value={globalSearch}
                                onChange={(event) => setGlobalSearch(event.target.value)}
                            />
                            {renderCodyLauncher()}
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
                                            'group flex items-center rounded-lg px-3 py-2 transition-colors',
                                            active ? 'bg-gray-50 text-gray-950 dark:bg-gray-900 dark:text-gray-100' : 'text-gray-800 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-900'
                                        )}
                                    >
                                        <span className={cn('inline-flex', item.activeIcon)}>
                                            <item.icon className="mr-2" />
                                        </span>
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
                                className="flex items-center px-2 py-0.5 text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-white"
                                aria-label="Toggle theme"
                            >
                                {dark ? (
                                    <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                        <circle cx="12" cy="12" r="4" fill="currentColor" />
                                        <path d="M12 2v2m0 16v2M4 12H2m20 0h-2M5 5l1.5 1.5M19 19l-1.5-1.5M19 5l-1.5 1.5M5 19l1.5-1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                                    </svg>
                                ) : (
                                    <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                        <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" fill="currentColor" />
                                    </svg>
                                )}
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
