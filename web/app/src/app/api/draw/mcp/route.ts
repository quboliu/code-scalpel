import { NextResponse } from 'next/server'
import { createOpenAI } from '@ai-sdk/openai'
import { generateText } from 'ai'
import { MCP_TOOLS, type MCPToolResult } from '@/app/(dashboard)/draw/_legacy/lib/drawing/mcp/tools'
import { DIAGRAM_TEMPLATES } from '@/app/(dashboard)/draw/_legacy/lib/drawing/templates'
import { ENGINE_PROMPTS } from '@/app/(dashboard)/draw/_v2/lib/engines/prompts'
import {
    V2_MCP_TOOLS,
    buildLLMRequest,
    parseV2ToolName,
} from '@/app/(dashboard)/draw/_v2/lib/mcp-tools'

/**
 * HTTP endpoint that exposes MCP-compatible tool interfaces.
 *
 * GET  /api/draw/mcp         → List available tools (for discovery)
 * POST /api/draw/mcp         → Execute a tool
 *
 * This endpoint serves as a bridge between external agents and the drawing canvas.
 * The actual canvas state is managed client-side; this endpoint handles
 * stateless operations (template lookup, code generation, format conversion).
 *
 * For stateful operations (current canvas state), the client posts
 * the current state alongside the tool call.
 */

export async function GET() {
    return NextResponse.json({
        name: 'code-scalpel-drawing-agent',
        version: '2.0.0',
        description: 'Drawing Agent MCP tools. V2: 6-engine source-centric tools (generate/modify/explain). Legacy: mermaid-only.',
        tools: [...V2_MCP_TOOLS, ...MCP_TOOLS],
    })
}

function getModel() {
    const provider = createOpenAI({
        baseURL: process.env.DRAW_AI_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.openai.com',
        apiKey: process.env.DRAW_AI_API_KEY || process.env.OPENAI_API_KEY || '',
    })
    // 同 /api/draw/chat 走 chat-completions（ai-sdk 3.x 默认 /responses）
    return provider.chat(process.env.DRAW_AI_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini')
}

async function callLLM(systemPrompt: string, userPrompt: string): Promise<string> {
    const result = await generateText({
        model: getModel(),
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
    })
    return result.text || ''
}

export async function POST(req: Request) {
    const body = await req.json()
    const { tool_name, arguments: args, current_state } = body as {
        tool_name: string
        arguments: Record<string, unknown>
        current_state?: {
            mermaid_code?: string
            elements?: unknown[]
            element_count?: number
        }
    }

    try {
        // V2 source-centric tools 优先匹配
        const v2 = parseV2ToolName(tool_name)
        if (v2) {
            const { systemPrompt, userPrompt } = buildLLMRequest(v2.verb, v2.engine, args as Record<string, string>)
            const raw = await callLLM(systemPrompt, userPrompt)
            if (v2.verb === 'explain') {
                return NextResponse.json({
                    content: [{ type: 'text', text: raw }],
                } satisfies MCPToolResult)
            }
            // generate / modify: 跑 postprocess（去 markdown 围栏）
            const pack = ENGINE_PROMPTS[v2.engine]
            const cleaned = pack?.postprocess ? pack.postprocess(raw) : raw
            return NextResponse.json({
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            engine: v2.engine,
                            verb: v2.verb,
                            source: cleaned,
                            length: cleaned.length,
                        }),
                    },
                ],
            } satisfies MCPToolResult)
        }
        // Legacy mermaid-only path
        const result = handleToolCall(tool_name, args, current_state)
        return NextResponse.json(result)
    } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err)
        const errorResult: MCPToolResult = {
            content: [{ type: 'text', text: `Error: ${msg}` }],
            isError: true,
        }
        return NextResponse.json(errorResult, { status: 400 })
    }
}

function handleToolCall(
    toolName: string,
    args: Record<string, unknown>,
    currentState?: Record<string, unknown>,
): MCPToolResult {
    switch (toolName) {
        case 'drawing_create_diagram':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            action: 'create',
                            mermaid_code: args.mermaid_code,
                            title: args.title || null,
                            message: 'Diagram created successfully. Apply the mermaid_code to the canvas.',
                        }),
                    },
                ],
            }

        case 'drawing_edit_diagram':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            action: 'edit',
                            previous_code: currentState?.mermaid_code || null,
                            new_code: args.mermaid_code,
                            message: 'Diagram updated. Apply the new mermaid_code to the canvas.',
                        }),
                    },
                ],
            }

        case 'drawing_get_current':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            mermaid_code: currentState?.mermaid_code || '(empty canvas)',
                            element_count: currentState?.element_count || 0,
                        }),
                    },
                ],
            }

        case 'drawing_export':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            format: args.format,
                            content:
                                args.format === 'mermaid'
                                    ? currentState?.mermaid_code || ''
                                    : args.format === 'excalidraw-json'
                                      ? JSON.stringify({ elements: currentState?.elements || [] })
                                      : '(SVG export requires client-side rendering)',
                        }),
                    },
                ],
            }

        case 'drawing_apply_template': {
            const template = DIAGRAM_TEMPLATES.find((t) => t.id === args.template_id)
            if (!template) {
                return {
                    content: [
                        {
                            type: 'text',
                            text: `Template "${args.template_id}" not found. Available: ${DIAGRAM_TEMPLATES.map((t) => t.id).join(', ')}`,
                        },
                    ],
                    isError: true,
                }
            }
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            action: 'apply_template',
                            template_id: template.id,
                            template_name: template.name,
                            mermaid_code: template.mermaidCode,
                            message: `Template "${template.name}" applied. Apply the mermaid_code to the canvas.`,
                        }),
                    },
                ],
            }
        }

        case 'drawing_style_elements':
            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify({
                            action: 'style',
                            element_ids: args.element_ids,
                            style: args.style,
                            message: 'Style changes prepared. Apply to the canvas elements.',
                        }),
                    },
                ],
            }

        default:
            return {
                content: [
                    {
                        type: 'text',
                        text: `Unknown tool: ${toolName}. Available tools: ${MCP_TOOLS.map((t) => t.name).join(', ')}`,
                    },
                ],
                isError: true,
            }
    }
}
