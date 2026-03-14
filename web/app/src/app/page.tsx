'use client'

import Link from 'next/link'
import { ArrowRight, Boxes, Braces, Database, GitBranch, Radar, ShieldCheck, Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { LanguageToggle } from '@/components/ui/language-toggle'
import { useI18n } from '@/lib/i18n'

export default function HomePage() {
    const { t } = useI18n()

    const capabilities = [
        {
            title: t('home.capabilities.graph.title'),
            desc: t('home.capabilities.graph.desc'),
            icon: GitBranch,
        },
        {
            title: t('home.capabilities.worker.title'),
            desc: t('home.capabilities.worker.desc'),
            icon: Workflow,
        },
        {
            title: t('home.capabilities.intelligence.title'),
            desc: t('home.capabilities.intelligence.desc'),
            icon: Radar,
        },
    ]

    const metrics = [
        { label: t('home.metrics.coreServices.label'), value: t('home.metrics.coreServices.value') },
        { label: t('home.metrics.graphStore.label'), value: t('home.metrics.graphStore.value') },
        { label: t('home.metrics.queuePattern.label'), value: t('home.metrics.queuePattern.value') },
        { label: t('home.metrics.frontendStack.label'), value: t('home.metrics.frontendStack.value') },
    ]

    return (
        <main className="min-h-screen bg-background">
            <header className="flex h-12 items-center justify-between border-b border-border/60 px-6">
                <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-foreground text-background">
                        <GitBranch className="h-3.5 w-3.5" />
                    </div>
                    <span className="text-sm font-semibold text-foreground">Code Scalpel</span>
                </div>
                <LanguageToggle />
            </header>

            <div className="mx-auto max-w-4xl px-6 py-20">
                <section className="text-center">
                    <p className="text-sm font-medium text-muted-foreground">{t('home.kicker')}</p>
                    <h1 className="mt-3 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
                        Code Scalpel
                    </h1>
                    <p className="mt-2 text-lg text-primary">{t('home.titleSuffix')}</p>
                    <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground">{t('home.description')}</p>

                    <div className="mt-8 flex items-center justify-center gap-3">
                        <Button asChild>
                            <Link href="/register">
                                {t('home.startWorkspace')}
                                <ArrowRight className="ml-1.5 h-4 w-4" />
                            </Link>
                        </Button>
                        <Button variant="outline" asChild>
                            <Link href="/login">
                                {t('home.signIn')}
                            </Link>
                        </Button>
                    </div>
                </section>

                <Separator className="my-12" />

                <section className="grid gap-4 sm:grid-cols-3">
                    {capabilities.map((item) => (
                        <Card key={item.title}>
                            <CardHeader className="flex flex-row items-center gap-3 space-y-0 pb-2">
                                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                                    <item.icon className="h-4 w-4 text-foreground" />
                                </div>
                                <CardTitle className="text-sm">{item.title}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <p className="text-sm text-muted-foreground">{item.desc}</p>
                            </CardContent>
                        </Card>
                    ))}
                </section>

                <section className="mt-8 grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader className="pb-3">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-sm">{t('home.platformSnapshot')}</CardTitle>
                                <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                                    {t('home.quickEntry')}
                                </span>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            {metrics.map((item) => (
                                <div key={item.label} className="flex items-baseline justify-between rounded-md border px-3 py-2">
                                    <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{item.label}</span>
                                    <span className="text-sm font-medium text-foreground">{item.value}</span>
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm">{t('home.executionFlow')}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <div className="flex items-center gap-3 rounded-md border px-3 py-2.5">
                                    <Boxes className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    <span className="text-sm font-medium text-foreground">{t('home.flow.upload')}</span>
                                </div>
                                <div className="flex items-center gap-3 rounded-md border px-3 py-2.5">
                                    <Braces className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    <span className="text-sm font-medium text-foreground">{t('home.flow.dispatch')}</span>
                                </div>
                                <div className="flex items-center gap-3 rounded-md border px-3 py-2.5">
                                    <Database className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    <span className="text-sm font-medium text-foreground">{t('home.flow.persist')}</span>
                                </div>
                                <div className="flex items-center gap-3 rounded-md border px-3 py-2.5">
                                    <ShieldCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
                                    <span className="text-sm font-medium text-foreground">{t('home.flow.explore')}</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </section>

                <section className="mt-8 grid gap-4 lg:grid-cols-3">
                    <Card className="lg:col-span-2">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm">{t('home.platformSnapshot')}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="rounded-lg bg-foreground p-4 text-background">
                                    <GitBranch className="h-4 w-4 text-muted" />
                                    <p className="mt-3 text-base font-semibold">{t('home.capabilities.graph.title')}</p>
                                    <p className="mt-1 text-sm text-muted">{t('home.capabilities.graph.desc')}</p>
                                </div>
                                <div className="rounded-lg border p-4">
                                    <Workflow className="h-4 w-4 text-muted-foreground" />
                                    <p className="mt-3 text-base font-semibold text-foreground">{t('home.capabilities.worker.title')}</p>
                                    <p className="mt-1 text-sm text-muted-foreground">{t('home.capabilities.worker.desc')}</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm">{t('home.quickEntry')}</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <p className="text-sm text-muted-foreground">{t('home.capabilities.intelligence.desc')}</p>
                            <div className="space-y-2 pt-1">
                                <Link href="/register" className="block rounded-md border px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">
                                    {t('home.createAccount')}
                                </Link>
                                <Link href="/login" className="block rounded-md border px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">
                                    {t('home.openDashboard')}
                                </Link>
                            </div>
                        </CardContent>
                    </Card>
                </section>
            </div>
        </main>
    )
}
