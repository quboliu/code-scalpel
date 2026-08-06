'use client'

import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react'
import { PlateElement, PlateLeaf, useEditorRef } from '@udecode/plate-core/react'
import { GraphRenderer, type GraphEngine } from '@/components/graph-renderer'
import { createHeadingId } from '@/components/doc-collection/markdown-headings'

export const SPACE_HEADING_PREFIX = 'space-h-'

// Plate 的 PlateElement/PlateLeaf 都是 React.forwardRef 组件。包装层若
// 不用 forwardRef 中转 ref，React 18 会在浏览器控制台刷
// "Function components cannot be given refs" 警告，并让 Slate-react 的
// 选区/光标/拖拽逻辑失去精确 DOM 引用，是 agy 终评第 4 题确认的阻塞项。
function withProps<TProps extends Record<string, unknown>>(Component: any, props: TProps) {
    const Wrapped = forwardRef<unknown, any>((childrenProps, ref) => (
        <Component ref={ref} {...childrenProps} {...props} />
    ))
    Wrapped.displayName = 'WithProps'
    return Wrapped
}

const GRAPH_ENGINES: Record<string, GraphEngine> = {
    mermaid: 'mermaid',
    graphviz: 'graphviz',
    dot: 'graphviz',
    d2: 'd2',
}

const HEADING_TYPES = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])

type HeadingTag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'

// PlateElement 的 `as` prop 类型 d.ts 里被限定为 `"div"`，但运行时支持任意
// HTML 标签字符串 —— 本仓库其他地方（withProps(PlateElement, { as: 'h1' })）
// 也是 cast 成 any 后传非 div 的 tag。这里复用同一个 escape hatch。
const PlateElementAsAny = PlateElement as any

function getSlateText(node: unknown): string {
    if (!node || typeof node !== 'object') return ''
    const text = (node as { text?: unknown }).text
    if (typeof text === 'string') return text
    const children = (node as { children?: unknown }).children
    if (!Array.isArray(children)) return ''
    return children.map(getSlateText).join('')
}

function buildHeadingIdMap(nodes: unknown, prefix: string): WeakMap<object, string> {
    const map = new WeakMap<object, string>()
    const counts: Record<string, number> = {}

    const visit = (node: unknown) => {
        if (!node || typeof node !== 'object') return
        const element = node as { type?: unknown; children?: unknown }

        if (typeof element.type === 'string' && HEADING_TYPES.has(element.type)) {
            map.set(element, createHeadingId(getSlateText(element), counts, prefix))
            return
        }

        if (Array.isArray(element.children)) {
            element.children.forEach(visit)
        }
    }

    if (Array.isArray(nodes)) {
        nodes.forEach(visit)
    }

    return map
}

function makeHeadingComponent(tag: HeadingTag) {
    return forwardRef<HTMLElement, any>(function HeadingElement(props, ref) {
        const editor = useEditorRef()
        const elementText = getSlateText(props.element)
        const headingIds = useMemo(
            () => buildHeadingIdMap(editor.children, SPACE_HEADING_PREFIX),
            [editor.children, elementText],
        )
        const id = headingIds.get(props.element as object) ?? createHeadingId(elementText, {}, SPACE_HEADING_PREFIX)

        const innerRef = useRef<HTMLElement | null>(null)

        // PlateElement 内部用 useNodeAttributes(...) 取属性并 spread 到 Tag 上，
        // 它有意只透传 Slate 渲染所需的 data-* 属性，会丢掉 props 里的 id /
        // 自定义 DOM 属性（见 @udecode/plate-core 源码 PlateElement 实现）。
        // 直接 <PlateElement id={...}> 是没用的 —— DOM 不会拿到 id。
        // 这里用 useLayoutEffect 在每次 commit 后把 id 写到底层节点上，
        // 同步发生在浏览器 paint 之前，所以用户点击 outline 触发
        // getElementById 时 DOM 必然已经带上 id。
        useLayoutEffect(() => {
            if (innerRef.current && innerRef.current.id !== id) {
                innerRef.current.id = id
            }
        })

        useImperativeHandle(ref, () => innerRef.current as HTMLElement)

        return <PlateElementAsAny ref={innerRef} {...props} as={tag} />
    })
}

