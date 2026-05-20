'use client'

import { isValidElement, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
import { MarkmapDiagram } from './MarkmapDiagram'

/**
 * MarkdownView —— 可复用的 markdown 渲染组件。
 *
 * 在标准 ReactMarkdown + remark-gfm 基础上，把图表语言的 fenced code block
 * 渲染成实际图形，普通代码块仍按代码显示。
 *
 * 支持的图引擎（fenced block 语言标识）：
 *  - mermaid               → GraphRenderer（客户端 mermaid.js）
 *  - graphviz / dot        → GraphRenderer（客户端 @viz-js/viz WASM）
 *  - d2                    → GraphRenderer（后端 /render/d2 代理）
 *  - plantuml              → GraphRenderer（后端 /render/plantuml 代理）
 *  - markmap               → MarkmapDiagram（客户端 markmap-lib + markmap-view）
 *
 * 失败降级：GraphRenderer / MarkmapDiagram 内部各自 try/catch，
 * 渲染错误时局部显示错误信息，不影响同页其它内容、不崩页。
 */

/** GraphRenderer 能直接处理的引擎集合（markmap 单独走 MarkmapDiagram）。 */
const GRAPH_ENGINES: Record<string, GraphEngine> = {
    mermaid: 'mermaid',
    graphviz: 'graphviz',
    dot: 'graphviz', // dot 是 graphviz 的源码格式别名
    d2: 'd2',
    plantuml: 'plantuml',
}

/** 从 code 元素的 className 解析出 fenced block 语言（小写）。 */
function getLanguage(className: unknown): string | null {
    if (typeof className !== 'string') return null
    const m = /language-([\w-]+)/.exec(className)
    return m ? m[1].toLowerCase() : null
}

/**
 * 把 React 子节点里的纯文本抽出来（fenced block 的源码）。
 * ReactMarkdown 把 code 块内容作为 string children 传入，多数情况下直接就是字符串。
 */
function extractText(node: ReactNode): string {
    if (typeof node === 'string') return node
    if (typeof node === 'number') return String(node)
    if (Array.isArray(node)) return node.map(extractText).join('')
    if (isValidElement(node)) {
        return extractText((node.props as { children?: ReactNode }).children)
    }
    return ''
}

/**
 * 自定义 pre 组件。
 *
 * ReactMarkdown 会把 fenced code block 渲染成 <pre><code class="language-xxx">…</code></pre>。
 * 图表需要渲染成 <svg> 等块级元素，不能合法地嵌在 <pre> 里，因此在 pre 这一层拦截：
 *  - 子节点是图表语言的 code → 直接返回图组件（不包 <pre>）
 *  - 否则 → 正常渲染 <pre>
 */
function Pre(props: ComponentPropsWithoutRef<'pre'>) {
    const { children, ...rest } = props
    const child = Array.isArray(children) ? children[0] : children

    if (isValidElement(child)) {
        const childProps = child.props as { className?: string; children?: ReactNode }
        const lang = getLanguage(childProps.className)
        if (lang) {
            const source = extractText(childProps.children).replace(/\n$/, '')
            if (lang === 'markmap') {
                return <MarkmapDiagram source={source} />
            }
            const engine = GRAPH_ENGINES[lang]
            if (engine) {
                return (
                    <div className="my-4">
                        <GraphRenderer engine={engine} source={source} />
                    </div>
                )
            }
        }
    }

    // 普通代码块：正常渲染 <pre>
    return <pre {...rest}>{children}</pre>
}

export interface MarkdownViewProps {
    /** 待渲染的 markdown 源文本。 */
    markdown: string
    /** 外层容器类名，通常传 prose typography 样式。 */
    className?: string
}

export function MarkdownView({ markdown, className }: MarkdownViewProps) {
    return (
        <div className={className}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ pre: Pre }}>
                {markdown}
            </ReactMarkdown>
        </div>
    )
}
