'use client'

import { ScrollText } from 'lucide-react'
import { attachCsrfHeader } from '@/lib/api'
import type { EngineAdapter, ExportFormat } from '@/components/draw/engines/types'
import { ENGINE_PROMPTS } from '@/components/draw/engines/prompts'

const DEFAULT_SOURCE = `@startuml
actor 用户 as U
participant 前端 as F
participant 后端 as B
database 数据库 as D

U -> F: 提交请求
F -> B: API 调用
B -> D: 查询
D --> B: 数据
B --> F: 响应
F --> U: 渲染
@enduml
`

const PROMPTS = ENGINE_PROMPTS.plantuml!

/**
 * PlantUML adapter —— 纯服务端渲染（不在浏览器里跑 Java）。
 * 真实 fetch 在 PreviewPanel 里走 /api/draw/render 代理到 plantuml-server。
 */
async function exportFn(source: string, format: ExportFormat): Promise<Blob> {
    if (format !== 'svg') {
        throw new Error(`PlantUML ${format} export not implemented in Phase 3`)
    }
    const headers = new Headers({ 'Content-Type': 'application/json' })
    attachCsrfHeader(headers, 'POST')
    const res = await fetch('/api/draw/render', {
        method: 'POST',
        headers,
        body: JSON.stringify({ engine: 'plantuml', source, format: 'svg' }),
        credentials: 'same-origin',
    })
    if (!res.ok) {
        const body = await res.json().catch(() => ({ message: `render failed: ${res.status}` }))
        const message =
            (body as { error?: string; message?: string }).error ||
            (body as { message?: string }).message ||
            `render failed: ${res.status}`
        throw new Error(message)
    }
    const svg = await res.text()
    return new Blob([svg], { type: 'image/svg+xml' })
}

export const plantumlAdapter: EngineAdapter = {
    id: 'plantuml',
    name: 'PlantUML',
    kind: 'code',

    sourceFormat: 'plantuml',
    monacoLanguage: 'plantuml', // Phase 4 注入 Monarch tokenizer
    defaultSource: DEFAULT_SOURCE,
    sourceContextLabel: 'Current PlantUML code',

    validate: (source) => {
        if (!source.trim()) return [{ line: 0, message: '源码为空' }]
        if (!/@startuml\b/.test(source)) {
            return [{ line: 0, message: 'PlantUML 源码必须以 @startuml 开始' }]
        }
        return null
    },

    // 没有 renderClient — 通过 renderServer marker 让 PreviewPanel 走 /api/draw/render
    renderServer: 'plantuml-server',

    export: exportFn,

    aiMeta: {
        systemPrompt: PROMPTS.systemPrompt,
        supportedDiagramTypes: PROMPTS.supportedDiagramTypes,
        postprocess: PROMPTS.postprocess,
        modifyPromptTemplate: PROMPTS.modifyPromptTemplate,
    },

    icon: ScrollText,
}
