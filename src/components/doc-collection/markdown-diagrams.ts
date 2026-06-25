import { normalizeHeadingText } from './markdown-headings'

/**
 * 从 markdown 源文本里扫描出会被 MarkdownView 渲染成图形的 fenced 代码块，
 * 供 profile 右栏「图索引」生成可点目录（task 202606220232 FE2）。
 *
 * 引擎集合与 MarkdownView 的 GRAPH_ENGINES 一一对应：mermaid / graphviz / dot /
 * d2 / plantuml。这些块在 DOM 里会被打上 `.markdown-diagram-block` 类，且渲染
 * 顺序与本扫描的源码顺序一致，因此「图索引」可用 index 与 DOM 节点对齐做跳转。
 */
export interface DiagramBlock {
    /** 在所有图块中的 0-based 顺序，与 DOM `.markdown-diagram-block` 顺序对齐。 */
    index: number
    /** 归一化后的引擎名（dot 归一为 graphviz，与 MarkdownView 传给 GraphRenderer 的一致）。 */
    engine: string
    /** 最近一个上文标题文本，无则为空串，由调用方兜底成「图 N」。 */
    title: string
}

const DIAGRAM_LANGS = new Set(['mermaid', 'graphviz', 'dot', 'd2', 'plantuml'])
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})\s*([\w-]+)?/
const HEADING_RE = /^ {0,3}(#{1,6})\s+(.*?)\s*$/

export function extractDiagramBlocks(markdown: string): DiagramBlock[] {
    const blocks: DiagramBlock[] = []
    let fenceChar: '`' | '~' | null = null
    let fenceLength = 0
    let lastHeading = ''
    let index = 0

    for (const line of markdown.split(/\r?\n/)) {
        const fence = line.match(FENCE_RE)
        if (fence) {
            const marker = fence[1]
            const char = marker[0] as '`' | '~'
            if (!fenceChar) {
                // 开栏
                fenceChar = char
                fenceLength = marker.length
                const lang = (fence[2] || '').toLowerCase()
                if (DIAGRAM_LANGS.has(lang)) {
                    blocks.push({
                        index: index++,
                        engine: lang === 'dot' ? 'graphviz' : lang,
                        title: lastHeading,
                    })
                }
                continue
            }
            if (char === fenceChar && marker.length >= fenceLength) {
                // 闭栏
                fenceChar = null
                fenceLength = 0
            }
            continue
        }

        if (fenceChar) continue

        const heading = line.match(HEADING_RE)
        if (heading) {
            lastHeading = normalizeHeadingText(heading[2].replace(/\s+#+\s*$/, '').trim())
        }
    }

    return blocks
}
