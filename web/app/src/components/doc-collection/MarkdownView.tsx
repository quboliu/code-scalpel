'use client'

import { isValidElement, useMemo, type ComponentPropsWithoutRef, type CSSProperties, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
import { MarkmapDiagram } from './MarkmapDiagram'
import { createHeadingId } from './markdown-headings'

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

type MarkdownTheme = 'default' | 'things'

type MdastNode = {
    type: string
    value?: string
    url?: string
    title?: string | null
    checked?: boolean | null
    children?: MdastNode[]
    data?: {
        hName?: string
        hProperties?: Record<string, unknown>
    }
}

const SKIP_INLINE_TRANSFORM = new Set(['code', 'inlineCode', 'link', 'linkReference', 'definition'])
const OBSIDIAN_INLINE_TOKEN = /(\[\[([^\]\n]+?)\]\]|==([^=\n]+?)==|(^|[\s([{"'，。；、])#([\w\u00c0-\uffff/-]+))/g

function textNode(value: string): MdastNode {
    return { type: 'text', value }
}

function markNode(value: string): MdastNode {
    return {
        type: 'thingsMark',
        data: { hName: 'mark' },
        children: [textNode(value)],
    }
}

function wikiLinkNode(value: string): MdastNode {
    const [rawTarget, rawLabel] = value.split('|')
    const target = rawTarget.trim()
    const label = (rawLabel ?? rawTarget).trim()
    return {
        type: 'link',
        url: `#${encodeURIComponent(target)}`,
        title: null,
        data: {
            hProperties: {
                className: ['internal-link'],
                'data-wikilink': target,
            },
        },
        children: [textNode(label || target)],
    }
}

function tagNode(value: string): MdastNode {
    return {
        type: 'link',
        url: `#tag-${encodeURIComponent(value)}`,
        title: null,
        data: {
            hProperties: {
                className: ['tag'],
                'data-tag': value,
            },
        },
        children: [textNode(`#${value}`)],
    }
}

function splitObsidianInline(value: string): MdastNode[] {
    const nodes: MdastNode[] = []
    let lastIndex = 0

    OBSIDIAN_INLINE_TOKEN.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = OBSIDIAN_INLINE_TOKEN.exec(value)) !== null) {
        const token = match[0]
        const start = match.index ?? 0
        const end = start + token.length
        const wikiValue = match[2]
        const markValue = match[3]
        const tagPrefix = match[4] ?? ''
        const tagValue = match[5]

        if (tagValue) {
            const tagStart = start + tagPrefix.length
            if (tagStart > lastIndex) nodes.push(textNode(value.slice(lastIndex, tagStart)))
            nodes.push(tagNode(tagValue))
            lastIndex = end
            continue
        }

        if (start > lastIndex) nodes.push(textNode(value.slice(lastIndex, start)))
        if (wikiValue) {
            nodes.push(wikiLinkNode(wikiValue))
        } else if (markValue) {
            nodes.push(markNode(markValue))
        }
        lastIndex = end
    }

    if (lastIndex === 0) return [textNode(value)]
    if (lastIndex < value.length) nodes.push(textNode(value.slice(lastIndex)))
    return nodes
}

function transformInlineSyntax(node: MdastNode): void {
    if (!node.children || SKIP_INLINE_TRANSFORM.has(node.type)) return

    const nextChildren: MdastNode[] = []
    let changed = false

    for (const child of node.children) {
        if (child.type === 'text' && child.value) {
            const replacements = splitObsidianInline(child.value)
            nextChildren.push(...replacements)
            changed ||= replacements.length !== 1 || replacements[0].value !== child.value
        } else {
            transformInlineSyntax(child)
            nextChildren.push(child)
        }
    }

    if (changed) node.children = nextChildren
}

function firstParagraphTextNode(node: MdastNode): MdastNode | null {
    const paragraph = node.children?.[0]
    const firstChild = paragraph?.children?.[0]
    if (paragraph?.type !== 'paragraph' || firstChild?.type !== 'text') return null
    return firstChild
}

function applyTaskMetadata(node: MdastNode): void {
    if (node.type === 'listItem') {
        let marker: string | null = typeof node.checked === 'boolean' ? (node.checked ? 'x' : ' ') : null

        if (marker === null) {
            const firstText = firstParagraphTextNode(node)
            const value = firstText?.value
            const match = value?.match(/^\[([^\]\n])\]\s+/)
            if (match && firstText && value !== undefined) {
                marker = match[1]
                firstText.value = value.slice(match[0].length)
                node.checked = marker === ' ' ? false : true
            }
        }

        if (marker !== null) {
            node.data = node.data ?? {}
            node.data.hProperties = {
                ...(node.data.hProperties ?? {}),
                className: ['task-list-item', marker !== ' ' ? 'is-checked' : ''].filter(Boolean),
                'data-task': marker,
            }
        }
    }

    node.children?.forEach(applyTaskMetadata)
}

function remarkObsidianThings() {
    return (tree: MdastNode) => {
        applyTaskMetadata(tree)
        transformInlineSyntax(tree)
    }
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
        if (node.type === 'img') {
            return (node.props as { alt?: string }).alt || ''
        }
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
function Pre(props: ComponentPropsWithoutRef<'pre'> & { renderDiagrams?: boolean }) {
    const { children, renderDiagrams = true, ...rest } = props
    const child = Array.isArray(children) ? children[0] : children

    if (renderDiagrams && isValidElement(child)) {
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
                        <GraphRenderer engine={engine} source={source} errorMode="summary" />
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
    /** 渲染主题。默认使用 Things，所有 Markdown 场景保持统一。 */
    theme?: MarkdownTheme
    /** 小容器内使用的紧凑排版，例如聊天气泡、侧栏和解释面板。 */
    compact?: boolean
    /** 是否为 h1-h6 生成稳定 anchor id。默认关闭，避免影响既有 markdown 场景。 */
    headingAnchors?: boolean
    /** heading anchor id 前缀，用于同页多份 markdown 时避免 id 冲突。 */
    headingIdPrefix?: string
    /** 预览模式禁用图表组件渲染，用于卡片列表等小尺寸高密度场景。 */
    preview?: boolean
    /** 外层容器 inline style；用于注入 CSS variables 如 padding。 */
    bodyStyle?: CSSProperties
}

type HeadingTag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'

function renderHeading(
    Tag: HeadingTag,
    props: ComponentPropsWithoutRef<'h1'>,
    counts: Record<string, number>,
    prefix?: string
) {
    const { children, ...rest } = props
    return (
        <Tag {...rest} id={createHeadingId(extractText(children), counts, prefix)}>
            {children}
        </Tag>
    )
}

export function MarkdownView({ markdown, className, theme = 'things', compact = false, headingAnchors = false, headingIdPrefix = '', preview = false, bodyStyle }: MarkdownViewProps) {
    const headingCounts: Record<string, number> = {}

    const remarkPlugins = useMemo(
        () => (theme === 'things' ? [remarkGfm, remarkObsidianThings] : [remarkGfm]),
        [theme]
    )
    const components = {
        pre: (props: ComponentPropsWithoutRef<'pre'>) => <Pre {...props} renderDiagrams={!preview} />,
        ...(headingAnchors ? {
            h1: (props: ComponentPropsWithoutRef<'h1'>) => renderHeading('h1', props, headingCounts, headingIdPrefix),
            h2: (props: ComponentPropsWithoutRef<'h2'>) => renderHeading('h2', props, headingCounts, headingIdPrefix),
            h3: (props: ComponentPropsWithoutRef<'h3'>) => renderHeading('h3', props, headingCounts, headingIdPrefix),
            h4: (props: ComponentPropsWithoutRef<'h4'>) => renderHeading('h4', props, headingCounts, headingIdPrefix),
            h5: (props: ComponentPropsWithoutRef<'h5'>) => renderHeading('h5', props, headingCounts, headingIdPrefix),
            h6: (props: ComponentPropsWithoutRef<'h6'>) => renderHeading('h6', props, headingCounts, headingIdPrefix),
        } : {}),
    }

    if (theme === 'things') {
        return (
            <div
                className={['things-markdown theme-light fancy-code fancy-highlight heading-underline-color', compact ? 'compact-markdown' : '', className].filter(Boolean).join(' ')}
                style={bodyStyle}
            >
                <div className="markdown-reading-view">
                    <div className="markdown-preview-view markdown-rendered">
                        <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
                            {markdown}
                        </ReactMarkdown>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className={className} style={bodyStyle}>
            <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
                {markdown}
            </ReactMarkdown>
        </div>
    )
}
