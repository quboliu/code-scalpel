type MermaidLike = {
    parse: (source: string) => Promise<unknown> | unknown
    render: (id: string, source: string) => Promise<{ svg: string }> | { svg: string }
}

const ERROR_SVG_PATTERNS = [
    /Syntax error in text/i,
    /mermaid version\s+\d+(?:\.\d+)*/i,
    /aria-roledescription=["']error["']/i,
]

export function isMermaidErrorSvg(svg: string): boolean {
    return ERROR_SVG_PATTERNS.some((pattern) => pattern.test(svg))
}

export function assertRenderableMermaidSvg(svg: string): string {
    if (isMermaidErrorSvg(svg)) {
        throw new Error('Mermaid render failed')
    }
    return svg
}

export async function renderMermaidSafely(mermaid: MermaidLike, id: string, source: string): Promise<string> {
    await mermaid.parse(source)
    const { svg } = await mermaid.render(id, source)
    return assertRenderableMermaidSvg(svg)
}
