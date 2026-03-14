'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
    ChevronDown,
    Database,
    FileText,
    FolderGit2,
    ListTodo,
    LogOut,
    Menu,
    Network,
    Search,
    User2,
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

export function TopNavbar() {
    const pathname = usePathname()
    const router = useRouter()
    const { user, logout } = useAuthStore()
    const { t } = useI18n()
    const [mobileOpen, setMobileOpen] = useState(false)

    const navItems = [
        { href: '/codesets', label: t('layout.codesets'), icon: FolderGit2 },
        { href: '/doc-templates', label: t('layout.docTemplates'), icon: FileText },
        { href: '/graph-templates', label: t('layout.graphTemplates'), icon: Network },
        { href: '/tasks', label: t('layout.tasks'), icon: ListTodo },
        { href: '/graph-db', label: t('layout.graphDb'), icon: Database },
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
            <header className="sticky top-0 z-50 flex h-14 items-center border-b bg-card">
                {/* Left: Logo */}
                <div className="flex items-center gap-2.5 pl-4 pr-6">
                    <Link href="/codesets" className="flex items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                            <Logo className="h-5 w-5" />
                        </div>
                        <span className="hidden text-sm font-semibold text-foreground sm:inline">Code Scalpel</span>
                    </Link>
                </div>

                {/* Center: Search (decorative) */}
                <div className="hidden flex-1 justify-center lg:flex">
                    <div className="relative w-full max-w-md">
                        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <input
                            type="text"
                            placeholder={t('common.search')}
                            className="h-8 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            readOnly
                        />
                    </div>
                </div>

                {/* Right: Nav items + Language + User */}
                <nav className="ml-auto hidden items-center gap-1 pr-2 lg:flex">
                    {navItems.map((item) => (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={cn(
                                'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                                isActive(item.href)
                                    ? 'bg-accent text-accent-foreground'
                                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                            )}
                        >
                            <item.icon className="h-3.5 w-3.5" />
                            <span>{item.label}</span>
                        </Link>
                    ))}

                    <div className="mx-1 h-5 w-px bg-border" />

                    <LanguageToggle />

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent">
                                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted">
                                    <User2 className="h-3.5 w-3.5 text-muted-foreground" />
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
                                <LogOut className="mr-2 h-4 w-4" />
                                {t('layout.logOut')}
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </nav>

                {/* Mobile hamburger */}
                <button
                    onClick={() => setMobileOpen(!mobileOpen)}
                    className="mr-3 flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent lg:hidden"
                >
                    {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </button>
            </header>

            {/* Mobile menu overlay */}
            {mobileOpen && (
                <div className="fixed inset-0 top-14 z-40 lg:hidden">
                    <div className="absolute inset-0 bg-background/80" onClick={() => setMobileOpen(false)} />
                    <nav className="relative border-b bg-card p-4 shadow-lg">
                        <div className="space-y-1">
                            {navItems.map((item) => (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    className={cn(
                                        'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                                        isActive(item.href)
                                            ? 'bg-accent text-accent-foreground'
                                            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                                    )}
                                >
                                    <item.icon className="h-4 w-4" />
                                    {item.label}
                                </Link>
                            ))}
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t pt-4">
                            <LanguageToggle />
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted">
                                            <User2 className="h-3.5 w-3.5 text-muted-foreground" />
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
                                        <LogOut className="mr-2 h-4 w-4" />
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
