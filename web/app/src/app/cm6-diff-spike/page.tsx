'use client'

import dynamic from 'next/dynamic'

const MarkdownDiffView = dynamic(
    () => import('@/components/doc-collection/MarkdownDiffView').then((m) => m.MarkdownDiffView),
    { ssr: false, loading: () => <div className="p-6 text-sm text-neutral-400">加载 diff…</div> },
)

const ORIGINAL = `# 代码手术刀

这是一个项目简介。

## 功能

- 调用图谱
- 影响地图

旧的结尾段落，会被删除。
`

const PROPOSED = `# 代码手术刀

这是一个面向 AI 时代的代码库解剖工具，帮助人类快速理解大型项目。

## 功能

- 调用图谱
- 影响地图
- 架构文档生成

## 新增章节

这是提案新增的一段内容。
`

export default function Cm6DiffSpikePage() {
    return (
        <main className="mx-auto max-w-3xl px-6 py-10">
            <h1 className="mb-4 text-lg font-semibold">MarkdownDiffView · S-5 diff spike</h1>
            <div className="h-[520px] rounded-xl border border-black/[0.08] bg-white shadow-sm">
                <MarkdownDiffView original={ORIGINAL} proposed={PROPOSED} className="h-full w-full p-2" />
            </div>
        </main>
    )
}
