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
import { Logo } from './logo'
import {
    ArticleNavIcon,
    CodeNavIcon,
    DiagramNavIcon,
    MarketNavIcon,
    SkillsNavIcon,
    TackNavIcon,
    TasksNavIcon,
    WorkbenchNavIcon,
    type NavIconComponent,
} from './hf-nav-icons'

type NavItem = {
    href: string
    label: string
    icon: NavIconComponent
    hoverText: string
    iconHover: string
    activeText: string
    activeIcon: string
}

export function TopNavbar() {
    const pathname = usePathname()
    const router = useRouter()
    const { user, isAuthenticated, logout } = useAuthStore()
    const { t } = useI18n()
    const [mobileOpen, setMobileOpen] = useState(false)

    const navItems: NavItem[] = [
        {
            href: '/codesets',
            label: t('layout.codesets'),
            icon: CodeNavIcon,
            hoverText: 'hover:text-indigo-700',
            iconHover: 'group-hover:text-indigo-500',
            activeText: 'text-indigo-700',
            activeIcon: 'text-indigo-500',
        },
        {
            href: '/doc-collections',
            label: t('layout.docCollections'),
            icon: ArticleNavIcon,
            hoverText: 'hover:text-yellow-700',
            iconHover: 'group-hover:text-yellow-500',
            activeText: 'text-yellow-700',
            activeIcon: 'text-yellow-500',
        },
        // templates → diagram-sets 融合 M5（task 202605182307）：
        // 旧图模板兼容路由已删除，统一指向 /diagram-sets。
        {
            href: '/diagram-sets',
            label: t('layout.graphTemplates'),
            icon: DiagramNavIcon,
            hoverText: 'hover:text-blue-700',
            iconHover: 'group-hover:text-blue-500',
            activeText: 'text-blue-700',
            activeIcon: 'text-blue-500',
        },
        {
            href: '/skills',
            label: t('layout.skills'),
            icon: SkillsNavIcon,
            hoverText: 'hover:text-red-700',
            iconHover: 'group-hover:text-red-500',
            activeText: 'text-red-700',
            activeIcon: 'text-red-500',
        },
        {
            href: '/tack',
            label: t('layout.tack'),
            icon: TackNavIcon,
            hoverText: 'hover:text-blue-800',
            iconHover: 'group-hover:text-blue-600',
            activeText: 'text-blue-800',
            activeIcon: 'text-blue-600',
        },
        {
            href: '/tasks',
            label: t('layout.tasks'),
            icon: TasksNavIcon,
            hoverText: 'hover:text-purple-700',
            iconHover: 'group-hover:text-purple-500',
            activeText: 'text-purple-700',
            activeIcon: 'text-purple-500',
        },
        // Phase B（资产模型）：移除 /studio 顶导航——「我的资产」已由 per-type 资产模块
        // (codesets/doc-collections/diagram-sets/skills) 承载，社区浏览在 Market；
        // Bucket（草稿盘）作为 Workbench 背后的存储，后续 Phase 接入，不占顶导航。
        {
            href: '/market',
            label: t('layout.market'),
            icon: MarketNavIcon,
            hoverText: 'hover:text-pink-700',
            iconHover: 'group-hover:text-pink-500',
            activeText: 'text-pink-700',
            activeIcon: 'text-pink-500',
        },
        {
            href: '/workbench',
            label: t('layout.workbench'),
            icon: WorkbenchNavIcon,
            hoverText: 'hover:text-gray-900',
            iconHover: 'group-hover:text-gray-700',
            activeText: 'text-gray-900',
            activeIcon: 'text-gray-700',
        },
    ]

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
                                    <span>{item.label}</span>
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
                                    {item.label}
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
