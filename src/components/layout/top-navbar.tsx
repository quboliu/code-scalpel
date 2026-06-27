'use client'

import { useState } from 'react'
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
import { Logo } from './logo'

export function TopNavbar() {
    const pathname = usePathname()
    const router = useRouter()
    const { user, isAuthenticated, logout } = useAuthStore()
    const { t } = useI18n()
    const [mobileOpen, setMobileOpen] = useState(false)
    const navItems = getResolvedModuleNav()

    const handleLogout = () => {
        logout()
        router.push('/')
    }

    const isActive = (href: string) => {
        if (href === '/codesets') {
            return pathname === '/codesets' || pathname.startsWith('/codesets/')
        }
        return pathname === href || pathname.startsWith(href + '/')
    }

    return (
        <>
            <header className="sticky top-0 z-50 border-b border-black/[0.06] bg-white/90 backdrop-blur-md">
                <div className="flex h-16 w-full items-center px-4 sm:px-6 lg:px-8 2xl:px-16">
                    {/* Left: Logo */}
                    <div className="flex items-center gap-2.5 pr-3 lg:pr-1">
                        <Link href="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-80">
                            <Logo className="h-10 w-10 shrink-0" />
                            <span className="hidden text-lg font-bold leading-7 text-black sm:inline">Code Scalpel</span>
                        </Link>
                    </div>

                    {/* Cody（全局智能体）由 components/cody/Cody.tsx 以悬浮 overlay 渲染，
                        inline 栖木锚定在此 navbar 左区，不再在导航栏内嵌图标 */}

                    {/* Separator */}
                    <div className="mx-1 hidden h-5 w-px bg-border/50 lg:block" />

                    {/* Center: Nav items (HuggingFace style - horizontal list) */}
                    <nav className="ml-auto hidden items-center gap-0.5 lg:flex">
                        {navItems.map((item) => {
                            const active = isActive(item.href)

                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={cn(
                                        'group flex items-center rounded px-2 py-0.5 [font-family:var(--font-nav)] text-sm font-medium leading-5 tracking-normal transition-colors',
                                        active ? item.activeText : cn('text-black', item.hoverText)
                                    )}
                                >
                                    <item.icon
                                        className={cn(
                                            'mr-1.5 h-4 w-4 shrink-0 text-gray-400 transition-colors',
                                            active ? item.activeIcon : item.iconHover
                                        )}
                                    />
                                    <span>{t(item.labelKey)}</span>
                                </Link>
                            )
                        })}
                    </nav>

                    {/* Right: Language + User */}
                    <div className="ml-6 hidden items-center gap-2 lg:flex">
                        <LanguageToggle />

                        <div className="mx-1 h-4 w-px bg-border" />

                        {isAuthenticated && user ? (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-base leading-6 transition-colors hover:bg-muted">
                                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-neutral-900 text-white">
                                            <span className="text-[10px] font-bold">
                                                {(user.display_name || user.email || 'U')[0].toUpperCase()}
                                            </span>
                                        </div>
                                        <ChevronDown className="h-3 w-3 text-muted-foreground" />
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
                                className="rounded-lg px-2.5 py-1.5 text-[15px] font-medium leading-6 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                                {t('home.signIn')}
                            </Link>
                        )}
                    </div>

                    {/* Mobile hamburger */}
                    <button
                        onClick={() => setMobileOpen(!mobileOpen)}
                        className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted lg:hidden"
                    >
                        {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                    </button>
                </div>
            </header>

            {/* Mobile menu overlay */}
            {mobileOpen && (
                <div className="fixed inset-0 top-12 z-40 lg:hidden">
                    <div className="absolute inset-0 bg-foreground/20 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
                    <nav className="relative border-b bg-background p-3 shadow-lg">
                        <div className="space-y-0.5">
                            {navItems.map((item) => {
                                const active = isActive(item.href)

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setMobileOpen(false)}
                                        className={cn(
                                            'group flex items-center rounded-lg px-3 py-2 text-[15px] font-medium leading-6 transition-colors',
                                            active ? cn('bg-muted/70', item.activeText) : cn('text-black hover:bg-muted', item.hoverText)
                                        )}
                                    >
                                        <item.icon
                                            className={cn(
                                                'mr-2 h-4 w-4 shrink-0 text-gray-400 transition-colors',
                                                active ? item.activeIcon : item.iconHover
                                            )}
                                        />
                                        {t(item.labelKey)}
                                    </Link>
                                )
                            })}
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t pt-3">
                            <LanguageToggle />
                            {isAuthenticated && user ? (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-base leading-6 hover:bg-muted">
                                            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-neutral-900 text-white">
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
