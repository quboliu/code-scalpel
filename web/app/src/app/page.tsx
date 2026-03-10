'use client'

import Link from 'next/link'
import { ArrowRight, Boxes, Braces, Database, GitBranch, Radar, ShieldCheck, Workflow } from 'lucide-react'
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
        <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-10">
            <section className="app-shell relative overflow-hidden p-7 sm:p-10">
                <div className="absolute -right-24 -top-20 h-56 w-56 rounded-full bg-primary-100 blur-3xl" />
                <div className="absolute -left-20 bottom-0 h-44 w-44 rounded-full bg-orange-100 blur-3xl" />

                <div className="relative grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
                    <div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="app-kicker">{t('home.kicker')}</p>
                            <LanguageToggle />
                        </div>
                        <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                            Code Scalpel
                            <span className="block text-primary-700">{t('home.titleSuffix')}</span>
                        </h1>
                        <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">{t('home.description')}</p>

                        <div className="mt-8 flex flex-wrap items-center gap-3">
                            <Link
                                href="/register"
                                className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-primary-700"
                            >
                                {t('home.startWorkspace')}
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link
                                href="/login"
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                                {t('home.signIn')}
                            </Link>
                        </div>
                    </div>

                    <div className="app-card app-card-strong p-5">
                        <p className="app-kicker">{t('home.platformSnapshot')}</p>
                        <div className="mt-3 space-y-3">
                            {metrics.map((item) => (
                                <div key={item.label} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{item.label}</p>
                                    <p className="mt-0.5 text-sm font-semibold text-slate-800">{item.value}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            <section className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {capabilities.map((item) => (
                    <article key={item.title} className="app-card p-5">
                        <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100 text-primary-700">
                            <item.icon className="h-5 w-5" />
                        </div>
                        <h2 className="text-lg font-bold text-slate-900">{item.title}</h2>
                        <p className="mt-2 text-sm leading-6 text-slate-600">{item.desc}</p>
                    </article>
                ))}
            </section>

            <section className="mt-8 grid gap-4 lg:grid-cols-3">
                <article className="app-card p-5 lg:col-span-2">
                    <p className="app-kicker">{t('home.executionFlow')}</p>
                    <div className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <Boxes className="mb-1.5 h-4 w-4 text-primary-700" />
                            {t('home.flow.upload')}
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <Braces className="mb-1.5 h-4 w-4 text-primary-700" />
                            {t('home.flow.dispatch')}
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <Database className="mb-1.5 h-4 w-4 text-primary-700" />
                            {t('home.flow.persist')}
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <ShieldCheck className="mb-1.5 h-4 w-4 text-primary-700" />
                            {t('home.flow.explore')}
                        </div>
                    </div>
                </article>

                <article className="app-card p-5">
                    <p className="app-kicker">{t('home.quickEntry')}</p>
                    <div className="mt-3 space-y-2">
                        <Link href="/register" className="block rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                            {t('home.createAccount')}
                        </Link>
                        <Link href="/login" className="block rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                            {t('home.openDashboard')}
                        </Link>
                    </div>
                </article>
            </section>
        </main>
    )
}
