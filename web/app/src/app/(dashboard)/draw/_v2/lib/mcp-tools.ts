/**
 * V2 MCP tools —— 6 engine × 3 tool family (generate / modify / explain) = 18 tools。
 *
 * 跟外部 agent 暴露的是「source-centric」工具：
 *   - generate: 描述意图 → LLM 生成完整 source
 *   - modify:   描述改动 + 当前 source → LLM 输出新完整 source（保留未提及部分）
 *   - explain:  当前 source → LLM 自然语言解释结构 / 流程 / 关系
 *
 * 工具命名规范：`draw_v2_<verb>_<engine>`
 *   verb: generate | modify | explain
 *   engine: mermaid | plantuml | graphviz | d2 | excalidraw | drawio
 *
 * 旧 5 个 mermaid-only tools 在 _legacy/lib/drawing/mcp/tools.ts，保留向后兼容。
 */

import type { EngineId } from './engines/types'
import { ENGINE_PROMPTS, fillModifyTemplate } from './engines/prompts'

const ENGINE_IDS: EngineId[] = ['mermaid', 'plantuml', 'graphviz', 'd2', 'excalidraw', 'drawio']

export interface MCPToolSchema {
    name: string
    description: string
    inputSchema: {
        type: 'object'
        properties: Record<string, { type: string; description: string; enum?: string[] }>
        required: string[]
    }
}

export interface MCPToolResult {
    content: Array<{ type: 'text'; text: string }>
    isError?: boolean
}

function generateSchema(engine: EngineId): MCPToolSchema {
    const pack = ENGINE_PROMPTS[engine]!
    return {
        name: `draw_v2_generate_${engine}`,
        description: `Generate a ${engine} diagram from a natural-language intent. Output is a complete ${engine} source string ready to render. Supported diagram types: ${pack.supportedDiagramTypes.join(', ')}.`,
        inputSchema: {
            type: 'object',
            properties: {
                intent: { type: 'string', description: '需要生成的图的自然语言描述（中英文均可）' },
            },
            required: ['intent'],
        },
    }
}

function modifySchema(engine: EngineId): MCPToolSchema {
    return {
        name: `draw_v2_modify_${engine}`,
        description: `Modify an existing ${engine} diagram incrementally. Provide current source + intent; output is full updated source preserving everything not explicitly changed.`,
        inputSchema: {
            type: 'object',
            properties: {
                current_source: { type: 'string', description: `当前完整的 ${engine} source` },
                intent: { type: 'string', description: '要做的改动描述（如「加一个 ellipse 节点」「把 edge 颜色改为红色」）' },
            },
            required: ['current_source', 'intent'],
        },
    }
}

function explainSchema(engine: EngineId): MCPToolSchema {
    return {
        name: `draw_v2_explain_${engine}`,
        description: `Explain a ${engine} diagram in natural language (intent / structure / key relationships).`,
        inputSchema: {
            type: 'object',
            properties: {
                source: { type: 'string', description: `要解释的 ${engine} source` },
            },
            required: ['source'],
        },
    }
}

export const V2_MCP_TOOLS: MCPToolSchema[] = ENGINE_IDS.flatMap((e) => [
    generateSchema(e),
    modifySchema(e),
    explainSchema(e),
])

/** 解析 tool name → { verb, engine }，不匹配返回 null */
export function parseV2ToolName(name: string): { verb: 'generate' | 'modify' | 'explain'; engine: EngineId } | null {
    // 注意：D2 引擎 id 是 'd2'（含数字），所以用 [a-z0-9]+
    const m = /^draw_v2_(generate|modify|explain)_([a-z0-9]+)$/.exec(name)
    if (!m) return null
    const verb = m[1] as 'generate' | 'modify' | 'explain'
    const engine = m[2] as EngineId
    if (!ENGINE_IDS.includes(engine)) return null
    return { verb, engine }
}

/** 构造 LLM messages（generate/modify/explain 三套模板） */
export function buildLLMRequest(
    verb: 'generate' | 'modify' | 'explain',
    engine: EngineId,
    args: { intent?: string; current_source?: string; source?: string },
): { systemPrompt: string; userPrompt: string } {
    const pack = ENGINE_PROMPTS[engine]
    if (!pack) throw new Error(`No prompt pack for engine: ${engine}`)

    if (verb === 'generate') {
        const intent = args.intent || ''
        return {
            systemPrompt: pack.systemPrompt,
            userPrompt: intent,
        }
    }
    if (verb === 'modify') {
        const intent = args.intent || ''
        const current = args.current_source || ''
        return {
            systemPrompt: pack.systemPrompt,
            userPrompt: fillModifyTemplate(pack.modifyPromptTemplate, intent, current),
        }
    }
    // explain
    const src = args.source || ''
    return {
        systemPrompt: `You are an expert in reading ${engine} diagrams. Explain the given diagram in concise Chinese: 1) overall intent (1 line), 2) key entities / steps, 3) most important relationships. Output plain text, no fence.`,
        userPrompt: `\`\`\`${engine}\n${src}\n\`\`\``,
    }
}
