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
import { Cody } from '@/components/cody/Cody'
import { CodeTickerBackground } from '@/components/decor/code-ticker-background'
import { AnatomyDiagram } from '@/components/home/anatomy/AnatomyDiagram'
import { useI18n } from '@/lib/i18n'
import { useAuthStore } from '@/stores/useAuthStore'

export default function HomePage() {
    const { t, locale } = useI18n()
    const { isAuthenticated, checkAuth } = useAuthStore()

    useEffect(() => {
        void checkAuth()
    }, [checkAuth])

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
        { label: t('home.stat.languages'), value: t('home.stat.languagesValue') },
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
                <div className="relative z-10 mx-auto grid min-h-[720px] max-w-7xl content-center gap-10 px-4 py-10 sm:px-6 lg:min-h-[760px] lg:grid-cols-[0.78fr_1.22fr] lg:px-8 lg:py-12">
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
                            <span className="h-10 w-px shrink-0 bg-gradient-to-b from-neutral-300/0 via-neutral-400/60 to-neutral-300/0" />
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
                        <h1
                            className={
                                locale === 'zh'
                                    ? 'mt-7 text-[clamp(32px,4vw,52px)] font-bold leading-[1.28] tracking-[0.04em] text-[#0a0a0a]'
                                    : 'mt-7 text-[clamp(38px,4.6vw,64px)] font-extrabold uppercase leading-[0.95] tracking-[-0.02em] text-[#0a0a0a]'
                            }
                        >
                            {t('home.anatomy.line1')}
                            <br />
                            {t('home.anatomy.line2')}
                        </h1>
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

                    <div className="lg:mt-16 lg:origin-top lg:scale-[1.1] xl:mt-20 xl:scale-[1.14]">
                        <AnatomyDiagram />
                    </div>
                </div>
            </section>

            {/* 设计宣言：The Problem → The Fix（Agent 加速软件熵增，解法是认真对待代码设计） */}
            <section className="border-b border-black/[0.06] bg-gradient-to-b from-white to-neutral-50/70">
                <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
                    <div className="mb-12 flex items-center justify-center gap-3">
                        <span className="h-px w-8 bg-neutral-300" />
                        <span className="text-xs font-semibold uppercase tracking-[0.28em] text-neutral-400">
                            {t('home.manifesto.eyebrow')}
                        </span>
                        <span className="h-px w-8 bg-neutral-300" />
                    </div>
                    <div className="grid items-stretch gap-6 lg:grid-cols-[1fr_auto_1fr] lg:gap-5">
                        {/* The Problem —— 临床诊断：白底 + 玫红左切边，克制收敛 */}
                        <div className="relative overflow-hidden rounded-2xl border border-neutral-200/80 border-l-[3px] border-l-rose-400 bg-white p-8 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-9">
                            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-rose-600">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                {t('home.manifesto.problemLabel')}
                            </div>
                            <p className="mt-5 text-base leading-7 text-neutral-600 sm:text-[17px] sm:leading-8">
                                {t('home.manifesto.problemBody')}
                            </p>
                        </div>

                        {/* 连接箭头 —— 黑圆，呼应解法黑卡 */}
                        <div className="flex items-center justify-center">
                            <span className="flex h-10 w-10 rotate-90 items-center justify-center rounded-full bg-neutral-950 text-white shadow-md lg:rotate-0">
                                <ArrowRight className="h-4 w-4" />
                            </span>
                        </div>

                        {/* The Fix —— 答案：高对比黑卡 + 翠绿 accent，抬起强调 */}
                        <div className="relative overflow-hidden rounded-2xl bg-neutral-950 p-8 shadow-xl ring-1 ring-black/5 sm:p-9">
                            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300">
                                <Sparkles className="h-3.5 w-3.5" />
                                {t('home.manifesto.fixLabel')}
                            </div>
                            <p className="mt-5 text-base font-medium leading-7 text-neutral-100 sm:text-[17px] sm:leading-8">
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
            <Cody />
        </main>
    )
}
