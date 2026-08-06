import { sanitizeSvg } from '@/lib/studio/sanitizeSvg'

export type MermaidTheme = 'light' | 'dark'

export type MermaidRenderResult =
    | { ok: true; svg: string }
    | { ok: false; error: string }

type MermaidApi = {
    initialize: (config: {
        startOnLoad: false
        securityLevel: 'strict'
        suppressErrorRendering: true
        theme: 'default' | 'dark'
        fontFamily: 'inherit'
        htmlLabels: false
        flowchart: { htmlLabels: false }
    }) => void
    render: (
        id: string,
        source: string,
        container?: Element,
    ) => Promise<{ svg: string }> | { svg: string }
    parse: (source: string) => Promise<unknown> | unknown
}

let mermaidReady: Promise<MermaidApi> | null = null
let initializedTheme: MermaidTheme | null = null
let renderSeq = 0
let queue: Promise<void> = Promise.resolve()

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const next = queue.then(operation, operation)
    queue = next.then(
        () => undefined,
        () => undefined,
    )
    return next
}

async function getMermaid(): Promise<MermaidApi> {
    if (!mermaidReady) {
        mermaidReady = import('mermaid').then((mod) => mod.default as MermaidApi)
    }
    return mermaidReady
}

function toMermaidTheme(theme: MermaidTheme): 'default' | 'dark' {
    return theme === 'dark' ? 'dark' : 'default'
}

function ensureInitialized(mermaid: MermaidApi, theme: MermaidTheme) {
    if (initializedTheme === theme) return

    mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        suppressErrorRendering: true,
        theme: toMermaidTheme(theme),
        fontFamily: 'inherit',
        // 标签必须走原生 svg <text>：默认 htmlLabels 会把全部标签文本放进
        // <foreignObject> 的 HTML 子树，而下游 sanitizeSvg（DOMPurify）对
        // foreignObject 是硬防剥除——结果就是「只剩框线的无字图」（ST 用例
        // B-UI-1 抓获的线上真缺陷）。原生 text 标签被最严 SVG profile 天然保留。
        htmlLabels: false,
        flowchart: { htmlLabels: false },
    })
    initializedTheme = theme
}

function createHost(renderId: string): HTMLDivElement {
    if (typeof document === 'undefined' || !document.body) {
        throw new Error('Mermaid render requires a browser document')
    }

    const host = document.createElement('div')
    host.setAttribute('data-cs-mermaid-host', renderId)
    Object.assign(host.style, {
        position: 'fixed',
        left: '-99999px',
        top: '0',
        width: '0',
        height: '0',
        overflow: 'hidden',
    })
    document.body.appendChild(host)
    return host
}

function removeElementById(id: string) {
    if (typeof document === 'undefined') return
    document.getElementById(id)?.remove()
}

function isKnownMermaidBodyResidue(element: Element): boolean {
    const id = element.id
    if (/^(?:d|i)?cs-mmd-\d+$/.test(id)) return true
    if (element.tagName.toLowerCase() === 'svg' && element.getAttribute('aria-roledescription') === 'error') {
        return true
    }
    return false
}

function collectMermaidBodyOrphans(): Element[] {
    if (typeof document === 'undefined' || !document.body) return []
    return Array.from(document.body.children).filter(isKnownMermaidBodyResidue)
}

function cleanupMermaidDom(renderId: string, host: HTMLDivElement | null) {
    host?.remove()
    removeElementById(`d${renderId}`)
    removeElementById(`i${renderId}`)
    removeElementById(renderId)
    collectMermaidBodyOrphans().forEach((element) => element.remove())
}

function warnOnMermaidBodyOrphans() {
    if (process.env.NODE_ENV === 'production') return

    const orphans = collectMermaidBodyOrphans()
    if (orphans.length === 0) return

    console.warn(
        '[mermaid/render] Mermaid left body-level temporary nodes after cleanup.',
        orphans.map((element) => element.id || element.tagName.toLowerCase()),
    )
}

function normalizeError(error: unknown): string {
    if (error instanceof Error && error.message.trim()) return error.message
    if (typeof error === 'string' && error.trim()) return error
    return 'Mermaid render failed'
}

async function renderMermaidNow(source: string, theme: MermaidTheme): Promise<MermaidRenderResult> {
    const renderId = `cs-mmd-${++renderSeq}`
    let host: HTMLDivElement | null = null

    try {
        const mermaid = await getMermaid()
        ensureInitialized(mermaid, theme)
        host = createHost(renderId)
        const { svg } = await mermaid.render(renderId, source, host)
        return { ok: true, svg: sanitizeSvg(svg) }
    } catch (error: unknown) {
        return { ok: false, error: normalizeError(error) }
    } finally {
        cleanupMermaidDom(renderId, host)
        warnOnMermaidBodyOrphans()
    }
}

export async function renderMermaid(
    source: string,
    opts: { theme?: MermaidTheme } = {},
): Promise<MermaidRenderResult> {
    const theme = opts.theme ?? 'light'
    return enqueue(() => renderMermaidNow(source, theme))
}

export async function validateMermaid(source: string): Promise<{ ok: boolean; error?: string }> {
    return enqueue(async () => {
        try {
            const mermaid = await getMermaid()
            ensureInitialized(mermaid, 'light')
            await mermaid.parse(source)
            return { ok: true }
        } catch (error: unknown) {
            return { ok: false, error: normalizeError(error) }
        }
    })
}

export function __resetMermaidRendererForTests() {
    mermaidReady = null
    initializedTheme = null
    renderSeq = 0
    queue = Promise.resolve()
}
