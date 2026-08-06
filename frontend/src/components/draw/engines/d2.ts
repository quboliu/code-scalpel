'use client'

import { Boxes } from 'lucide-react'
import type { EngineAdapter, ExportFormat } from '@/components/draw/engines/types'
import { ENGINE_PROMPTS } from '@/components/draw/engines/prompts'

type D2Instance = {
    compile: (input: string) => Promise<{ diagram: unknown; renderOptions?: unknown }>
    render: (diagram: unknown, options?: unknown) => Promise<string>
}

let cached: Promise<D2Instance> | null = null

/** WASM 懒加载：首次切到 D2 引擎时才下载 / 实例化 */
async function getD2(): Promise<D2Instance> {
    if (!cached) {
        // next.config.js 里把 '@terrastruct/d2' alias 到了 dist/browser/index.js
        // 绕开包 package.json exports 字段的 bug（webpack 拒绝 types 出现在 default 之后）
        cached = import('@terrastruct/d2').then((m: unknown) => {
            const Klass = (m as { D2: new () => D2Instance }).D2
            return new Klass()
        })
    }
    return cached
}

const DEFAULT_SOURCE = `# D2 示意
start: 开始
process: 处理
end: 结束

start -> process: 流程
process -> end: 完成
`

const PROMPTS = ENGINE_PROMPTS.d2!

async function renderClient(source: string): Promise<string> {
    const d2 = await getD2()
    const compiled = await d2.compile(source)
    return d2.render(compiled.diagram, { pad: 20 })
}

async function exportFn(source: string, format: ExportFormat): Promise<Blob> {
    if (format !== 'svg') {
        throw new Error(`D2 ${format} export not implemented in Phase 2`)
    }
    const svg = await renderClient(source)
    return new Blob([svg], { type: 'image/svg+xml' })
}

export const d2Adapter: EngineAdapter = {
    id: 'd2',
    name: 'D2',
    kind: 'code',

    sourceFormat: 'd2',
    monacoLanguage: 'd2', // Phase 4 注入 Monarch tokenizer
    defaultSource: DEFAULT_SOURCE,
    sourceContextLabel: 'Current D2 code',

    validate: (source) => {
        if (!source.trim()) return [{ line: 0, message: '源码为空' }]
        return null
    },

    renderClient,

    export: exportFn,

    aiMeta: {
        systemPrompt: PROMPTS.systemPrompt,
        supportedDiagramTypes: PROMPTS.supportedDiagramTypes,
        postprocess: PROMPTS.postprocess,
        modifyPromptTemplate: PROMPTS.modifyPromptTemplate,
    },

    icon: Boxes,
}
