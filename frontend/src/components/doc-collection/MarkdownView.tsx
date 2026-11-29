'use client'

import Link from 'next/link'
import { isValidElement, useMemo, type ComponentPropsWithoutRef, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import type { PluggableList } from 'unified'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { Highlight, Prism, themes } from 'prism-react-renderer'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
import { cn } from '@/lib/utils'
import { MarkmapDiagram } from './MarkmapDiagram'
import { createHeadingId } from './markdown-headings'
import {
    markdownSurfaceClassName,
    type MarkdownLineSpacing,
    type MarkdownTypography,
} from './markdown-surface'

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

const PRISM_LANGUAGE_ALIASES: Record<string, string> = {
    cc: 'cpp',
    conf: 'ini',
    cxx: 'cpp',
    dockerfile: 'docker',
    env: 'ini',
    fs: 'fsharp',
    h: 'c',
    hpp: 'cpp',
    htm: 'markup',
    html: 'markup',
    js: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    md: 'markdown',
    mdx: 'markdown',
    plist: 'markup',
    ps1: 'powershell',
    py: 'python',
    rb: 'ruby',
    rs: 'rust',
    sh: 'bash',
    shell: 'bash',
    text: 'text',
    plaintext: 'text',
    txt: 'text',
    ts: 'typescript',
    yml: 'yaml',
}

function loadPrismLanguages() {
    const globalObject = globalThis as typeof globalThis & { Prism?: typeof Prism }
    globalObject.Prism = Prism
    try {
        require('prismjs/components/prism-apacheconf')
        require('prismjs/components/prism-applescript')
        require('prismjs/components/prism-clike')
        require('prismjs/components/prism-c')
        require('prismjs/components/prism-cpp')
        require('prismjs/components/prism-arduino')
        require('prismjs/components/prism-bash')
        require('prismjs/components/prism-batch')
        require('prismjs/components/prism-csharp')
        require('prismjs/components/prism-cmake')
        require('prismjs/components/prism-markup')
        require('prismjs/components/prism-css')
        require('prismjs/components/prism-scss')
        require('prismjs/components/prism-sass')
        require('prismjs/components/prism-less')
        require('prismjs/components/prism-dart')
        require('prismjs/components/prism-diff')
        require('prismjs/components/prism-docker')
        require('prismjs/components/prism-elixir')
        require('prismjs/components/prism-erlang')
        require('prismjs/components/prism-fsharp')
        require('prismjs/components/prism-go')
        require('prismjs/components/prism-yaml')
        require('prismjs/components/prism-markdown')
        require('prismjs/components/prism-graphql')
        require('prismjs/components/prism-groovy')
        require('prismjs/components/prism-haskell')
        require('prismjs/components/prism-regex')
        require('prismjs/components/prism-javascript')
        require('prismjs/components/prism-json')
        require('prismjs/components/prism-http')
        require('prismjs/components/prism-ini')
        require('prismjs/components/prism-java')
        require('prismjs/components/prism-json5')
        require('prismjs/components/prism-jsonp')
        require('prismjs/components/prism-markup-templating')
        require('prismjs/components/prism-php')
        require('prismjs/components/prism-javadoclike')
        require('prismjs/components/prism-sql')
        require('prismjs/components/prism-typescript')
        require('prismjs/components/prism-jsdoc')
        require('prismjs/components/prism-jsx')
        require('prismjs/components/prism-kotlin')
        require('prismjs/components/prism-latex')
        require('prismjs/components/prism-lua')
        require('prismjs/components/prism-makefile')
        require('prismjs/components/prism-nginx')
        require('prismjs/components/prism-objectivec')
        require('prismjs/components/prism-perl')
        require('prismjs/components/prism-powershell')
        require('prismjs/components/prism-protobuf')
        require('prismjs/components/prism-python')
        require('prismjs/components/prism-r')
        require('prismjs/components/prism-ruby')
        require('prismjs/components/prism-rust')
        require('prismjs/components/prism-scala')
        require('prismjs/components/prism-scheme')
        require('prismjs/components/prism-solidity')
        require('prismjs/components/prism-swift')
        require('prismjs/components/prism-toml')
        require('prismjs/components/prism-tsx')
        require('prismjs/components/prism-vim')
        require('prismjs/components/prism-wasm')
    } catch {
        // The base prism-react-renderer bundle still highlights common web languages.
    }
}

loadPrismLanguages()

type MarkdownTheme = 'default' | 'hf'

type MdastNode = {
    type: string
    value?: string
    alt?: string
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
const OBSIDIAN_INLINE_TOKEN = /(!\[\[([^\]\n]+?)\]\]|\[\[([^\]\n]+?)\]\]|==([^=\n]+?)==|(^|[\s([{"'，。；、])#([\w\u00c0-\uffff/-]+))/g
const IMAGE_URL_RE = /\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i

function textNode(value: string): MdastNode {
    return { type: 'text', value }
}

function markNode(value: string): MdastNode {
    return {
        type: 'obsidianMark',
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

function parseObsidianEmbed(value: string) {
    const [rawTarget, ...rawParts] = value.split('|')
    const target = rawTarget.trim()
    const parts = rawParts.map((part) => part.trim()).filter(Boolean)
    const size = parts.find((part) => /^\d{2,5}(?:x\d{2,5})?$/.test(part))
    const caption = parts.find((part) => part !== size) ?? ''
    const [width, height] = size?.split('x') ?? []
    return {
        target,
        caption,
        width: width ? Number(width) : undefined,
        height: height ? Number(height) : undefined,
    }
}

function imageAltFromUrl(url: string) {
    const leaf = decodeURIComponent(url.split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '')
    return leaf.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'image'
}

function imageNode(value: string): MdastNode {
    const { target, caption, width, height } = parseObsidianEmbed(value)
    const props: Record<string, unknown> = {
        className: ['markdown-image', 'obsidian-image'],
        'data-obsidian-embed': target,
    }
    if (width) props.width = width
    if (height) props.height = height
    return {
        type: 'image',
        url: target,
        title: caption || null,
        alt: caption || imageAltFromUrl(target),
        data: { hProperties: props },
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
        const embedValue = match[2]
        const wikiValue = match[3]
        const markValue = match[4]
        const tagPrefix = match[5] ?? ''
        const tagValue = match[6]

        if (tagValue) {
            const tagStart = start + tagPrefix.length
            if (tagStart > lastIndex) nodes.push(textNode(value.slice(lastIndex, tagStart)))
            nodes.push(tagNode(tagValue))
            lastIndex = end
            continue
        }

        if (start > lastIndex) nodes.push(textNode(value.slice(lastIndex, start)))
        if (embedValue) {
            const { target } = parseObsidianEmbed(embedValue)
            nodes.push(IMAGE_URL_RE.test(target) ? imageNode(embedValue) : wikiLinkNode(embedValue))
        } else if (wikiValue) {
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

function remarkObsidianMarkdown() {
    return (tree: MdastNode) => {
        applyTaskMetadata(tree)
        transformInlineSyntax(tree)
    }
}

// 把 profile 等正文里的 `path/to/file.ext:line`（含 `:start-end`）确定性 linkify 成
// 跳转文件查看器（?path=&line=）的内链，供切片5 深链导航（task 202606220616）。
// 要求路径含至少一个 `/`（避开 domain:port 之类误匹配），跳过 code/link 节点。
const FILE_REF_TOKEN = /(?:[\w.\-]+\/)+[\w.\-]+\.\w{1,6}:\d+(?:-\d+)?/g
const FILE_REF_FULL = /^(?:[\w.\-]+\/)+[\w.\-]+\.\w{1,6}:\d+(?:-\d+)?$/
const SOURCE_CITATION_TOKEN = /\[\[source:([^\]\n]+?)\]\]/g

function sourceLocation(raw: string): { path: string; line: string; endLine?: string } | null {
    const match = raw.trim().match(/^(.+):(\d+)(?:-(\d+))?$/)
    if (!match) return null
    return { path: match[1].trim(), line: match[2], endLine: match[3] }
}

function sourceRefUrl(path: string, line: string, base: string, sourceCitation = false): string {
    const params = new URLSearchParams({ path, line })
    if (sourceCitation) params.set('sourceCitation', '1')
    return `${base}?${params.toString()}`
}

function filePathFromHref(href: string | undefined): string | null {
    if (!href) return null
    try {
        const url = new URL(href, 'http://codescalpel.local')
        return url.searchParams.get('path')
    } catch {
        return null
    }
}

function lineFromHref(href: string | undefined): number | undefined {
    if (!href) return undefined
    try {
        const url = new URL(href, 'http://codescalpel.local')
        const raw = url.searchParams.get('line')
        const line = raw ? Number(raw) : NaN
        return Number.isFinite(line) && line > 0 ? line : undefined
    } catch {
        return undefined
    }
}

function refUrl(matched: string, base: string): string {
    const colon = matched.lastIndexOf(':')
    const path = matched.slice(0, colon)
    const line = matched.slice(colon + 1).split('-')[0]
    return sourceRefUrl(path, line, base)
}

function refLink(matched: string, base: string, child: MdastNode): MdastNode {
    return {
        type: 'link',
        url: refUrl(matched, base),
        title: null,
        data: { hProperties: { className: ['code-ref'], 'data-file-ref': matched.slice(0, matched.lastIndexOf(':')) } },
        children: [child],
    }
}

function sourceCitationLabel(location: { path: string; line: string; endLine?: string }) {
    const leaf = location.path.split('/').filter(Boolean).pop() || location.path
    return `${leaf}:${location.line}${location.endLine ? `-${location.endLine}` : ''}`
}

function sourceCitationNode(raw: string, base: string): MdastNode {
    const location = sourceLocation(raw)
    if (!location) return textNode(`[[source:${raw}]]`)
    const fullRef = `${location.path}:${location.line}${location.endLine ? `-${location.endLine}` : ''}`
    return {
        type: 'link',
        url: sourceRefUrl(location.path, location.line, base, true),
        title: fullRef,
        data: {
            hProperties: {
                className: ['source-citation'],
                'data-source-citation': 'true',
                'data-file-ref': location.path,
            },
        },
        children: [textNode(sourceCitationLabel(location))],
    }
}

function splitSourceCitations(value: string, base: string): MdastNode[] {
    const nodes: MdastNode[] = []
    let lastIndex = 0
    SOURCE_CITATION_TOKEN.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = SOURCE_CITATION_TOKEN.exec(value)) !== null) {
        const token = match[0]
        const start = match.index ?? 0
        if (start > lastIndex) nodes.push(textNode(value.slice(lastIndex, start)))
        nodes.push(sourceCitationNode(match[1], base))
        lastIndex = start + token.length
    }
    if (lastIndex === 0) return [textNode(value)]
    if (lastIndex < value.length) nodes.push(textNode(value.slice(lastIndex)))
    return nodes
}

function transformSourceCitations(node: MdastNode, base: string): void {
    if (!node.children || SKIP_INLINE_TRANSFORM.has(node.type)) return
    const next: MdastNode[] = []
    let changed = false
    for (const child of node.children) {
        if (child.type === 'text' && child.value) {
            const repl = splitSourceCitations(child.value, base)
            next.push(...repl)
            changed ||= repl.length !== 1 || repl[0].value !== child.value
        } else {
            transformSourceCitations(child, base)
            next.push(child)
        }
    }
    if (changed) node.children = next
}

function fileRefNode(matched: string, base: string): MdastNode {
    return refLink(matched, base, textNode(matched))
}

function splitFileRefs(value: string, base: string): MdastNode[] {
    const nodes: MdastNode[] = []
    let lastIndex = 0
    FILE_REF_TOKEN.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = FILE_REF_TOKEN.exec(value)) !== null) {
        const token = match[0]
        const start = match.index ?? 0
        if (start > lastIndex) nodes.push(textNode(value.slice(lastIndex, start)))
        nodes.push(fileRefNode(token, base))
        lastIndex = start + token.length
    }
    if (lastIndex === 0) return [textNode(value)]
    if (lastIndex < value.length) nodes.push(textNode(value.slice(lastIndex)))
    return nodes
}

function transformFileRefs(node: MdastNode, base: string): void {
    if (!node.children || SKIP_INLINE_TRANSFORM.has(node.type)) return
    const next: MdastNode[] = []
    let changed = false
    for (const child of node.children) {
        if (child.type === 'text' && child.value) {
            const repl = splitFileRefs(child.value, base)
            next.push(...repl)
            changed ||= repl.length !== 1
        } else if (child.type === 'inlineCode' && child.value && FILE_REF_FULL.test(child.value)) {
            // 内联代码 `pkg/x.go:NN` 整段是 file:line → 包成链接（保留 code 样式）。
            // fenced code block（type 'code'）走下面 else → 被 SKIP 跳过，不动块内代码。
            next.push(refLink(child.value, base, child))
            changed = true
        } else {
            transformFileRefs(child, base)
            next.push(child)
        }
    }
    if (changed) node.children = next
}
/** 从 code 元素的 className 解析出 fenced block 语言（小写）。 */
function getLanguage(className: unknown): string | null {
    if (typeof className !== 'string') return null
    const m = /language-([\w-]+)/.exec(className)
    return m ? m[1].toLowerCase() : null
}

function normalizePrismLanguage(language: string | null) {
    const normalized = (language || 'text').replace(/^language-/, '').replace(/^\./, '').toLowerCase()
    const aliased = PRISM_LANGUAGE_ALIASES[normalized] || normalized
    return Prism.languages[aliased] ? aliased : 'text'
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
        const props = node.props as { alt?: string; children?: ReactNode }
        if (node.type === 'img') {
            return props.alt || ''
        }
        if (!props.children && props.alt) return props.alt
        return extractText(props.children)
    }
    return ''
}

function SyntaxHighlightedCodeBlock({
    source,
    language,
    preProps,
}: {
    source: string
    language: string | null
    preProps: ComponentPropsWithoutRef<'pre'>
}) {
    const resolvedLanguage = normalizePrismLanguage(language)
    const { className: preClassName, style: preStyle, ...rest } = preProps

    return (
        <Highlight code={source} language={resolvedLanguage} theme={themes.github}>
            {({ className, style, tokens, getLineProps, getTokenProps }) => {
                const highlightStyle = { ...style }
                delete highlightStyle.background
                delete highlightStyle.backgroundColor
                delete highlightStyle.color
                return (
                    <pre
                        {...rest}
                        className={cn('markdown-code-block', className, preClassName)}
                        style={{ ...highlightStyle, ...preStyle }}
                        data-language={resolvedLanguage}
                    >
                        <code className={cn('markdown-code-lines', `language-${resolvedLanguage}`)}>
                            {tokens.map((line, lineIndex) => (
                                <span key={lineIndex} {...getLineProps({ line, className: 'markdown-code-line' })}>
                                    {line.length > 0
                                        ? line.map((token, tokenIndex) => (
                                            <span key={tokenIndex} {...getTokenProps({ token })} />
                                        ))
                                        : ' '}
                                </span>
                            ))}
                        </code>
                    </pre>
                )
            }}
        </Highlight>
    )
}

/**
 * 自定义 pre 组件。
 *
 * ReactMarkdown 会把 fenced code block 渲染成 <pre><code class="language-xxx">…</code></pre>。
 * 图表需要渲染成 <svg> 等块级元素，不能合法地嵌在 <pre> 里，因此在 pre 这一层拦截：
 *  - 子节点是图表语言的 code → 直接返回图组件（不包 <pre>）
 *  - 否则 → 正常渲染 <pre>
 */
function Pre(props: ComponentPropsWithoutRef<'pre'> & { renderDiagrams?: boolean; diagramDebounceMs?: number }) {
    const { children, renderDiagrams = true, diagramDebounceMs = 0, ...rest } = props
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
                // markdown-diagram-block：稳定锚点类名，供 profile 右栏「图索引」按 DOM 顺序
                // querySelectorAll 定位并滚动跳转（task 202606220232 FE2）。纯附加，不影响渲染。
                return (
                    <div className="my-4 markdown-diagram-block" data-diagram-engine={engine}>
                        <GraphRenderer engine={engine} source={source} errorMode="summary" debounceMs={diagramDebounceMs} />
                    </div>
                )
            }
        }
    }

    if (isValidElement(child)) {
        const childProps = child.props as { className?: string; children?: ReactNode }
        const lang = getLanguage(childProps.className)
        const source = extractText(childProps.children).replace(/\n$/, '')
        return <SyntaxHighlightedCodeBlock source={source} language={lang} preProps={rest} />
    }

    // 普通代码块兜底：没有 code child 时按纯文本高亮。
    return <SyntaxHighlightedCodeBlock source={extractText(children).replace(/\n$/, '')} language="text" preProps={rest} />
}

export interface MarkdownViewProps {
    /** 待渲染的 markdown 源文本。 */
    markdown: string
    /** 外层容器类名，通常传 prose typography 样式。 */
    className?: string
    /** 渲染主题。默认使用 HuggingFace-aligned markdown shell. */
    theme?: MarkdownTheme
    /** 小容器内使用的紧凑排版，例如聊天气泡、侧栏和解释面板。 */
    compact?: boolean
    /** 长文阅读区是否填满宿主宽度；默认保留舒适行宽。 */
    fullWidth?: boolean
    /** 正文偏好：默认 / 衬线 / 等宽。 */
    typography?: MarkdownTypography
    /** 正文偏好：紧凑 / 默认 / 舒展。 */
    lineSpacing?: MarkdownLineSpacing
    /** 正文偏好：小字号。 */
    smallText?: boolean
    /** 是否为 h1-h6 生成稳定 anchor id。默认关闭，避免影响既有 markdown 场景。 */
    headingAnchors?: boolean
    /** heading anchor id 前缀，用于同页多份 markdown 时避免 id 冲突。 */
    headingIdPrefix?: string
    /** 预览模式禁用图表组件渲染，用于卡片列表等小尺寸高密度场景。 */
    preview?: boolean
    /** 图表渲染防抖；只读 markdown 默认即时渲染，编辑器可显式传入防抖值。 */
    diagramDebounceMs?: number
    /** 外层容器 inline style；用于注入 CSS variables 如 padding。 */
    bodyStyle?: CSSProperties
    /** 设置后，正文中的 `path/file.ext:line` 会 linkify 成 `${fileLinkBase}?path=&line=` 内链（切片5 深链）。 */
    fileLinkBase?: string
    /** 设置后，正文中的源码引用点击由宿主接管，例如 profile 页打开源码浮窗而不是跳转文件模块。 */
    onFileReferenceClick?: (ref: { path: string; line?: number }, event: ReactMouseEvent<HTMLAnchorElement>) => void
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

function safeImageSrc(src: string | undefined) {
    const trimmed = (src ?? '').trim()
    if (!trimmed) return ''
    const lower = trimmed.toLowerCase()
    if (lower.startsWith('javascript:') || lower.startsWith('vbscript:')) return ''
    return trimmed
}

function MarkdownImage(props: ComponentPropsWithoutRef<'img'> & { node?: unknown }) {
    const { node: _node, src, alt, className, style, ...rest } = props
    const safeSrc = safeImageSrc(src)
    if (!safeSrc) return null
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            {...rest}
            src={safeSrc}
            alt={alt ?? ''}
            loading={props.loading ?? 'lazy'}
            decoding={props.decoding ?? 'async'}
            className={['markdown-image', className].filter(Boolean).join(' ')}
            style={{ maxWidth: '100%', height: 'auto', ...style }}
        />
    )
}

function sourceCitationClassName(className?: string) {
    return cn(
        'not-prose ml-1 inline-flex max-w-full items-center rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 align-baseline font-mono text-[11px] leading-none text-gray-600 no-underline hover:border-gray-300 hover:bg-gray-100 hover:text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:border-gray-500 dark:hover:bg-gray-800',
        className,
    )
}

export function MarkdownView({
    markdown,
    className,
    theme = 'hf',
    compact = false,
    fullWidth = false,
    typography = 'default',
    lineSpacing = 'normal',
    smallText = false,
    headingAnchors = false,
    headingIdPrefix = '',
    preview = false,
    diagramDebounceMs = 0,
    bodyStyle,
    fileLinkBase,
    onFileReferenceClick,
}: MarkdownViewProps) {
    const headingCounts: Record<string, number> = {}

    const remarkPlugins = useMemo(
        () => {
            const plugins: PluggableList = [remarkGfm, remarkMath]
            if (fileLinkBase) {
                plugins.push(() => (tree: MdastNode) => transformSourceCitations(tree, fileLinkBase))
            }
            if (theme === 'hf') {
                plugins.push(remarkObsidianMarkdown)
            }
            if (fileLinkBase) {
                plugins.push(() => (tree: MdastNode) => transformFileRefs(tree, fileLinkBase))
            }
            return plugins
        },
        [theme, fileLinkBase]
    )
    const components = {
        pre: (props: ComponentPropsWithoutRef<'pre'>) => <Pre {...props} renderDiagrams={!preview} diagramDebounceMs={diagramDebounceMs} />,
        img: MarkdownImage,
        // 内链（/ 开头，如切片5 的 file:line 深链）默认走 next/link；宿主可接管源码引用点击。
        a: ({ href, children, node: _node, className, onClick, ...rest }: ComponentPropsWithoutRef<'a'> & { node?: unknown; 'data-source-citation'?: string; 'data-file-ref'?: string }) => {
            const isSourceCitation = rest['data-source-citation'] === 'true'
            const linkClassName = isSourceCitation ? sourceCitationClassName(className) : className
            const filePath = typeof rest['data-file-ref'] === 'string' ? rest['data-file-ref'] : filePathFromHref(href)
            const handleClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
                onClick?.(event)
                if (event.defaultPrevented || !filePath || !onFileReferenceClick) return
                event.preventDefault()
                onFileReferenceClick({ path: filePath, line: lineFromHref(href) }, event)
            }
            return href && href.startsWith('/')
                ? <Link href={href} className={linkClassName} onClick={handleClick} {...rest}>{children}</Link>
                : <a href={href} className={linkClassName} onClick={handleClick} {...rest}>{children}</a>
        },
        ...(headingAnchors ? {
            h1: (props: ComponentPropsWithoutRef<'h1'>) => renderHeading('h1', props, headingCounts, headingIdPrefix),
            h2: (props: ComponentPropsWithoutRef<'h2'>) => renderHeading('h2', props, headingCounts, headingIdPrefix),
            h3: (props: ComponentPropsWithoutRef<'h3'>) => renderHeading('h3', props, headingCounts, headingIdPrefix),
            h4: (props: ComponentPropsWithoutRef<'h4'>) => renderHeading('h4', props, headingCounts, headingIdPrefix),
            h5: (props: ComponentPropsWithoutRef<'h5'>) => renderHeading('h5', props, headingCounts, headingIdPrefix),
            h6: (props: ComponentPropsWithoutRef<'h6'>) => renderHeading('h6', props, headingCounts, headingIdPrefix),
        } : {}),
    }

    if (theme === 'hf') {
        return (
            <div
                className={markdownSurfaceClassName({
                    compact,
                    fullWidth,
                    typography,
                    lineSpacing,
                    smallText,
                    className,
                })}
                style={bodyStyle}
            >
                <div className="markdown-reading-view">
                    <div className="markdown-preview-view markdown-rendered">
                        <ReactMarkdown rehypePlugins={[rehypeKatex]} remarkPlugins={remarkPlugins} components={components}>
                            {markdown}
                        </ReactMarkdown>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className={className} style={bodyStyle}>
            <ReactMarkdown rehypePlugins={[rehypeKatex]} remarkPlugins={remarkPlugins} components={components}>
                {markdown}
            </ReactMarkdown>
        </div>
    )
}
