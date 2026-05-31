'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import type { DocViewMode } from '@/components/doc-collection/markdown-live-preview'

// CM6 触碰 DOM，必须 ssr:false
const MarkdownLiveEditor = dynamic(
    () => import('@/components/doc-collection/MarkdownLiveEditor').then((m) => m.MarkdownLiveEditor),
    { ssr: false, loading: () => <div className="p-6 text-sm text-neutral-400">加载编辑器…</div> },
)

const SAMPLE = `# Code Scalpel 文档创作台

这是 **Live Preview** 的 spike 验证。把光标移到下面任意一行，**语法符号**会自动揭开。

## 二级标题：边打边渲染

正文里可以有 *斜体*、**粗体**、还有 \`行内代码\` 三种 inline 装饰。

中文混排测试：我们要确认 **粗体中文** 和 \`代码片段\` 在中文语境下也能正确渲染，并且不破坏中文输入法。

嵌套用例（codex 复审 #1 修复）：***粗斜体三星*** 以及 **加粗里带 \`行内码\` 的文字**。

### 三级标题

- 普通列表项一
- 普通列表项二（spike 阶段列表暂不做装饰）

> 引用块 spike 暂不处理，保持源码。
`

export default function Cm6SpikePage() {
    const [mode, setMode] = useState<DocViewMode>('live')
    const [value, setValue] = useState(SAMPLE)

    return (
        <main className="mx-auto max-w-4xl px-6 py-10">
            <div className="mb-4 flex items-center justify-between">
                <h1 className="text-lg font-semibold text-neutral-900">CM6 Live Preview · S-1 spike</h1>
                <div className="inline-flex overflow-hidden rounded-lg border border-black/10 text-sm">
                    {(['live', 'source'] as const).map((m) => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => setMode(m)}
                            className={
                                m === mode
                                    ? 'bg-neutral-900 px-4 py-1.5 font-medium text-white'
                                    : 'bg-white px-4 py-1.5 text-neutral-600 hover:bg-neutral-50'
                            }
                        >
                            {m === 'live' ? 'Live Preview' : 'Source'}
                        </button>
                    ))}
                </div>
            </div>

            <div className="h-[440px] rounded-xl border border-black/[0.08] bg-white shadow-sm">
                <MarkdownLiveEditor value={value} onChange={setValue} mode={mode} />
            </div>

            <details className="mt-4 rounded-lg border border-black/[0.06] bg-neutral-50 p-3">
                <summary className="cursor-pointer text-xs font-medium text-neutral-500">
                    当前 markdown 真源（验证往返无损）· {value.length} 字
                </summary>
                <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs text-neutral-700">{value}</pre>
            </details>
        </main>
    )
}
