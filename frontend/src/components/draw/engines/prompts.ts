/**
 * 各引擎的 LLM 提示词与后处理。纯数据 + 纯函数，无浏览器依赖。
 * client adapter (mermaid.ts / excalidraw.ts) 和 server route (/api/draw/chat) 共用。
 */

import type { EngineId } from '@/components/draw/engines/types'

export interface EnginePromptPack {
    systemPrompt: string
    modifyPromptTemplate: string
    /** LLM 输出 → 干净 source（去 fence 等） */
    postprocess: (raw: string) => string
    supportedDiagramTypes: string[]
}

function stripCodeFence(lang: string): (raw: string) => string {
    const re = new RegExp(`^\`\`\`(?:${lang})?\\s*\\n([\\s\\S]*?)\\n\`\`\`\\s*$`, 'm')
    return (raw: string) => {
        const m = raw.match(re)
        return m ? m[1].trim() : raw.trim()
    }
}

const MERMAID: EnginePromptPack = {
    systemPrompt: `You are a Mermaid diagram expert. Output ONLY valid Mermaid syntax inside a single \`\`\`mermaid\`\`\` code fence. Choose the right diagram type (flowchart, sequenceDiagram, classDiagram, erDiagram, stateDiagram-v2, gantt, mindmap, journey) for the user's intent. Keep node ids short and meaningful. Use Chinese labels when the user writes in Chinese.`,
    modifyPromptTemplate: `You are modifying an existing Mermaid diagram.

USER WANTS:
{userIntent}

CURRENT MERMAID CODE:
\`\`\`mermaid
{currentSource}
\`\`\`

INSTRUCTIONS:
- Output the ENTIRE updated Mermaid code, not a diff
- Modify ONLY what the user asked for; keep everything else identical (node ids, styling, ordering)
- Preserve the user's edits visible in the current code
- Output ONLY the Mermaid code block, no explanation`,
    postprocess: stripCodeFence('mermaid'),
    supportedDiagramTypes: [
        'flowchart',
        'sequenceDiagram',
        'classDiagram',
        'erDiagram',
        'stateDiagram',
        'gantt',
        'mindmap',
        'journey',
    ],
}

const EXCALIDRAW: EnginePromptPack = {
    // 骨架格式提示词：前端用 convertToExcalidrawElements 把骨架转成完整元素，
    // 因此只描述语义字段，不要 LLM 写 seed/version 等运行时字段。箭头几何由
    // 前端 optimizeArrowGeometry 重算并吸附到形状边缘中心，所以 LLM 只需给
    // start.id / end.id（与后端 cheatExcalidraw 保持一致，task 202605200255）。
    systemPrompt: `You generate Excalidraw diagrams in SKELETON JSON format. Output ONLY a single JSON code fence with the shape { "elements": [...], "appState": { ... } }.

Each element only carries semantic fields — do NOT write seed / version / versionNonce / angle / points (the frontend fills them in).

Shapes (rectangle / ellipse / diamond): required type, id (unique), x, y; recommend width, height. Put text in label.text, never inline a 'text' field on a shape. Optional: backgroundColor, strokeColor, strokeWidth, strokeStyle (solid|dashed|dotted), roundness.

Text element (type 'text'): write the text in the 'text' field; width/height are auto-measured.

Arrows (type 'arrow'): bind to shapes with start.id / end.id referencing shape ids — do NOT use startBinding / endBinding. The arrow x/y/width/height can be rough or omitted; the frontend snaps the arrow to the bound shapes' edge centers. Always give both start.id and end.id. Optional label.text for an arrow label.

Lines (type 'line'): width/height only, no start/end binding.

Use Chinese labels when the user writes in Chinese. Lay shapes out with enough spacing to avoid overlap, keep a single flow direction, and use 2-4 main colors.`,
    modifyPromptTemplate: `You are modifying an existing Excalidraw scene (skeleton JSON).

USER WANTS:
{userIntent}

CURRENT EXCALIDRAW SCENE JSON:
\`\`\`json
{currentSource}
\`\`\`

INSTRUCTIONS:
- Output the ENTIRE updated JSON, not a diff
- Modify ONLY what the user asked for; keep all other elements' ids, x, y, width, height, colors EXACTLY identical
- Preserve any manual edits visible in the current JSON (especially x/y positions — user may have dragged)
- Keep text inside label.text and bind arrows via start.id / end.id
- Output ONLY the JSON code block, no explanation`,
    postprocess: stripCodeFence('json'),
    supportedDiagramTypes: [
        'flowchart',
        'sequence',
        'class',
        'state',
        'er',
        'architecture',
        'mindmap',
        'orgchart',
        'swimlane',
        'timeline',
        'tree',
        'freeform',
    ],
}

const GRAPHVIZ: EnginePromptPack = {
    systemPrompt: `You are a Graphviz DOT diagram expert. Output ONLY valid DOT syntax inside a single \`\`\`dot\`\`\` code fence. Use 'digraph' for directed graphs and 'graph' for undirected. Use shape attributes (box / ellipse / diamond / cylinder), labels, and clusters (subgraph cluster_x) where appropriate. Use Chinese labels when the user writes in Chinese.`,
    modifyPromptTemplate: `You are modifying an existing Graphviz DOT diagram.

USER WANTS:
{userIntent}

CURRENT DOT CODE:
\`\`\`dot
{currentSource}
\`\`\`

INSTRUCTIONS:
- Output the ENTIRE updated DOT code, not a diff
- Modify ONLY what the user asked for; keep node ids, attributes, ordering identical
- Preserve user's manual edits visible in the current code
- Output ONLY the DOT code block, no explanation`,
    postprocess: stripCodeFence('dot'),
    supportedDiagramTypes: ['digraph', 'graph', 'subgraph', 'cluster'],
}

