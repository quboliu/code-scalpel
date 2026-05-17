import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types'

/**
 * Reverse-convert Excalidraw elements to Mermaid flowchart syntax.
 *
 * This is inherently lossy — Excalidraw is a freeform canvas while Mermaid is
 * a structured DSL. We handle the common cases:
 *   - rectangle / diamond / ellipse → Mermaid node shapes
 *   - text bound to a container → node label
 *   - arrow with start/end bindings → Mermaid edge
 *   - arrow with bound text → edge label
 *
 * Unsupported elements (freehand, images, frames) are silently skipped.
 */

interface NodeInfo {
    id: string
    label: string
    shape: 'rect' | 'diamond' | 'ellipse' | 'round'
}

interface EdgeInfo {
    from: string
    to: string
    label: string
}

/**
 * Sanitize a label for Mermaid: escape quotes and trim whitespace.
 */
function sanitizeLabel(text: string): string {
    return text.replace(/\n/g, '<br/>').replace(/"/g, "'").trim()
}

/**
 * Generate a short deterministic node ID from an Excalidraw element ID.
 * Mermaid IDs must be alphanumeric, so we create a mapping.
 */
function makeNodeId(index: number): string {
    // A, B, C, ..., Z, AA, AB, ...
    let result = ''
    let n = index
    do {
        result = String.fromCharCode(65 + (n % 26)) + result
        n = Math.floor(n / 26) - 1
    } while (n >= 0)
    return result
}

/**
 * Map an Excalidraw element type to a Mermaid node shape wrapper.
 */
function wrapNodeShape(id: string, label: string, shape: NodeInfo['shape']): string {
    const safe = sanitizeLabel(label) || id
    switch (shape) {
        case 'diamond':
            return `${id}{${safe}}`
        case 'ellipse':
            return `${id}((${safe}))`
        case 'round':
            return `${id}(${safe})`
        case 'rect':
        default:
            return `${id}[${safe}]`
    }
}

/**
 * Determine the Mermaid arrow syntax based on element properties.
 */
function getArrowSyntax(el: Record<string, any>): string {
    const strokeStyle = el.strokeStyle as string | undefined
    if (strokeStyle === 'dotted') return '-.->'
    if (strokeStyle === 'dashed') return '-.->'
    return '-->'
}

export function excalidrawToMermaid(elements: readonly ExcalidrawElement[]): string {
    const elMap = new Map<string, Record<string, any>>()
    for (const el of elements) {
        elMap.set(el.id, el as Record<string, any>)
    }

    // 1. Identify container nodes (rectangle, diamond, ellipse) and their text labels
    const containerTypes = new Set(['rectangle', 'diamond', 'ellipse'])
    const textElements: Record<string, any>[] = []
    const containerElements: Record<string, any>[] = []
    const arrowElements: Record<string, any>[] = []

    for (const el of elements) {
        const e = el as Record<string, any>
        if (e.isDeleted) continue

        if (e.type === 'text') {
            textElements.push(e)
        } else if (containerTypes.has(e.type as string)) {
            containerElements.push(e)
        } else if (e.type === 'arrow' || e.type === 'line') {
            arrowElements.push(e)
        }
    }

    // 2. Build text → container mapping (text elements with containerId)
    const containerTextMap = new Map<string, string>()
    const standaloneTexts: Record<string, any>[] = []

    for (const t of textElements) {
        if (t.containerId && elMap.has(t.containerId)) {
            containerTextMap.set(t.containerId, t.text || t.originalText || '')
        } else {
            standaloneTexts.push(t)
        }
    }

    // 3. Build node list with Mermaid IDs
    const excalidrawIdToMermaidId = new Map<string, string>()
    const nodes: NodeInfo[] = []
    let nodeIndex = 0

    for (const c of containerElements) {
        const mermaidId = makeNodeId(nodeIndex++)
        excalidrawIdToMermaidId.set(c.id, mermaidId)

        let shape: NodeInfo['shape'] = 'rect'
        if (c.type === 'diamond') shape = 'diamond'
        else if (c.type === 'ellipse') shape = 'ellipse'
        else if (c.roundness) shape = 'round'

        const label = containerTextMap.get(c.id) || ''
        nodes.push({ id: mermaidId, label, shape })
    }

    // Standalone text elements become rectangular nodes
    for (const t of standaloneTexts) {
        const mermaidId = makeNodeId(nodeIndex++)
        excalidrawIdToMermaidId.set(t.id, mermaidId)
        nodes.push({
            id: mermaidId,
            label: t.text || t.originalText || '',
            shape: 'rect',
        })
    }

    // 4. Build edge list from arrows
    const edges: EdgeInfo[] = []
    const arrowTextMap = new Map<string, string>()

    // Find text labels bound to arrows
    for (const t of textElements) {
        if (t.containerId && !containerTypes.has(elMap.get(t.containerId)?.type)) {
            arrowTextMap.set(t.containerId, t.text || t.originalText || '')
        }
    }

    for (const a of arrowElements) {
        const startBinding = a.startBinding as { elementId: string } | null
        const endBinding = a.endBinding as { elementId: string } | null

        if (!startBinding || !endBinding) continue

        const fromId = excalidrawIdToMermaidId.get(startBinding.elementId)
        const toId = excalidrawIdToMermaidId.get(endBinding.elementId)

        if (!fromId || !toId) continue

        const label = arrowTextMap.get(a.id) || ''
        edges.push({ from: fromId, to: toId, label })
    }

    // 5. Generate Mermaid code
    const lines: string[] = ['graph TD']

    // Node definitions
    for (const node of nodes) {
        lines.push(`    ${wrapNodeShape(node.id, node.label, node.shape)}`)
    }

    // Edge definitions
    for (const edge of edges) {
        if (edge.label) {
            lines.push(`    ${edge.from} -->|${sanitizeLabel(edge.label)}| ${edge.to}`)
        } else {
            lines.push(`    ${edge.from} --> ${edge.to}`)
        }
    }

    // If we have no nodes or edges, return empty
    if (nodes.length === 0 && edges.length === 0) {
        return 'graph TD\n    A[Empty diagram]'
    }

    return lines.join('\n')
}

/**
 * Check if a set of elements can be meaningfully converted to Mermaid.
 * Returns false for freehand-only or image-only canvases.
 */
export function canConvertToMermaid(elements: readonly ExcalidrawElement[]): boolean {
    const supportedTypes = new Set(['rectangle', 'diamond', 'ellipse', 'text', 'arrow', 'line'])
    return elements.some(
        (el) => !el.isDeleted && supportedTypes.has(el.type),
    )
}
