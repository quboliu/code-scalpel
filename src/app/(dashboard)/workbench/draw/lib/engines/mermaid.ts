'use client'

import { Network } from 'lucide-react'
import type { EngineAdapter, ExportFormat } from './types'
import { ENGINE_PROMPTS } from './prompts'
import { renderMermaidSafely } from '@/lib/mermaid/safe-render'
import { sanitizeSvg } from '@/lib/studio/sanitizeSvg'

let mermaidInitialized = false
let renderSeq = 0

async function getMermaid() {
    const mod = await import('mermaid')
    const mermaid = mod.default
    if (!mermaidInitialized) {
        mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'strict',
            theme: 'default',
            flowchart: { useMaxWidth: true },
        })
        mermaidInitialized = true
    }
    return mermaid
}

const DEFAULT_SOURCE = `flowchart TD
    A[开始] --> B{判断}
    B -->|是| C[执行]
    B -->|否| D[结束]
    C --> D
`

const PROMPTS = ENGINE_PROMPTS.mermaid!

async function renderClient(source: string): Promise<string> {
    const mermaid = await getMermaid()
    const id = `mmd-v2-${++renderSeq}`
    return sanitizeSvg(await renderMermaidSafely(mermaid, id, source))
}

async function validate(source: string) {
    try {
        const mermaid = await getMermaid()
        await mermaid.parse(source)
        return null
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err)
        return [{ line: 0, message: msg }]
    }
}

async function exportFn(source: string, format: ExportFormat): Promise<Blob> {
    const svg = await renderClient(source)
    if (format === 'svg') {
        return new Blob([svg], { type: 'image/svg+xml' })
    }
    // Phase 1 仅交付 SVG；PNG/PDF 在 Phase 4 统一接 export.ts
    throw new Error(`Mermaid ${format} export not implemented in Phase 1`)
}

export const mermaidAdapter: EngineAdapter = {
    id: 'mermaid',
    name: 'Mermaid',
    kind: 'code',

    sourceFormat: 'mermaid',
    monacoLanguage: 'mermaid', // Phase 4 注入 Monarch tokenizer，见 lib/monaco-languages.ts
    defaultSource: DEFAULT_SOURCE,
    sourceContextLabel: 'Current Mermaid code',

    validate: (source) => {
        // 同步签名，但底层是异步：调用方需自己 await mermaid.parse；
        // 此处保持 null 表示"由 render 报错驱动"，避免双重解析。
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

    icon: Network,
}

// 暴露给调试 / 测试
export const _internal = { validate }
