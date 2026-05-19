'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
    BookOpen,
    Bot,
    ChevronDown,
    ClipboardList,
    FileText,
    FolderGit2,
    ListTodo,
    LogOut,
    Menu,
    Network,
    PenTool,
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
import { AdvisorIcon } from '@/components/advisor/advisor-icon'

export function TopNavbar() {
    const pathname = usePathname()
    const router = useRouter()
    const { user, logout } = useAuthStore()
    const { t } = useI18n()
    const [mobileOpen, setMobileOpen] = useState(false)

    const navItems = [
        { href: '/codesets', label: t('layout.codesets'), icon: FolderGit2 },
        { href: '/doc-collections', label: t('layout.docCollections'), icon: BookOpen },
        // templates → diagram-sets 融合 M5（task 202605182307）：
        // 移除旧 /graph-templates 入口，统一指向 /diagram-sets。
        // /graph-templates 路由仍保留并 server-side redirect，保留旧书签可用。
        { href: '/diagram-sets', label: t('layout.graphTemplates'), icon: Network },
        { href: '/analysis-templates', label: t('layout.analysisTemplates'), icon: ClipboardList },
        { href: '/agent-workbench', label: t('layout.agentWorkbench'), icon: Bot },
        { href: '/tasks', label: t('layout.tasks'), icon: ListTodo },
        { href: '/draw', label: t('layout.draw'), icon: PenTool },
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
            <header className="sticky top-0 z-50 flex h-14 items-center border-b border-border/50 bg-white shadow-[0_1px_0_rgba(0,0,0,0.04)]">
                {/* Left: Logo */}
                <div className="flex items-center gap-2.5 pl-4 pr-6 lg:pl-6">
                    <Link href="/codesets" className="flex items-center gap-2 transition-opacity hover:opacity-80">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-foreground text-background">
                            <Logo className="h-4 w-4" />
                        </div>
                        <span className="hidden text-sm font-semibold text-foreground sm:inline">Code Scalpel</span>
                    </Link>
                </div>

                {/* Advisor icon */}
                <AdvisorIcon />

                {/* Separator */}
                <div className="mx-1 h-5 w-px bg-border/50 hidden lg:block" />

                {/* Center: Nav items (HuggingFace style - horizontal list) */}
                <nav className="hidden items-center gap-0.5 lg:flex">
                    {navItems.map((item) => (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                                'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-all duration-150',
                                isActive(item.href)
                                    ? 'bg-foreground/[0.06] font-medium text-foreground'
                                    : 'font-normal text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <item.icon className="h-3.5 w-3.5" />
                            <span>{item.label}</span>
                        </Link>
                    ))}
                </nav>

                {/* Right: Language + User */}
                <div className="ml-auto hidden items-center gap-2 pr-4 lg:flex lg:pr-6">
                    <LanguageToggle />

                    <div className="mx-1 h-4 w-px bg-border" />

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-muted">
                                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-yellow-400 to-amber-500 text-white">
                                    <span className="text-[10px] font-bold">
                                        {(user?.display_name || user?.email || 'U')[0].toUpperCase()}
                                    </span>
                                </div>
                                <ChevronDown className="h-3 w-3 text-muted-foreground" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuLabel>
                                <p className="text-sm font-medium">{user?.display_name || user?.email}</p>
                                <p className="text-xs font-normal text-muted-foreground">{user?.email}</p>
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                                <LogOut className="mr-2 h-3.5 w-3.5" />
                                {t('layout.logOut')}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                {/* Mobile hamburger */}
                <button
                    onClick={() => setMobileOpen(!mobileOpen)}
                    className="mr-3 flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted lg:hidden"
                >
                    {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>
            </header>

            {/* Mobile menu overlay */}
            {mobileOpen && (
                <div className="fixed inset-0 top-12 z-40 lg:hidden">
                    <div className="absolute inset-0 bg-foreground/20 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
                    <nav className="relative border-b bg-background p-3 shadow-lg">
                        <div className="space-y-0.5">
                            {navItems.map((item) => (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    className={cn(
                                        'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors',
                                        isActive(item.href)
                                            ? 'bg-foreground/[0.06] font-medium text-foreground'
                                            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                                    )}
                                >
                                    <item.icon className="h-4 w-4" />
                                    {item.label}
                                </Link>
                            ))}
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t pt-3">
                            <LanguageToggle />
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-yellow-400 to-amber-500 text-white">
                                            <span className="text-[10px] font-bold">
                                                {(user?.display_name || user?.email || 'U')[0].toUpperCase()}
                                            </span>
                                        </div>
                                        <span className="text-sm text-foreground">{user?.display_name || user?.email}</span>
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                    <DropdownMenuLabel>
                                        <p className="text-sm font-medium">{user?.display_name || user?.email}</p>
                                        <p className="text-xs font-normal text-muted-foreground">{user?.email}</p>
                                    </DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                                        <LogOut className="mr-2 h-3.5 w-3.5" />
                                        {t('layout.logOut')}
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </nav>
                </div>
            )}
        </>
    )
}
