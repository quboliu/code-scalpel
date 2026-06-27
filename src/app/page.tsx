'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
    AlertTriangle,
    ArrowRight,
    Bot,
    FileCode2,
    GitBranch,
    Network,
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
import { api, type MarketAsset, type MarketAssetKind } from '@/lib/api'
import { langColor } from '@/lib/lang-color'
import { getContributions } from '@/platform/modules/extensions'
import { getLucideIcon, type LucideIconComponent } from '@/platform/modules/lucide-icon'
import { getMarketAssetRuntime } from '@/platform/modules/runtime-registry'
import type { MarketAssetTone } from '@/platform/modules/types'

// ───── 首页真实内容 feed（对标 HF：一上来就是真实内容，借皮不借骨）─────
type FeedItem = {
    kind: MarketAssetKind
    id: string
    title: string
    desc?: string
    language?: string
    engine?: string
    tags?: string[]
    updated_at: string
    href: string
}

const MARKET_ASSET_TYPES = getContributions('market.assetType')

function marketToFeed(a: MarketAsset): FeedItem {
    return {
        kind: a.kind,
        id: a.id,
        title: a.title,
        desc: a.description || a.summary,
        language: a.language,
        engine: a.engine,
        tags: a.tags,
        updated_at: a.updated_at,
        href: marketAssetHref(a),
    }
}

function docToFeed(d: { id: string; title: string; tags?: string[]; updated_at: string }): FeedItem {
    return { kind: 'doc', id: d.id, title: d.title, tags: d.tags, updated_at: d.updated_at, href: marketAssetHref({ kind: 'doc', id: d.id }) }
}

function marketAssetHref(asset: Pick<MarketAsset, 'kind' | 'id'> & Partial<MarketAsset>): string {
    return getMarketAssetRuntime(asset.kind)?.fullPageHref?.(asset) ?? '/market'
}

const feedToneClasses: Record<MarketAssetTone, { bg: string; text: string }> = {
    emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600' },
    sky: { bg: 'bg-sky-50', text: 'text-sky-600' },
    violet: { bg: 'bg-violet-50', text: 'text-violet-600' },
    indigo: { bg: 'bg-indigo-50', text: 'text-indigo-600' },
    fuchsia: { bg: 'bg-fuchsia-50', text: 'text-fuchsia-600' },
}

function kindMeta(
    kind: MarketAssetKind,
    t: (key: string, vars?: Record<string, string | number>) => string,
): { label: string; Icon: LucideIconComponent; bg: string; text: string } {
    const contribution = MARKET_ASSET_TYPES.find((assetType) => assetType.assetType === kind)
    const tone = contribution ? feedToneClasses[contribution.tone] : { bg: 'bg-neutral-100', text: 'text-neutral-600' }
    return {
        label: contribution ? t(contribution.kindLabelKey) : kind,
        Icon: getLucideIcon(contribution?.iconName, FileCode2),
        ...tone,
    }
}

function timeAgo(iso: string, zh: boolean): string {
    const s = (Date.now() - new Date(iso).getTime()) / 1000
    if (!isFinite(s) || s < 0) return ''
    if (s < 60) return zh ? '刚刚' : 'just now'
    if (s < 3600) return `${Math.floor(s / 60)}${zh ? ' 分钟前' : 'm ago'}`
    if (s < 86400) return `${Math.floor(s / 3600)}${zh ? ' 小时前' : 'h ago'}`
    if (s < 2592000) return `${Math.floor(s / 86400)}${zh ? ' 天前' : 'd ago'}`
    return new Date(iso).toLocaleDateString(zh ? 'zh-CN' : 'en-US')
}

