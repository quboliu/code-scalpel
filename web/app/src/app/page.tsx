'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import {
    AlertTriangle,
    ArrowRight,
    Bot,
    Braces,
    CheckCircle2,
    Database,
    FileCode2,
    GitBranch,
    Network,
    Search,
    Sparkles,
    Workflow,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TopNavbar } from '@/components/layout/top-navbar'
import { AdvisorWidget } from '@/components/advisor/advisor-widget'
import { CodeTickerBackground } from '@/components/decor/code-ticker-background'
import { useI18n } from '@/lib/i18n'
import { useAuthStore } from '@/stores/useAuthStore'
import { useAdvisorStore } from '@/stores/useAdvisorStore'

export default function HomePage() {
    const { t } = useI18n()
    const { isAuthenticated, checkAuth } = useAuthStore()
    const setAdvisorMode = useAdvisorStore((s) => s.setMode)

    useEffect(() => {
        void checkAuth()
    }, [checkAuth])

    useEffect(() => {
        setAdvisorMode('widget')
    }, [setAdvisorMode])

    const primaryHref = isAuthenticated ? '/codesets' : '/login'

    const modules = [
        { href: '/codesets', title: t('home.module.codesets.title'), desc: t('home.module.codesets.desc'), icon: FileCode2, tone: 'text-sky-600 bg-sky-50 border-sky-100' },
        { href: '/diagram-sets', title: t('home.module.graph.title'), desc: t('home.module.graph.desc'), icon: Network, tone: 'text-teal-600 bg-teal-50 border-teal-100' },
        { href: '/tack', title: t('home.module.tack.title'), desc: t('home.module.tack.desc'), icon: Bot, tone: 'text-amber-700 bg-amber-50 border-amber-100' },
        {
            href: '/workbench',
            title: t('home.module.workbench.title'),
            desc: t('home.module.workbench.desc'),
            icon: Sparkles,
            tone: 'text-indigo-600 bg-indigo-50 border-indigo-100',
        },
    ]

    const stats = [
        { label: t('home.stat.languages'), value: 'Go / Java / Rust' },
        { label: t('home.stat.graph'), value: 'Neo4j' },
        { label: t('home.stat.storage'), value: 'PostgreSQL + S3' },
    ]

    return (
        <main className="min-h-screen bg-white text-[#151714]">
            <TopNavbar />

            <section className="relative overflow-hidden border-b border-black/[0.06]">
                {/* 装饰背景：滚动代码符号 + 中心渐隐遮罩（z 默认，被下方 z-10 内容压住） */}
                <CodeTickerBackground />
                <div className="code-ticker-fade pointer-events-none absolute inset-0" aria-hidden="true" />
                <div className="relative z-10 mx-auto grid min-h-[720px] max-w-7xl content-center gap-10 px-4 py-10 sm:px-6 lg:min-h-[760px] lg:grid-cols-[0.9fr_1.1fr] lg:px-8 lg:py-12">
                    <div className="relative z-10 max-w-2xl">
                        {/* 品牌锁定：大金标 + 同行描述语 */}
                        <div className="flex items-center gap-4">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src="/brand-wordmark.png"
                                alt="Code Scalpel"
                                className="h-14 w-auto shrink-0 sm:h-16"
                                draggable={false}
                            />
                            <span className="h-10 w-px shrink-0 bg-gradient-to-b from-amber-300/0 via-amber-400/60 to-amber-300/0" />
                            <span
                                className="text-xl font-semibold leading-snug sm:text-2xl"
                                style={{
                                    background: 'linear-gradient(135deg, #08112a 0%, #2855f5 120%)',
                                    WebkitBackgroundClip: 'text',
                                    backgroundClip: 'text',
                                    WebkitTextFillColor: 'transparent',
                                }}
                            >
                                {t('home.brandDescriptor')}
                            </span>
                        </div>
                        <p className="mt-7 max-w-xl text-lg font-medium leading-8 text-neutral-700">
                            {t('home.description')}
                        </p>
                        {/* 能力胶囊：承接核心产出，统一蓝色品牌色 */}
                        <div className="mt-7 flex flex-wrap gap-2.5">
                            {[
                                { icon: Network, label: t('home.feature.graph') },
                                { icon: Workflow, label: t('home.feature.impact') },
                                { icon: FileCode2, label: t('home.feature.docs') },
                            ].map(({ icon: Icon, label }) => (
                                <span
                                    key={label}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50/70 px-3 py-1.5 text-sm font-medium text-blue-700"
                                >
                                    <Icon className="h-3.5 w-3.5" />
                                    {label}
                                </span>
                            ))}
                        </div>
                        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                            <Button size="lg" asChild>
                                <Link href={primaryHref}>
                                    {isAuthenticated ? t('home.openWorkspace') : t('home.primaryCta')}
                                    <ArrowRight className="ml-2 h-4 w-4" />
                                </Link>
                            </Button>
                            <Button variant="outline" size="lg" asChild>
                                <Link href="/codesets">{t('home.secondaryCta')}</Link>
                            </Button>
                        </div>
                        <div className="mt-10 grid max-w-xl grid-cols-3 gap-3">
                            {stats.map((item) => (
                                <div key={item.label} className="border-l border-black/10 pl-3">
                                    <div className="text-xs uppercase text-neutral-500">{item.label}</div>
                                    <div className="mt-1 text-sm font-semibold text-neutral-900">{item.value}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="relative min-h-[430px] lg:min-h-[500px]">
                        <div className="absolute inset-x-0 top-2 mx-auto h-[420px] max-w-3xl rounded-[28px] border border-black/[0.08] bg-white shadow-[0_24px_80px_rgba(15,23,42,0.10)] lg:h-[500px]">
                            <div className="flex h-12 items-center justify-between border-b border-black/[0.06] px-5">
                                <div className="flex items-center gap-2 text-sm font-semibold text-neutral-800">
                                    <GitBranch className="h-4 w-4 text-teal-600" />
                                    {t('home.preview.title')}
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
                                    <span className="h-2.5 w-2.5 rounded-full bg-teal-300" />
                                </div>
                            </div>
                            <div className="grid h-[calc(100%-3rem)] grid-cols-[210px_1fr] overflow-hidden">
                                <aside className="border-r border-black/[0.06] bg-[#f7faf8] p-4">
                                    <div className="flex items-center gap-2 rounded-xl border border-black/[0.06] bg-white px-3 py-2 text-xs text-neutral-500">
                                        <Search className="h-3.5 w-3.5" />
                                        {t('home.preview.search')}
                                    </div>
                                    <div className="mt-5 space-y-2">
                                        {['pkg/api/router.go', 'pkg/agent/engine.go', 'pkg/graph/neo4j', 'web/app/src'].map((item, index) => (
                                            <div key={item} className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-neutral-700">
                                                <span className={index === 1 ? 'h-2 w-2 rounded-full bg-teal-500' : 'h-2 w-2 rounded-full bg-neutral-300'} />
                                                <span className="truncate">{item}</span>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="mt-6 rounded-2xl border border-teal-100 bg-teal-50 p-3">
                                        <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            {t('home.preview.status')}
                                        </div>
                                        <p className="mt-2 text-xs leading-5 text-teal-700">{t('home.preview.statusDesc')}</p>
                                    </div>
                                </aside>
                                <div className="relative bg-[#fcfdfb] p-5">
                                    <div className="absolute left-8 top-8 h-20 w-20 rounded-full border border-sky-200 bg-sky-50" />
                                    <div className="absolute right-20 top-14 h-16 w-16 rounded-full border border-amber-200 bg-amber-50" />
                                    <div className="absolute bottom-24 left-20 h-16 w-16 rounded-full border border-teal-200 bg-teal-50" />
                                    <div className="absolute bottom-16 right-16 h-24 w-24 rounded-full border border-indigo-200 bg-indigo-50" />
                                    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 520 430" fill="none" aria-hidden="true">
                                        <path d="M95 90C168 132 230 118 332 96" stroke="#7dd3fc" strokeWidth="2" strokeDasharray="6 8" />
                                        <path d="M100 300C178 232 252 214 392 306" stroke="#5eead4" strokeWidth="2" strokeDasharray="6 8" />
                                        <path d="M335 95C348 173 370 230 394 306" stroke="#fcd34d" strokeWidth="2" strokeDasharray="6 8" />
                                    </svg>
                                    <div className="relative ml-auto max-w-sm rounded-2xl border border-black/[0.06] bg-white p-4 shadow-sm">
                                        <div className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
                                            <Database className="h-4 w-4 text-sky-600" />
                                            {t('home.preview.insightTitle')}
                                        </div>
                                        <div className="mt-4 space-y-3">
                                            {[72, 54, 88].map((width, index) => (
                                                <div key={width} className="space-y-1.5">
                                                    <div className="h-2 rounded-full bg-neutral-100">
                                                        <div
                                                            className={index === 0 ? 'h-2 rounded-full bg-sky-400' : index === 1 ? 'h-2 rounded-full bg-teal-400' : 'h-2 rounded-full bg-amber-400'}
                                                            style={{ width: `${width}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                        <div className="mt-5 grid grid-cols-2 gap-2 text-xs">
                                            <span className="rounded-lg bg-neutral-50 px-2 py-2 text-neutral-600">{t('home.preview.calls')}</span>
                                            <span className="rounded-lg bg-neutral-50 px-2 py-2 text-neutral-600">{t('home.preview.impact')}</span>
                                        </div>
                                    </div>
                                    <div className="relative mt-24 max-w-md rounded-2xl border border-teal-900/10 bg-[#0f3f3c] p-4 text-white shadow-sm">
                                        <div className="flex items-center gap-2 text-sm font-semibold">
                                            <Braces className="h-4 w-4 text-amber-300" />
                                            {t('home.preview.agentTitle')}
                                        </div>
                                        <p className="mt-3 text-sm leading-6 text-neutral-300">{t('home.preview.agentDesc')}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* 设计宣言：The Problem → The Fix（Agent 加速软件熵增，解法是认真对待代码设计） */}
            <section className="border-b border-black/[0.06] bg-gradient-to-b from-white to-[#f7faf9]">
                <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
                    <div className="mb-10 text-center">
                        <div className="text-xs font-semibold uppercase tracking-[0.22em] text-neutral-400">
                            {t('home.manifesto.eyebrow')}
                        </div>
                    </div>
                    <div className="grid items-stretch gap-5 lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
                        {/* The Problem */}
                        <div className="relative overflow-hidden rounded-3xl border border-rose-100 bg-rose-50/40 p-7 sm:p-8">
                            <div className="inline-flex items-center gap-2 rounded-full bg-rose-100/70 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-rose-700">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                {t('home.manifesto.problemLabel')}
                            </div>
                            <p className="mt-5 text-base leading-7 text-neutral-700 sm:text-[17px] sm:leading-8">
                                {t('home.manifesto.problemBody')}
                            </p>
                        </div>

                        {/* 连接箭头 */}
                        <div className="flex items-center justify-center">
                            <span className="flex h-10 w-10 rotate-90 items-center justify-center rounded-full border border-black/[0.08] bg-white text-neutral-400 shadow-sm lg:rotate-0">
                                <ArrowRight className="h-4 w-4" />
                            </span>
                        </div>

                        {/* The Fix */}
                        <div className="relative overflow-hidden rounded-3xl border border-teal-100 bg-teal-50/50 p-7 sm:p-8">
                            <div className="inline-flex items-center gap-2 rounded-full bg-teal-100/70 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-teal-700">
                                <Sparkles className="h-3.5 w-3.5" />
                                {t('home.manifesto.fixLabel')}
                            </div>
                            <p className="mt-5 text-base font-medium leading-7 text-neutral-800 sm:text-[17px] sm:leading-8">
                                {t('home.manifesto.fixBody')}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between gap-4 border-b border-black/[0.06] pb-5">
                    <div>
                        <h2 className="text-lg font-semibold text-neutral-950">{t('home.modulesTitle')}</h2>
                        <p className="mt-1 text-sm text-neutral-500">{t('home.modulesDesc')}</p>
                    </div>
                    <Link href="/codesets" className="hidden text-sm font-medium text-neutral-700 hover:text-neutral-950 sm:inline-flex">
                        {t('home.viewCodesets')}
                    </Link>
                </div>
                <div className="grid gap-4 py-6 md:grid-cols-4">
                    {modules.map((item) => (
                        <Link
                            key={item.title}
                            href={item.href}
                            className="rounded-2xl border border-black/[0.06] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                        >
                            <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${item.tone}`}>
                                <item.icon className="h-5 w-5" />
                            </div>
                            <h3 className="mt-4 text-sm font-semibold text-neutral-950">{item.title}</h3>
                            <p className="mt-2 text-sm leading-6 text-neutral-500">{item.desc}</p>
                        </Link>
                    ))}
                </div>
                <div className="grid gap-4 border-t border-black/[0.06] pt-6 md:grid-cols-3">
                    {[
                        { icon: Workflow, label: t('home.flow.worker') },
                        { icon: GitBranch, label: t('home.flow.graph') },
                        { icon: Bot, label: t('home.flow.agent') },
                    ].map((item) => (
                        <div key={item.label} className="flex items-center gap-3 text-sm text-neutral-600">
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm">
                                <item.icon className="h-4 w-4 text-neutral-700" />
                            </span>
                            {item.label}
                        </div>
                    ))}
                </div>
            </section>
            <AdvisorWidget />
        </main>
    )
}
