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

export const ENGINE_PROMPTS: Partial<Record<EngineId, EnginePromptPack>> = {
    mermaid: MERMAID,
    excalidraw: EXCALIDRAW,
}

export function getPromptPack(engine: EngineId): EnginePromptPack | null {
    return ENGINE_PROMPTS[engine] ?? null
}

/** 把 modifyPromptTemplate 里的 {userIntent} / {currentSource} 占位填充。*/
export function fillModifyTemplate(template: string, userIntent: string, currentSource: string): string {
    return template.replace('{userIntent}', userIntent).replace('{currentSource}', currentSource)
}
