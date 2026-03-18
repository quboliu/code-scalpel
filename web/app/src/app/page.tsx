'use client'

import Link from 'next/link'
import { ArrowRight, Boxes, Braces, Database, GitBranch, Radar, ShieldCheck, Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LanguageToggle } from '@/components/ui/language-toggle'
import { Logo } from '@/components/layout/logo'
import { useI18n } from '@/lib/i18n'

export default function HomePage() {
    const { t } = useI18n()

    const capabilities = [
        { title: t('home.capabilities.graph.title'), desc: t('home.capabilities.graph.desc'), icon: GitBranch, color: 'from-yellow-400 to-amber-500' },
        { title: t('home.capabilities.worker.title'), desc: t('home.capabilities.worker.desc'), icon: Workflow, color: 'from-blue-400 to-indigo-500' },
        { title: t('home.capabilities.intelligence.title'), desc: t('home.capabilities.intelligence.desc'), icon: Radar, color: 'from-emerald-400 to-teal-500' },
    ]

    const flowSteps = [
        { icon: Boxes, label: t('home.flow.upload'), step: '01' },
        { icon: Braces, label: t('home.flow.dispatch'), step: '02' },
        { icon: Database, label: t('home.flow.persist'), step: '03' },
        { icon: ShieldCheck, label: t('home.flow.explore'), step: '04' },
    ]

    const metrics = [
        { label: t('home.metrics.coreServices.label'), value: t('home.metrics.coreServices.value') },
        { label: t('home.metrics.graphStore.label'), value: t('home.metrics.graphStore.value') },
        { label: t('home.metrics.queuePattern.label'), value: t('home.metrics.queuePattern.value') },
        { label: t('home.metrics.frontendStack.label'), value: t('home.metrics.frontendStack.value') },
    ]

    return (
        <main className="min-h-screen bg-white">
            {/* ── Navbar ── */}
            <header className="flex h-14 items-center justify-between border-b border-gray-100 px-6 lg:px-10">
                <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-foreground text-background">
                        <Logo className="h-4 w-4" />
                    </div>
                    <span className="text-base font-bold text-gray-900">Code Scalpel</span>
                </div>
                <div className="flex items-center gap-3">
                    <LanguageToggle />
                    <Link href="/login">
                        <Button variant="ghost" size="sm">{t('home.signIn')}</Button>
                    </Link>
                    <Link href="/register">
                        <Button size="sm">
                            {t('home.startWorkspace')}
                            <ArrowRight className="ml-1 h-3.5 w-3.5" />
                        </Button>
                    </Link>
                </div>
            </header>

            {/* ── Hero ── */}
            <section className="relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-b from-amber-50/60 to-white" />
                <div className="relative mx-auto max-w-4xl px-6 py-24 text-center">
                    <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-1.5 text-sm font-medium text-amber-700">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        {t('home.kicker')}
                    </div>
                    <h1 className="mt-6 text-5xl font-extrabold tracking-tight text-gray-900 sm:text-6xl">
                        Code Scalpel
                    </h1>
                    <p className="mt-3 text-xl font-medium text-amber-600">{t('home.titleSuffix')}</p>
                    <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-gray-500">{t('home.description')}</p>

                    <div className="mt-10 flex items-center justify-center gap-4">
                        <Button size="lg" asChild>
                            <Link href="/register">
                                {t('home.startWorkspace')}
                                <ArrowRight className="ml-2 h-4 w-4" />
                            </Link>
                        </Button>
                        <Button variant="outline" size="lg" asChild>
                            <Link href="/login">{t('home.signIn')}</Link>
                        </Button>
                    </div>
                </div>
            </section>

            {/* ── Capabilities ── */}
            <section className="mx-auto max-w-5xl px-6 py-16">
                <div className="grid gap-6 sm:grid-cols-3">
                    {capabilities.map((item) => (
                        <div key={item.title} className="group rounded-2xl border border-gray-100 bg-white p-6 shadow-hf transition-all duration-200 hover:shadow-hf-hover hover:-translate-y-1">
                            <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${item.color} text-white`}>
                                <item.icon className="h-5 w-5" />
                            </div>
                            <h3 className="mt-4 text-base font-semibold text-gray-900">{item.title}</h3>
                            <p className="mt-2 text-sm leading-relaxed text-gray-500">{item.desc}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* ── Flow ── */}
            <section className="bg-gray-50/70 py-16">
                <div className="mx-auto max-w-5xl px-6">
                    <h2 className="text-center text-xs font-semibold uppercase tracking-widest text-gray-400">{t('home.executionFlow')}</h2>
                    <div className="mt-8 grid gap-4 sm:grid-cols-4">
                        {flowSteps.map((step) => (
                            <div key={step.step} className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white px-4 py-4 shadow-sm">
                                <span className="text-xs font-bold text-amber-500">{step.step}</span>
                                <step.icon className="h-4 w-4 shrink-0 text-gray-400" />
                                <span className="text-sm font-medium text-gray-700">{step.label}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── Platform Snapshot ── */}
            <section className="mx-auto max-w-5xl px-6 py-16">
                <h2 className="text-center text-xs font-semibold uppercase tracking-widest text-gray-400">{t('home.platformSnapshot')}</h2>
                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                    {metrics.map((item) => (
                        <div key={item.label} className="flex items-baseline justify-between rounded-xl border border-gray-100 bg-white px-5 py-4 shadow-sm">
                            <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">{item.label}</span>
                            <span className="text-sm font-semibold text-gray-800">{item.value}</span>
                        </div>
                    ))}
                </div>

                <div className="mt-12 text-center">
                    <p className="text-sm text-gray-400">{t('home.quickEntry')}</p>
                    <div className="mt-4 flex items-center justify-center gap-3">
                        <Link href="/register" className="rounded-lg border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition-all hover:shadow-md hover:border-amber-200">
                            {t('home.createAccount')}
                        </Link>
                        <Link href="/login" className="rounded-lg border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition-all hover:shadow-md hover:border-amber-200">
                            {t('home.openDashboard')}
                        </Link>
                    </div>
                </div>
            </section>
        </main>
    )
}
