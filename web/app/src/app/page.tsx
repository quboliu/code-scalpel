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
        <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pb-24 lg:pt-8">
            <section className="app-hero-panel p-7 sm:p-9 lg:p-10">
                <div className="relative grid gap-8 lg:grid-cols-[1.18fr_0.82fr]">
                    <div className="relative z-[1]">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="app-kicker">{t('home.kicker')}</p>
                            <LanguageToggle />
                        </div>
                        <h1 className="mt-4 max-w-4xl text-[2.8rem] font-extrabold leading-[0.92] tracking-[-0.06em] text-slate-950 sm:text-[4.1rem]">
                            Code Scalpel
                            <span className="mt-2 block max-w-3xl text-[var(--primary)]">{t('home.titleSuffix')}</span>
                        </h1>
                        <p className="mt-5 max-w-2xl text-base leading-8 text-slate-600 sm:text-lg">{t('home.description')}</p>

                        <div className="mt-8 flex flex-wrap items-center gap-3">
                            <Link
                                href="/register"
                                className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-6 py-3.5 text-sm font-semibold text-white shadow-[0_18px_30px_rgba(15,23,42,0.18)] transition hover:-translate-y-0.5 hover:bg-slate-800"
                            >
                                {t('home.startWorkspace')}
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link
                                href="/login"
                                className="inline-flex items-center gap-2 rounded-full border border-[rgba(148,121,92,0.22)] bg-white/80 px-6 py-3.5 text-sm font-semibold text-slate-700 transition hover:-translate-y-0.5 hover:bg-white"
                            >
                                {t('home.signIn')}
                            </Link>
                        </div>

                        <div className="mt-8 grid gap-3 sm:grid-cols-3">
                            {capabilities.map((item) => (
                                <article key={item.title} className="app-stat-tile">
                                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary-strong)]">
                                        <item.icon className="h-5 w-5" />
                                    </span>
                                    <h2 className="mt-4 text-base font-bold tracking-[-0.03em] text-slate-900">{item.title}</h2>
                                    <p className="mt-2 text-sm leading-6 text-slate-600">{item.desc}</p>
                                </article>
                            ))}
                        </div>
                    </div>

                    <div className="relative z-[1] flex flex-col gap-4">
                        <div className="app-card app-card-strong p-6">
                            <div className="flex items-center justify-between gap-3">
                                <p className="app-kicker">{t('home.platformSnapshot')}</p>
                                <span className="app-badge">{t('home.quickEntry')}</span>
                            </div>
                            <div className="mt-4 grid gap-3">
                                {metrics.map((item) => (
                                    <div key={item.label} className="rounded-[22px] border border-[rgba(148,121,92,0.16)] bg-white/84 px-4 py-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                                        <p className="mt-1 text-sm font-semibold leading-6 text-slate-800">{item.value}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="app-card p-6">
                            <p className="app-kicker">{t('home.executionFlow')}</p>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.16)] bg-[rgba(243,229,211,0.36)] p-4">
                                    <Boxes className="h-4 w-4 text-[var(--primary)]" />
                                    <p className="mt-3 text-sm font-semibold text-slate-900">{t('home.flow.upload')}</p>
                                </div>
                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.16)] bg-[rgba(243,229,211,0.36)] p-4">
                                    <Braces className="h-4 w-4 text-[var(--primary)]" />
                                    <p className="mt-3 text-sm font-semibold text-slate-900">{t('home.flow.dispatch')}</p>
                                </div>
                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.16)] bg-[rgba(243,229,211,0.36)] p-4">
                                    <Database className="h-4 w-4 text-[var(--primary)]" />
                                    <p className="mt-3 text-sm font-semibold text-slate-900">{t('home.flow.persist')}</p>
                                </div>
                                <div className="rounded-[22px] border border-[rgba(148,121,92,0.16)] bg-[rgba(243,229,211,0.36)] p-4">
                                    <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />
                                    <p className="mt-3 text-sm font-semibold text-slate-900">{t('home.flow.explore')}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <section className="mt-8 grid gap-4 lg:grid-cols-3">
                <article className="app-card p-6 lg:col-span-2">
                    <p className="app-kicker">{t('home.platformSnapshot')}</p>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div className="rounded-[24px] bg-slate-950 p-5 text-white">
                            <GitBranch className="h-5 w-5 text-primary-300" />
                            <p className="mt-4 text-xl font-bold tracking-[-0.04em]">{t('home.capabilities.graph.title')}</p>
                            <p className="mt-2 text-sm leading-6 text-slate-300">{t('home.capabilities.graph.desc')}</p>
                        </div>
                        <div className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-white/84 p-5">
                            <Workflow className="h-5 w-5 text-[var(--primary)]" />
                            <p className="mt-4 text-xl font-bold tracking-[-0.04em] text-slate-900">{t('home.capabilities.worker.title')}</p>
                            <p className="mt-2 text-sm leading-6 text-slate-600">{t('home.capabilities.worker.desc')}</p>
                        </div>
                    </div>
                </article>

                <article className="app-card p-6">
                    <p className="app-kicker">{t('home.quickEntry')}</p>
                    <p className="mt-3 app-prose-note">{t('home.capabilities.intelligence.desc')}</p>
                    <div className="mt-4 space-y-3">
                        <Link href="/register" className="block rounded-[20px] border border-[rgba(148,121,92,0.16)] bg-[rgba(243,229,211,0.32)] px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-[rgba(243,229,211,0.48)]">
                            {t('home.createAccount')}
                        </Link>
                        <Link href="/login" className="block rounded-[20px] border border-[rgba(148,121,92,0.16)] bg-white/82 px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-white">
                            {t('home.openDashboard')}
                        </Link>
                    </div>
                </article>
            </section>
        </main>
    )
}
