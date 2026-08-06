'use client'

import { GitBranch } from 'lucide-react'
import type { EngineAdapter, ExportFormat } from '@/components/draw/engines/types'
import { ENGINE_PROMPTS } from '@/components/draw/engines/prompts'

import type { Graphviz } from '@hpcc-js/wasm-graphviz'

let cached: Promise<Graphviz> | null = null

/** WASM 懒加载：首次切到 Graphviz 引擎时才下载 / 实例化（~5MB） */
async function getGraphviz(): Promise<Graphviz> {
    if (!cached) {
        cached = import('@hpcc-js/wasm-graphviz').then((m) => m.Graphviz.load())
    }
    return cached
}

const DEFAULT_SOURCE = `digraph G {
    rankdir=LR
    Start [shape=box, style=rounded]
    Decision [shape=diamond, label="判断"]
    Process [shape=box, label="处理"]
    End [shape=box, style=rounded]

    Start -> Decision
    Decision -> Process [label="是"]
    Decision -> End [label="否"]
    Process -> End
}
`

const PROMPTS = ENGINE_PROMPTS.graphviz!

async function renderClient(source: string): Promise<string> {
    const gv = await getGraphviz()
    return gv.layout(source, 'svg', 'dot')
}

async function exportFn(source: string, format: ExportFormat): Promise<Blob> {
    if (format !== 'svg') {
        throw new Error(`Graphviz ${format} export not implemented in Phase 1`)
    }
    const svg = await renderClient(source)
    return new Blob([svg], { type: 'image/svg+xml' })
}

export const graphvizAdapter: EngineAdapter = {
    id: 'graphviz',
    name: 'Graphviz',
    kind: 'code',

    sourceFormat: 'dot',
    monacoLanguage: 'dot', // Phase 4 注入 Monarch tokenizer
    defaultSource: DEFAULT_SOURCE,
    sourceContextLabel: 'Current Graphviz DOT code',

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

    icon: GitBranch,
}