function getCodeBlockSource(children: unknown): string {
    if (!Array.isArray(children)) return ''
    const lines: string[] = []
    for (const row of children as Array<{ children?: Array<{ text?: string }> }>) {
        if (row && Array.isArray(row.children)) {
            lines.push((row.children[0]?.text ?? '').toString())
        }
    }
    return lines.join('\n')
}

/**
 * code_block 必须自定义，原因：
 * 1) Markdown preview CSS 需要 `<pre><code>` 结构（`.markdown-preview-view pre code`），
 *    Plate 默认是 `<pre><span code_line>`，不命中。我们多包一层 `<code>`。
 * 2) Live 模式下 mermaid/d2/graphviz fence 需要分流到 GraphRenderer。
 * 3) Slate 要求 element 渲染中必须保留 `props.children` 才能定位光标，
 *    分流分支需要把原始 children 以 `display:none` 形式挂在子树里，
 *    否则光标移入会抛 "Cannot find a DOM node for Slate node" 并崩溃。
 */
function CodeBlockElement(props: any) {
    const element = props.element as { lang?: string; children?: unknown }
    const lang = element.lang?.toLowerCase()

    if (lang && GRAPH_ENGINES[lang]) {
        const source = getCodeBlockSource(element.children)
        const engine = GRAPH_ENGINES[lang]
        return (
            <PlateElement {...props} as="pre">
                <code
                    contentEditable={false}
                    className={`language-${lang}`}
                    suppressContentEditableWarning
                >
                    <GraphRenderer engine={engine} source={source} errorMode="summary" />
                </code>
                <span style={{ display: 'none' }}>{props.children}</span>
            </PlateElement>
        )
    }

    return (
        <PlateElement {...props} as="pre">
            <code className={lang ? `language-${lang}` : undefined}>
                {props.children}
            </code>
        </PlateElement>
    )
}

export const MARKDOWN_COMPONENTS = {
    // —— elements（按 plate 注册 key 一一对应）——
    p:          withProps(PlateElement, { as: 'p' }),
    h1:         makeHeadingComponent('h1'),
    h2:         makeHeadingComponent('h2'),
    h3:         makeHeadingComponent('h3'),
    h4:         makeHeadingComponent('h4'),
    h5:         makeHeadingComponent('h5'),
    h6:         makeHeadingComponent('h6'),
    blockquote: withProps(PlateElement, { as: 'blockquote' }),
    hr:         withProps(PlateElement, { as: 'hr' }),
    a:          withProps(PlateElement, { as: 'a' }),
    table:      withProps(PlateElement, { as: 'table' }),
    tr:         withProps(PlateElement, { as: 'tr' }),
    td:         withProps(PlateElement, { as: 'td' }),
    th:         withProps(PlateElement, { as: 'th' }),
    ul:         withProps(PlateElement, { as: 'ul' }),
    ol:         withProps(PlateElement, { as: 'ol' }),
    li:         withProps(PlateElement, { as: 'li' }),
    // lic 是 plate-list 内部 li 内容容器，保留 div 即可（Markdown CSS 没有 lic 专属规则）
    // code_block + code_line：代码块自定义；code_line 包一层 <span> 以接近 read 模式语义
    code_block: CodeBlockElement,
    code_line:  withProps(PlateElement, { as: 'span' }),

    // —— marks ——
    bold:          withProps(PlateLeaf, { as: 'strong' }),
    italic:        withProps(PlateLeaf, { as: 'em' }),
    code:          withProps(PlateLeaf, { as: 'code' }),
    underline:     withProps(PlateLeaf, { as: 'u' }),
    strikethrough: withProps(PlateLeaf, { as: 'del' }),
    subscript:     withProps(PlateLeaf, { as: 'sub' }),
    superscript:   withProps(PlateLeaf, { as: 'sup' }),
    // code_syntax 是 prism 高亮 leaf，保留 span（Markdown CSS 不针对该 leaf，prism 类名仍生效）
}