export default function HomePage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const { isAuthenticated, checkAuth } = useAuthStore()

    useEffect(() => {
        void checkAuth()
    }, [checkAuth])

    const [feed, setFeed] = useState<FeedItem[]>([])
    const [feedLoading, setFeedLoading] = useState(true)

    useEffect(() => {
        let alive = true
        void (async () => {
            try {
                if (isAuthenticated) {
                    const r = await api.market.listAssets({ sort: 'updated_at', page_size: 12 })
                    if (alive) setFeed((r.items || []).map(marketToFeed))
                } else {
                    const r = await api.documents.listPublic({ page_size: 12 })
                    if (alive) setFeed((r.documents || []).map(docToFeed))
                }
            } catch {
                if (alive) setFeed([])
            } finally {
                if (alive) setFeedLoading(false)
            }
        })()
        return () => {
            alive = false
        }
    }, [isAuthenticated])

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
                <div className="relative z-10 mx-auto grid min-h-[460px] max-w-7xl content-center gap-8 px-4 py-8 sm:px-6 lg:min-h-[500px] lg:grid-cols-[1fr_0.88fr] lg:px-8 lg:py-10">
                    <div className="relative z-10 max-w-2xl">
                        {/* 品牌锁定：大字标 + 同行描述语 */}
                        <div className="flex items-center gap-4">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src="/brand-wordmark.png"
                                alt="Code Scalpel"
                                className="h-12 w-auto shrink-0 sm:h-14"
                                draggable={false}
                            />
                            <span className="h-9 w-px shrink-0 bg-gradient-to-b from-neutral-300/0 via-neutral-400/60 to-neutral-300/0" />
                            <span
                                className="text-lg font-semibold leading-snug sm:text-xl"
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
                                    ? 'mt-6 text-[clamp(30px,3.6vw,46px)] font-bold leading-[1.28] tracking-[0.04em] text-[#0a0a0a]'
                                    : 'mt-6 text-[clamp(34px,4.2vw,56px)] font-extrabold uppercase leading-[0.98] tracking-[-0.02em] text-[#0a0a0a]'
                            }
                        >
                            {t('home.anatomy.line1')}
                            <br />
                            {t('home.anatomy.line2')}
                        </h1>
                        <p className="mt-5 max-w-xl text-base font-medium leading-7 text-neutral-700">
                            {t('home.description')}
                        </p>
                        {/* 能力胶囊：承接核心产出，统一蓝色品牌色 */}
                        <div className="mt-6 flex flex-wrap gap-2.5">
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
                        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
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
                        <div className="mt-8 grid max-w-xl grid-cols-3 gap-3">
                            {stats.map((item) => (
                                <div key={item.label} className="border-l border-black/10 pl-3">
                                    <div className="text-xs uppercase text-neutral-500">{item.label}</div>
                                    <div className="mt-1 text-sm font-semibold text-neutral-900">{item.value}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* 解剖图：收小、让位给下方真实内容（借皮不借骨：装饰退居，内容上位） */}
                    <div className="hidden lg:block lg:mt-2 lg:origin-top lg:scale-[0.78] xl:mt-4 xl:scale-[0.82]">
                        <AnatomyDiagram />
                    </div>
                </div>
            </section>

            {/* 真实内容 feed —— 对标 HF：一上来就是真实内容（HF 的密度，我们的内容）*/}
            <section className="border-b border-black/[0.06] bg-white">
                <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
                    <div className="mb-6 flex items-end justify-between gap-4">
                        <div>
                            <h2 className="text-xl font-bold tracking-tight text-neutral-950">
                                {zh ? '最近更新' : 'Recently updated'}
                            </h2>
                            <p className="mt-1 text-sm text-neutral-500">
                                {zh ? '平台上的代码集、图谱、文档与技能' : 'Codesets, diagrams, docs and skills on the platform'}
                            </p>
                        </div>
                        <Link
                            href={isAuthenticated ? '/market' : '/login'}
                            className="shrink-0 text-sm font-medium text-neutral-600 transition-colors hover:text-neutral-950"
                        >
                            {zh ? '浏览全部 →' : 'Browse all →'}
                        </Link>
                    </div>

                    {feedLoading ? (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {Array.from({ length: 8 }).map((_, i) => (
                                <div key={i} className="h-[116px] animate-pulse rounded-xl border border-black/[0.06] bg-neutral-50" />
                            ))}
                        </div>
                    ) : feed.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-black/10 bg-neutral-50/60 py-14 text-center text-sm text-neutral-500">
                            {isAuthenticated
                                ? zh
                                    ? '还没有内容 —— 上传一个代码仓库开始'
                                    : 'Nothing yet — upload a repository to begin'
                                : zh
                                    ? '登录后查看平台内容'
                                    : 'Sign in to see platform content'}
                        </div>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {feed.map((it) => {
                                const m = kindMeta(it.kind, t)
                                const Icon = m.Icon
                                return (
                                    <Link
                                        key={`${it.kind}-${it.id}`}
                                        href={it.href}
                                        className="group flex min-h-[116px] flex-col rounded-xl border border-black/[0.07] bg-white p-4 transition hover:border-black/15 hover:shadow-sm"
                                    >
                                        <div className="flex items-center gap-2">
                                            <span className={`flex h-6 w-6 items-center justify-center rounded-md ${m.bg}`}>
                                                <Icon className={`h-3.5 w-3.5 ${m.text}`} />
                                            </span>
                                            <span className="text-[11px] font-medium uppercase tracking-wide text-neutral-400">{m.label}</span>
                                            <span className="ml-auto text-[11px] text-neutral-400">{timeAgo(it.updated_at, zh)}</span>
                                        </div>
                                        <h3 className="mt-2.5 truncate text-sm font-semibold text-neutral-900 group-hover:text-black">
                                            {it.title || (zh ? '未命名' : 'Untitled')}
                                        </h3>
                                        {it.desc && (
                                            <p className="mt-1 line-clamp-2 text-xs leading-5 text-neutral-500">{it.desc}</p>
                                        )}
                                        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
                                            {it.language && (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                                                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: langColor(it.language) }} />
                                                    {it.language}
                                                </span>
                                            )}
                                            {it.engine && (
                                                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">{it.engine}</span>
                                            )}
                                            {it.tags?.slice(0, 2).map((tg) => (
                                                <span key={tg} className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-500">{tg}</span>
                                            ))}
                                        </div>
                                    </Link>
                                )
                            })}
                        </div>
                    )}
                </div>
            </section>

            {/* 设计宣言：The Problem → The Fix（机器写得快、人要读得懂；解法=把代码解剖成可读地图）*/}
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
