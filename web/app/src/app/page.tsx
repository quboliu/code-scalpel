import Link from 'next/link'
import { ArrowRight, GitBranch, Layers, Search, Zap } from 'lucide-react'

export default function HomePage() {
    return (
        <main className="min-h-screen">
            {/* Hero Section */}
            <div className="relative isolate px-6 pt-14 lg:px-8">
                <div className="mx-auto max-w-2xl py-32 sm:py-48 lg:py-56">
                    <div className="text-center">
                        <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-6xl">
                            <span className="text-primary-600">Code Scalpel</span>
                        </h1>
                        <p className="mt-4 text-xl text-gray-600">
                            Semantic Code Analysis Platform
                        </p>
                        <p className="mt-6 text-lg leading-8 text-gray-600">
                            Transform your codebase into an interactive knowledge graph.
                            Understand call relationships, dependencies, and architecture at a glance.
                        </p>
                        <div className="mt-10 flex items-center justify-center gap-x-6">
                            <Link
                                href="/register"
                                className="rounded-md bg-primary-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-primary-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 transition-colors"
                            >
                                Get Started
                            </Link>
                            <Link
                                href="/login"
                                className="text-sm font-semibold leading-6 text-gray-900 hover:text-primary-600 transition-colors flex items-center gap-1"
                            >
                                Sign In <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>
                    </div>
                </div>
            </div>

            {/* Features Section */}
            <div className="bg-white py-24 sm:py-32">
                <div className="mx-auto max-w-7xl px-6 lg:px-8">
                    <div className="mx-auto max-w-2xl lg:text-center">
                        <h2 className="text-base font-semibold leading-7 text-primary-600">
                            Analyze Smarter
                        </h2>
                        <p className="mt-2 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
                            Everything you need to understand your code
                        </p>
                    </div>
                    <div className="mx-auto mt-16 max-w-2xl sm:mt-20 lg:mt-24 lg:max-w-4xl">
                        <dl className="grid max-w-xl grid-cols-1 gap-x-8 gap-y-10 lg:max-w-none lg:grid-cols-2 lg:gap-y-16">
                            <div className="relative pl-16">
                                <dt className="text-base font-semibold leading-7 text-gray-900">
                                    <div className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
                                        <GitBranch className="h-6 w-6 text-white" />
                                    </div>
                                    Call Graph Visualization
                                </dt>
                                <dd className="mt-2 text-base leading-7 text-gray-600">
                                    See how functions call each other with interactive graphs.
                                    Zoom, pan, and explore your codebase visually.
                                </dd>
                            </div>
                            <div className="relative pl-16">
                                <dt className="text-base font-semibold leading-7 text-gray-900">
                                    <div className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
                                        <Layers className="h-6 w-6 text-white" />
                                    </div>
                                    Multi-Language Support
                                </dt>
                                <dd className="mt-2 text-base leading-7 text-gray-600">
                                    Analyze Go, Java, and Python codebases with consistent
                                    semantic understanding across languages.
                                </dd>
                            </div>
                            <div className="relative pl-16">
                                <dt className="text-base font-semibold leading-7 text-gray-900">
                                    <div className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
                                        <Search className="h-6 w-6 text-white" />
                                    </div>
                                    Semantic Search
                                </dt>
                                <dd className="mt-2 text-base leading-7 text-gray-600">
                                    Find functions, types, and dependencies using natural
                                    language queries powered by knowledge graphs.
                                </dd>
                            </div>
                            <div className="relative pl-16">
                                <dt className="text-base font-semibold leading-7 text-gray-900">
                                    <div className="absolute left-0 top-0 flex h-10 w-10 items-center justify-center rounded-lg bg-primary-600">
                                        <Zap className="h-6 w-6 text-white" />
                                    </div>
                                    Fast Analysis
                                </dt>
                                <dd className="mt-2 text-base leading-7 text-gray-600">
                                    Containerized workers analyze your code in parallel.
                                    Get results in minutes, not hours.
                                </dd>
                            </div>
                        </dl>
                    </div>
                </div>
            </div>

            {/* Footer */}
            <footer className="bg-gray-900 text-white py-8">
                <div className="max-w-7xl mx-auto px-6 text-center">
                    <p className="text-gray-400">
                        © 2026 Code Scalpel. Open Source Project.
                    </p>
                </div>
            </footer>
        </main>
    )
}
