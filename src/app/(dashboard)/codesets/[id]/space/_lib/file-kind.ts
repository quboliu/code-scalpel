export const spaceKindDisplay: Record<string, string> = {
    markdown: 'Markdown',
    csv: 'CSV',
    graphviz: 'Graphviz',
    drawio: 'Draw.io',
    excalidraw: 'Excalidraw',
    d2: 'D2',
    image: 'Image',
    svg: 'SVG',
    unknown: 'Unknown',
};

export const spaceFileKinds = [
    'markdown',
    'csv',
    'graphviz',
    'drawio',
    'excalidraw',
    'd2',
    'image',
    'svg',
    'unknown',
] as const

export type SpaceFileKind = (typeof spaceFileKinds)[number]

export const editableTextKinds: SpaceFileKind[] = ['markdown', 'csv', 'drawio', 'excalidraw', 'd2'] as const

export const canvasKinds: SpaceDiagramKind[] = ['drawio', 'excalidraw']

export const imageKinds = ['image', 'svg'] as const

export const canRenderWithCanvas = ['drawio', 'excalidraw'] as const;

// task 202605241200-space-ux-polish: graphviz joins the diagram family —
// SpaceEditorHost now routes it through DiagramEditor with a rendered
// canvas (was a raw CodeEditorPanel before).
export const spaceDiagramKinds = ['drawio', 'excalidraw', 'd2', 'graphviz'] as const

export type SpaceDiagramKind = typeof spaceDiagramKinds[number]

export function isSpaceDiagramKind(kind: SpaceFileKind): kind is SpaceDiagramKind {
    return (spaceDiagramKinds as readonly string[]).includes(kind)
}

export { spaceDiagramKinds as SPACE_DIAGRAM_KINDS }
