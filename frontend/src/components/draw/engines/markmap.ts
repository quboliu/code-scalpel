'use client'

import { BrainCircuit } from 'lucide-react'
import type { EngineAdapter, ExportFormat } from '@/components/draw/engines/types'
import { ENGINE_PROMPTS } from '@/components/draw/engines/prompts'

/**
 * markmap 引擎适配器 —— 把 Markdown 渲染成可缩放的放射状思维导图。
 *
 * 与 mermaid / graphviz / d2 不同：markmap-view 的 Markmap.create 不直接返回 SVG
 * 字符串，而是把图渲染进一个"活的 DOM <svg>"（d3 布局 + getBBox 文本测量都依赖
 * 真实 DOM）。因此这里走「离屏 SVG 渲染 → 序列化成字符串」桥接，使 markmap 仍是
 * 一个标准 `code` 引擎、renderClient(): Promise<string> 契约不变，PreviewPanel /
 * CanvasArea / export.ts 全部零改动复用。
 *
 * 依赖走 markmap-lib 的 no-plugins 子路径（跳过 katex / prismjs 等重插件），
 * 思维导图核心能力不受影响。
 */

const SVG_NS = 'http://www.w3.org/2000/svg'

// 离屏渲染视口尺寸：给 markmap 一个固定画布算布局，fit() 后 viewBox 会收敛到内容。
const OFFSCREEN_WIDTH = 1280
const OFFSCREEN_HEIGHT = 720

type MarkmapTransformer = {
    transform: (content: string) => { root: unknown }
}

type MarkmapInstance = {
    fit: (maxScale?: number) => Promise<void>
    destroy: () => void
}

type MarkmapDeps = {
    transformer: MarkmapTransformer
    createMarkmap: (
        svg: SVGElement,
        opts: Record<string, unknown>,
        data: unknown,
    ) => MarkmapInstance
}

let cachedDeps: Promise<MarkmapDeps> | null = null

/** 懒加载：首次切到 markmap 引擎时才动态 import markmap 全家桶并实例化 Transformer。 */
async function getMarkmapDeps(): Promise<MarkmapDeps> {
    if (!cachedDeps) {
        cachedDeps = (async () => {
            // no-plugins：跳过 katex / prismjs，思维导图核心不受影响、体积更小。
            const libMod = (await import('markmap-lib/no-plugins')) as unknown as {
                Transformer: new () => MarkmapTransformer
            }
            const viewMod = (await import('markmap-view')) as unknown as {
                Markmap: {
                    create: (
                        svg: SVGElement,
                        opts: Record<string, unknown>,
                        data: unknown,
                    ) => MarkmapInstance
                }
            }
            return {
                transformer: new libMod.Transformer(),
                createMarkmap: viewMod.Markmap.create,
            }
        })()
    }
    return cachedDeps
}

const DEFAULT_SOURCE = `# Code Scalpel

## 分析
- 代码图谱
- 调用链
- 依赖分析

## 创作
- 文档生成
- Draw 绘图
  - mermaid / d2
  - markmap 思维导图

## 自动化
- Agent
- MCP

## 部署
- Docker
- Kubernetes
`

const PROMPTS = ENGINE_PROMPTS.markmap!

/**
 * 离屏渲染：在 document.body 上挂一个移出视口的宿主，渲染 markmap 后用
 * XMLSerializer 把 <svg> 序列化成独立字符串，最后清理宿主节点。
 */
async function renderClient(source: string): Promise<string> {
    if (!source.trim()) {
        throw new Error('源码为空')
    }
    if (typeof document === 'undefined') {
        // 防御性：renderClient 仅应在浏览器调用（PreviewPanel 'use client'）。
        throw new Error('markmap 渲染只能在浏览器环境执行')
    }

    const deps = await getMarkmapDeps()
    const { root } = deps.transformer.transform(source)

    // 离屏宿主：绝对定位 + 移出视口，但仍 attach 到 DOM —— markmap 的 d3 布局
    // 依赖 getBBox() 测量文本，要求 <svg> 在"活的 DOM"里。
    const host = document.createElement('div')
    host.style.position = 'absolute'
    host.style.left = '-99999px'
    host.style.top = '0'
    host.style.width = `${OFFSCREEN_WIDTH}px`
    host.style.height = `${OFFSCREEN_HEIGHT}px`
    host.style.pointerEvents = 'none'
    host.setAttribute('aria-hidden', 'true')

    const svgEl = document.createElementNS(SVG_NS, 'svg')
    svgEl.setAttribute('width', `${OFFSCREEN_WIDTH}`)
    svgEl.setAttribute('height', `${OFFSCREEN_HEIGHT}`)
    host.appendChild(svgEl)
    document.body.appendChild(host)

    let mm: MarkmapInstance | null = null
    try {
        mm = deps.createMarkmap(
            svgEl,
            {
                // duration:0 关闭 d3 过渡动画，避免序列化时布局还在 transition 中。
                duration: 0,
                // 手动 fit，autoFit 会注册 ResizeObserver，离屏场景无意义。
                autoFit: false,
                // 把 markmap 全局样式内嵌进 <svg>，序列化出的 SVG 自带样式可独立渲染。
                embedGlobalCSS: true,
            },
            root,
        )
        // fit() 是 Promise：await 它保证 viewBox / group transform 已落到 DOM。
        await mm.fit()

        // 补 xmlns，保证脱离当前文档上下文后仍是合法独立 SVG（导出 / PNG 转换需要）。
        if (!svgEl.getAttribute('xmlns')) {
            svgEl.setAttribute('xmlns', SVG_NS)
        }
        return new XMLSerializer().serializeToString(svgEl)
    } finally {
        // 必清理：销毁 markmap 实例 + 移除离屏宿主，避免 DOM / observer 泄漏。
        try {
            mm?.destroy()
        } catch {
            /* destroy 失败不应阻断清理 */
        }
        host.remove()
    }
}

async function exportFn(source: string, format: ExportFormat): Promise<Blob> {
    if (format !== 'svg') {
        // PNG / PDF 由 lib/export.ts 基于这里的 SVG 统一转换。
        throw new Error(`markmap ${format} export 由统一导出链路处理`)
    }
    const svg = await renderClient(source)
    return new Blob([svg], { type: 'image/svg+xml' })
}

export const markmapAdapter: EngineAdapter = {
    id: 'markmap',
    name: 'Markmap',
    kind: 'code',

    sourceFormat: 'markdown',
    monacoLanguage: 'markmap', // Markdown 风格 Monarch tokenizer，见 lib/monaco-languages.ts
    defaultSource: DEFAULT_SOURCE,
    sourceContextLabel: 'Current markmap Markdown',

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

    icon: BrainCircuit,
}
