import Link from 'next/link'
import { ArrowRight, Boxes, Braces, Database, GitBranch, Radar, ShieldCheck, Workflow } from 'lucide-react'

const capabilities = [
    {
        title: 'Semantic Graph Engine',
        desc: 'Build a navigable graph of packages, functions, methods, and call relations from large repositories.',
        icon: GitBranch,
    },
    {
        title: 'Polyglot Worker Runtime',
        desc: 'Run language-specific analyzers in isolated workers while preserving a unified IR pipeline.',
        icon: Workflow,
    },
    {
        title: 'Repository Intelligence',
        desc: 'Inspect graph structure, browse source files, and track analysis jobs from one workspace.',
        icon: Radar,
    },
]

const metrics = [
    { label: 'Core Services', value: 'API + Worker + Graph + Object Storage' },
    { label: 'Graph Store', value: 'Neo4j' },
    { label: 'Task Queue Pattern', value: 'PostgreSQL SKIP LOCKED' },
    { label: 'Frontend Stack', value: 'Next.js + React Query + G6' },
]

export default function HomePage() {
    return (
        <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-10">
            <section className="app-shell relative overflow-hidden p-7 sm:p-10">
                <div className="absolute -right-24 -top-20 h-56 w-56 rounded-full bg-primary-100 blur-3xl" />
                <div className="absolute -left-20 bottom-0 h-44 w-44 rounded-full bg-orange-100 blur-3xl" />

                <div className="relative grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
                    <div>
                        <p className="app-kicker">Semantic Engineering Workspace</p>
                        <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                            Code Scalpel
                            <span className="block text-primary-700">for Code Intelligence at Scale</span>
                        </h1>
                        <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
                            Turn repositories into queryable knowledge graphs, inspect architecture drift,
                            and operate analysis workflows with production-oriented tooling.
                        </p>

                        <div className="mt-8 flex flex-wrap items-center gap-3">
                            <Link
                                href="/register"
                                className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-primary-700"
                            >
                                Start Workspace
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                            <Link
                                href="/login"
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                            >
                                Sign In
                            </Link>
                        </div>
                    </div>

                    <div className="app-card app-card-strong p-5">
                        <p className="app-kicker">Platform Snapshot</p>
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
                    <p className="app-kicker">Execution Flow</p>
                    <div className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <Boxes className="mb-1.5 h-4 w-4 text-primary-700" />
                            Upload repository archive
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <Braces className="mb-1.5 h-4 w-4 text-primary-700" />
                            Dispatch analysis jobs
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <Database className="mb-1.5 h-4 w-4 text-primary-700" />
                            Persist semantic graph
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <ShieldCheck className="mb-1.5 h-4 w-4 text-primary-700" />
                            Explore with controls
                        </div>
                    </div>
                </article>

                <article className="app-card p-5">
                    <p className="app-kicker">Quick Entry</p>
                    <div className="mt-3 space-y-2">
                        <Link href="/register" className="block rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                            Create an account
                        </Link>
                        <Link href="/login" className="block rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                            Open dashboard
                        </Link>
                    </div>
                </article>
            </section>
        </main>
    )
}
