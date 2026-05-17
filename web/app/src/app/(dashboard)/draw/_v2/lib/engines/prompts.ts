/**
 * 各引擎的 LLM 提示词与后处理。纯数据 + 纯函数，无浏览器依赖。
 * client adapter (mermaid.ts / excalidraw.ts) 和 server route (/api/draw/chat) 共用。
 */

import type { EngineId } from './types'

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
    systemPrompt: `You generate Excalidraw scene JSON. Output ONLY a single JSON code fence with the shape { "elements": [...], "appState": { ... } } following Excalidraw's element schema (id, type, x, y, width, height, strokeColor, backgroundColor, etc). Use type 'rectangle' / 'ellipse' / 'diamond' / 'text' / 'arrow' / 'line'. For arrows use 'startBinding' / 'endBinding' to attach to elements.`,
    modifyPromptTemplate: `You are modifying an existing Excalidraw scene (JSON).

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
- Output ONLY the JSON code block, no explanation`,
    postprocess: stripCodeFence('json'),
    supportedDiagramTypes: ['freeform', 'whiteboard', 'sketch'],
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

export const ENGINE_PROMPTS: Partial<Record<EngineId, EnginePromptPack>> = {
    mermaid: MERMAID,
    excalidraw: EXCALIDRAW,
    graphviz: GRAPHVIZ,
    d2: D2,
    drawio: DRAWIO,
    plantuml: PLANTUML,
}

export function getPromptPack(engine: EngineId): EnginePromptPack | null {
    return ENGINE_PROMPTS[engine] ?? null
}

/** 把 modifyPromptTemplate 里的 {userIntent} / {currentSource} 占位填充。*/
export function fillModifyTemplate(template: string, userIntent: string, currentSource: string): string {
    return template.replace('{userIntent}', userIntent).replace('{currentSource}', currentSource)
}
