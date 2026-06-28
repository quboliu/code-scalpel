'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Check, Menu, Palette, X } from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { CodyParrot, type CodyState } from '@/components/cody/CodyParrot'
import { AVATAR_CHANGED_EVENT, DEFAULT_AVATAR_STYLE, getAvatarStyle, type AvatarStyle } from '@/lib/avatar'
import { useI18n, type Locale } from '@/lib/i18n'
import {
    DEFAULT_MARKDOWN_THEME,
    MARKDOWN_THEME_OPTIONS,
    SITE_THEME_MODES,
    applySiteTheme,
    persistSiteTheme,
    readSiteThemeState,
    type MarkdownThemeId,
    type SiteThemeMode,
} from '@/lib/site-theme'
import { cn } from '@/lib/utils'
import { getResolvedModuleNav } from '@/platform/modules/nav'
import { useAuthStore } from '@/stores/useAuthStore'
import { useCodyStore } from '@/stores/useCodyStore'
import { Logo } from './logo'

const CODY_INLINE_SIZE = 40

const NAV_LABEL_BY_HREF: Record<string, string> = {
    '/codesets': 'nav.code',
    '/doc-collections': 'nav.articles',
    '/diagram-sets': 'nav.diagrams',
    '/tack': 'nav.tack',
    '/tasks': 'nav.monitor',
    '/market': 'nav.market',
    '/workbench': 'nav.studio',
}

function GlobeIcon() {
    return (
        <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
            <path d="M3 12h18" stroke="currentColor" strokeWidth="1.6" />
            <path
                d="M12 3c2.4 2.5 2.4 15.5 0 18M12 3c-2.4 2.5-2.4 15.5 0 18"
                stroke="currentColor"
                strokeWidth="1.6"
            />
        </svg>
    )
}

function AccountIcon() {
    return (
        <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="text-gray-400">
            <circle cx="12" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M5 20a7 7 0 0 1 14 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
    )
}

function SignOutIcon() {
    return (
        <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="text-gray-400">
            <path
                d="M15 12H4m0 0 3.5-3.5M4 12l3.5 3.5M14 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-2"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    )
}