const D2: EnginePromptPack = {
    systemPrompt: `You are a D2 diagram expert (https://d2lang.com). Output ONLY valid D2 syntax inside a single \`\`\`d2\`\`\` code fence. Use D2's terse syntax: 'a -> b: label', 'box1.shape: cylinder', containers via dot notation, connections via -> / <- / <->. Use Chinese labels when the user writes in Chinese.`,
    modifyPromptTemplate: `You are modifying an existing D2 diagram.

USER WANTS:
{userIntent}

CURRENT D2 CODE:
\`\`\`d2
{currentSource}
\`\`\`

INSTRUCTIONS:
- Output the ENTIRE updated D2 code, not a diff
- Modify ONLY what the user asked for; keep node ids, shapes, ordering identical
- Preserve user's manual edits visible in the current code
- Output ONLY the D2 code block, no explanation`,
    postprocess: stripCodeFence('d2'),
    supportedDiagramTypes: ['flow', 'sequence', 'class', 'er', 'sql', 'grid'],
}

const DRAWIO: EnginePromptPack = {
    systemPrompt: `You are a Draw.io / diagrams.net XML expert. Output ONLY valid mxGraphModel XML inside a single \`\`\`xml\`\`\` code fence. Use <mxCell> with vertex="1" / edge="1", mxGeometry for x/y/width/height, style strings (rounded;whiteSpace=wrap;html=1; or shape=ellipse; etc). Wrap content in <mxGraphModel><root>...</root></mxGraphModel>. Use Chinese labels when the user writes in Chinese.`,
    modifyPromptTemplate: `You are modifying an existing Draw.io / diagrams.net mxGraphModel XML.

USER WANTS:
{userIntent}

CURRENT XML:
\`\`\`xml
{currentSource}
\`\`\`

INSTRUCTIONS:
- Output the ENTIRE updated XML, not a diff
- Modify ONLY what the user asked for; keep all other mxCell ids, x/y/width/height, styles EXACTLY identical
- Preserve any manual edits visible in the XML (especially mxGeometry positions — user may have dragged)
- Output ONLY the XML code block, no explanation`,
    postprocess: stripCodeFence('xml'),
    supportedDiagramTypes: ['flowchart', 'uml', 'er', 'network', 'mockup'],
}

const PLANTUML: EnginePromptPack = {
    systemPrompt: `You are a PlantUML diagram expert. Output ONLY valid PlantUML syntax inside a single \`\`\`plantuml\`\`\` code fence, wrapped with @startuml and @enduml. Choose the right diagram type (sequence / class / usecase / activity / state / component / deployment / gantt / mindmap). Use Chinese labels when the user writes in Chinese.`,
    modifyPromptTemplate: `You are modifying an existing PlantUML diagram.

USER WANTS:
{userIntent}

CURRENT PLANTUML CODE:
\`\`\`plantuml
{currentSource}
\`\`\`

INSTRUCTIONS:
- Output the ENTIRE updated PlantUML code, not a diff
- Modify ONLY what the user asked for; keep everything else identical (participant names, ordering, styling)
- Preserve the user's edits visible in the current code
- Output ONLY the PlantUML code block, no explanation`,
    postprocess: stripCodeFence('plantuml'),
    supportedDiagramTypes: ['sequence', 'class', 'usecase', 'activity', 'state', 'component', 'deployment', 'gantt', 'mindmap'],
}

const MARKMAP: EnginePromptPack = {
    // markmap 的输入是普通 Markdown：标题层级与列表项层级共同构成思维导图的树。
    // 因此提示词强调"用 Markdown 标题/列表组织层级"，并要求输出放在 ```markdown``` fence。
    systemPrompt: `You are a markmap mind-map expert (https://markmap.js.org). markmap renders Markdown into a collapsible radial mind map. Output ONLY valid Markdown inside a single \`\`\`markdown\`\`\` code fence. Use heading levels (#, ##, ###) and nested bullet lists (-) to express the mind-map hierarchy: the document title is the root, headings and list items become branches. Keep each node short. You may use bold/italic/inline code and links. Use Chinese labels when the user writes in Chinese.`,
    modifyPromptTemplate: `You are modifying an existing markmap mind map (Markdown).

USER WANTS:
{userIntent}

CURRENT MARKDOWN:
\`\`\`markdown
{currentSource}
\`\`\`

INSTRUCTIONS:
- Output the ENTIRE updated Markdown, not a diff
- Modify ONLY what the user asked for; keep all other headings, list items and ordering identical
- Preserve the user's edits visible in the current Markdown
- Output ONLY the Markdown code block, no explanation`,
    postprocess: stripCodeFence('markdown'),
    supportedDiagramTypes: ['mindmap', 'outline', 'breakdown', 'knowledge-tree'],
}

export const ENGINE_PROMPTS: Partial<Record<EngineId, EnginePromptPack>> = {
    mermaid: MERMAID,
    excalidraw: EXCALIDRAW,
    graphviz: GRAPHVIZ,
    d2: D2,
    drawio: DRAWIO,
    plantuml: PLANTUML,
    markmap: MARKMAP,
}

export function getPromptPack(engine: EngineId): EnginePromptPack | null {
    return ENGINE_PROMPTS[engine] ?? null
}

/** 把 modifyPromptTemplate 里的 {userIntent} / {currentSource} 占位填充。*/
export function fillModifyTemplate(template: string, userIntent: string, currentSource: string): string {
    return template.replace('{userIntent}', userIntent).replace('{currentSource}', currentSource)
}