export function TopNavbar() {
    const pathname = usePathname()
    const router = useRouter()
    const { user, isAuthenticated, logout } = useAuthStore()
    const { t, locale, setLocale } = useI18n()
    const codyForm = useCodyStore((s) => s.form)
    const codyStream = useCodyStore((s) => s.stream)
    const summonCody = useCodyStore((s) => s.summon)
    const expandCody = useCodyStore((s) => s.expand)
    const setCodyLaunchAnchor = useCodyStore((s) => s.setLaunchAnchor)
    const codyLauncherRef = useRef<HTMLButtonElement | null>(null)
    const [mobileOpen, setMobileOpen] = useState(false)
    const [globalSearch, setGlobalSearch] = useState('')
    const [dark, setDark] = useState(false)
    const [themeMode, setThemeMode] = useState<SiteThemeMode>('system')
    const [markdownTheme, setMarkdownTheme] = useState<MarkdownThemeId>(DEFAULT_MARKDOWN_THEME)
    const [themeMenuOpen, setThemeMenuOpen] = useState(false)
    const [expandedEditor, setExpandedEditor] = useState(false)
    const [userMenuOpen, setUserMenuOpen] = useState(false)
    const [avatarStyle, setAvatarStyle] = useState<AvatarStyle>(DEFAULT_AVATAR_STYLE)
    const navItems = useMemo(
        () => getResolvedModuleNav().filter((item) => item.href !== '/skills'),
        [],
    )

    useEffect(() => {
        if (typeof window === 'undefined') return

        const syncTheme = () => {
            const next = readSiteThemeState()
            const resolved = applySiteTheme(next)
            setThemeMode(next.mode)
            setMarkdownTheme(next.markdownTheme)
            setDark(resolved === 'dark')
        }

        syncTheme()
        const media = window.matchMedia?.('(prefers-color-scheme: dark)')
        media?.addEventListener('change', syncTheme)
        window.addEventListener('storage', syncTheme)
        return () => {
            media?.removeEventListener('change', syncTheme)
            window.removeEventListener('storage', syncTheme)
        }
    }, [])

    useEffect(() => {
        if (typeof window === 'undefined') return
        setExpandedEditor(new URLSearchParams(window.location.search).get('expand') === '1')
    }, [pathname])

    useEffect(() => {
        if (!userMenuOpen) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setUserMenuOpen(false)
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [userMenuOpen])

    useEffect(() => {
        if (!themeMenuOpen) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setThemeMenuOpen(false)
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [themeMenuOpen])

    useEffect(() => {
        if (!user?.email) {
            setAvatarStyle(DEFAULT_AVATAR_STYLE)
            return
        }
        const read = () => setAvatarStyle(getAvatarStyle(user.email))
        read()
        window.addEventListener(AVATAR_CHANGED_EVENT, read)
        return () => window.removeEventListener(AVATAR_CHANGED_EVENT, read)
    }, [user?.email])

    const handleLogout = () => {
        setUserMenuOpen(false)
        setMobileOpen(false)
        logout()
        router.push('/login')
    }

    const commitTheme = (mode: SiteThemeMode, nextMarkdownTheme = markdownTheme) => {
        persistSiteTheme(mode, nextMarkdownTheme)
        const resolved = applySiteTheme({ mode, markdownTheme: nextMarkdownTheme })
        setThemeMode(mode)
        setMarkdownTheme(nextMarkdownTheme)
        setDark(resolved === 'dark')
    }

    const toggleDark = () => {
        commitTheme(dark ? 'light' : 'dark')
    }

    const switchLang = () => {
        const next: Locale = locale === 'zh' ? 'en' : 'zh'
        setLocale(next)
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

    const navLabel = (href: string) => t(NAV_LABEL_BY_HREF[href] ?? 'nav.code')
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

    const renderLanguageButton = (className = 'flex items-center px-2 py-0.5 text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-white') => (
        <button
            type="button"
            onClick={switchLang}
            aria-label={t('nav.language')}
            title={locale === 'zh' ? 'English' : '中文'}
            className={className}
        >
            <GlobeIcon />
        </button>
    )

    const renderThemeIcon = () => (
        dark ? (
            <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="4" fill="currentColor" />
                <path d="M12 2v2m0 16v2M4 12H2m20 0h-2M5 5l1.5 1.5M19 19l-1.5-1.5M19 5l-1.5 1.5M5 19l1.5-1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
        ) : (
            <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" fill="currentColor" />
            </svg>
        )
    )

    const renderThemeToggleButton = (className = 'flex items-center px-2 py-0.5 text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-white') => (
        <button
            type="button"
            onClick={toggleDark}
            aria-label={t('nav.toggleTheme')}
            title={t('nav.toggleTheme')}
            className={className}
        >
            {renderThemeIcon()}
        </button>
    )

    const renderMarkdownThemePicker = () => (
        <div className="relative">
            <button
                type="button"
                onClick={() => setThemeMenuOpen((value) => !value)}
                aria-label={t('nav.markdownTheme')}
                aria-haspopup="menu"
                aria-expanded={themeMenuOpen}
                title={t('nav.markdownTheme')}
                className="flex items-center px-2 py-0.5 text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-white"
            >
                <Palette className="h-[1.1em] w-[1.1em]" />
            </button>
            {themeMenuOpen && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setThemeMenuOpen(false)} aria-hidden="true" />
                    <div
                        role="menu"
                        className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-gray-100 bg-white p-2 text-gray-700 shadow-lg dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200"
                    >
                        <div className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
                            {t('nav.appearance')}
                        </div>
                        <div className="mb-2 grid grid-cols-3 gap-1">
                            {SITE_THEME_MODES.map((mode) => (
                                <button
                                    key={mode}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={themeMode === mode}
                                    onClick={() => commitTheme(mode)}
                                    className={cn(
                                        'rounded-lg px-2 py-1.5 text-xs font-medium transition',
                                        themeMode === mode
                                            ? 'bg-gray-900 text-white dark:bg-gray-100 dark:text-gray-900'
                                            : 'text-gray-500 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800'
                                    )}
                                >
                                    {t(`nav.themeMode.${mode}`)}
                                </button>
                            ))}
                        </div>
                        <div className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
                            {t('nav.readingTheme')}
                        </div>
                        <div className="space-y-1">
                            {MARKDOWN_THEME_OPTIONS.map((option) => (
                                <button
                                    key={option.id}
                                    type="button"
                                    role="menuitemradio"
                                    aria-checked={markdownTheme === option.id}
                                    onClick={() => commitTheme(themeMode, option.id)}
                                    className={cn(
                                        'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition',
                                        markdownTheme === option.id
                                            ? 'bg-gray-50 text-gray-950 dark:bg-gray-800 dark:text-gray-100'
                                            : 'text-gray-600 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-gray-800'
                                    )}
                                >
                                    <span className="flex -space-x-1">
                                        {option.swatches.map((swatch) => (
                                            <span
                                                key={swatch}
                                                className="h-4 w-4 rounded-full border border-white shadow-sm ring-1 ring-black/10 dark:border-gray-900 dark:ring-white/10"
                                                style={{ backgroundColor: swatch }}
                                            />
                                        ))}
                                    </span>
                                    <span className="min-w-0 flex-1 truncate">{t(option.labelKey)}</span>
                                    {markdownTheme === option.id && <Check className="h-3.5 w-3.5 flex-none" />}
                                </button>
                            ))}
                        </div>
                    </div>
                </>
            )}
        </div>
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
                                placeholder={t('nav.search')}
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
                                        {navLabel(item.href)}
                                    </Link>
                                </li>
                            ))}
                            <li>
                                <hr className="h-5 w-0.5 border-none bg-gray-100 dark:bg-gray-800" />
                            </li>
                            <li>{renderLanguageButton()}</li>
                            <li>{renderThemeToggleButton()}</li>
                            <li>{renderMarkdownThemePicker()}</li>
                            {isAuthenticated && user ? (
                                <li className="relative ml-1">
                                    <button
                                        type="button"
                                        onClick={() => setUserMenuOpen((value) => !value)}
                                        aria-label={t('nav.userMenu')}
                                        aria-haspopup="menu"
                                        aria-expanded={userMenuOpen}
                                        className="flex h-7 w-7 items-center justify-center rounded-full ring-1 ring-black/5 transition hover:ring-2 hover:ring-black/10 dark:ring-white/10"
                                    >
                                        <Avatar email={user.email} name={user.display_name} style={avatarStyle} size={28} />
                                    </button>
                                    {userMenuOpen && (
                                        <>
                                            <div className="fixed inset-0 z-40" onClick={() => setUserMenuOpen(false)} aria-hidden="true" />
                                            <div
                                                role="menu"
                                                className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-gray-100 bg-white py-2 text-gray-700 shadow-lg dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200"
                                            >
                                                <div className="px-4 pb-2 pt-1">
                                                    <div className="text-xs text-gray-400 dark:text-gray-500">{t('nav.profile')}</div>
                                                    <div className="mt-1.5 flex items-center gap-2.5">
                                                        <Avatar email={user.email} name={user.display_name} style={avatarStyle} size={36} />
                                                        <div className="min-w-0">
                                                            <div className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                                                                {user.display_name || user.email}
                                                            </div>
                                                            <div className="truncate text-xs text-gray-500 dark:text-gray-400">{user.email}</div>
                                                        </div>
                                                    </div>
                                                </div>
                                                <hr className="my-1 border-gray-100 dark:border-gray-800" />
                                                <Link
                                                    href="/account"
                                                    role="menuitem"
                                                    onClick={() => setUserMenuOpen(false)}
                                                    className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                                                >
                                                    <AccountIcon />
                                                    {t('nav.account')}
                                                </Link>
                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={handleLogout}
                                                    className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                                                >
                                                    <SignOutIcon />
                                                    {t('nav.signOut')}
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </li>
                            ) : (
                                <>
                                    <li>
                                        <Link className="block cursor-pointer px-2 py-0.5 hover:text-gray-500 dark:hover:text-gray-400" href="/login">
                                            {t('nav.login')}
                                        </Link>
                                    </li>
                                    <li>
                                        <Link
                                            className="rounded-full border border-transparent bg-gray-900 px-3 py-1 leading-none text-white hover:border-black hover:bg-white hover:text-black dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-900 dark:hover:text-white"
                                            href="/register"
                                        >
                                            {t('nav.signup')}
                                        </Link>
                                    </li>
                                </>
                            )}
                        </ul>
                    </nav>

                    <button
                        type="button"
                        onClick={() => setMobileOpen(!mobileOpen)}
                        className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-900 lg:hidden"
                        aria-label="Menu"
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
                                placeholder={t('nav.search')}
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
                                        {navLabel(item.href)}
                                    </Link>
                                )
                            })}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-3 border-t border-gray-100 pt-3 dark:border-gray-800">
                            <div className="flex items-center gap-1">
                                {renderLanguageButton()}
                                {renderThemeToggleButton()}
                                {renderMarkdownThemePicker()}
                            </div>
                            {isAuthenticated && user ? (
                                <div className="flex min-w-0 items-center gap-2">
                                    <Link
                                        href="/account"
                                        onClick={() => setMobileOpen(false)}
                                        className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-base leading-6 hover:bg-gray-50 dark:hover:bg-gray-900"
                                    >
                                        <Avatar email={user.email} name={user.display_name} style={avatarStyle} size={28} />
                                        <span className="max-w-32 truncate text-base leading-6 text-foreground">{user.display_name || user.email}</span>
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={handleLogout}
                                        className="flex items-center px-2 py-0.5 text-sm text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-white"
                                    >
                                        {t('nav.signOut')}
                                    </button>
                                </div>
                            ) : (
                                <Link
                                    href="/login"
                                    onClick={() => setMobileOpen(false)}
                                    className="rounded-lg px-3 py-2 text-[15px] font-medium leading-6 text-foreground hover:bg-muted"
                                >
                                    {t('nav.login')}
                                </Link>
                            )}
                        </div>
                    </nav>
                </div>
            )}
        </>
    )
}
