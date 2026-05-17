import { createOpenAI } from '@ai-sdk/openai'
import { streamText } from 'ai'
import { DRAWING_TOOLS, buildSystemPrompt } from '@/app/(dashboard)/draw/_legacy/lib/drawing/ai-tools'
import {
    fillModifyTemplate,
    getPromptPack,
} from '@/app/(dashboard)/draw/_v2/lib/engines/prompts'
import type { EngineId } from '@/app/(dashboard)/draw/_v2/lib/engines/types'

// Support multiple providers via env vars.
// Default: OpenAI-compatible endpoint (works with OpenAI, DeepSeek, Ollama, etc.)
function getModel() {
    const provider = createOpenAI({
        baseURL: process.env.DRAW_AI_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
        apiKey: process.env.DRAW_AI_API_KEY || process.env.OPENAI_API_KEY || '',
    })
    // 强制 chat completions API（/v1/chat/completions），兼容 DeepSeek/Ollama/通义等 OpenAI-compatible 端点
    // 默认 provider(modelId) 走 /v1/responses，DeepSeek 等不支持
    return provider.chat(process.env.DRAW_AI_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini')
}

interface V2Body {
    engine: EngineId
    currentSource: string
    userMessage: string
}

interface LegacyBody {
    messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
    currentDiagramCode?: string | null
}

function isV2Body(body: unknown): body is V2Body {
    return !!body && typeof body === 'object' && typeof (body as Record<string, unknown>).engine === 'string'
}

export async function POST(req: Request) {
    const body = await req.json()
    const encoder = new TextEncoder()

    // ── V2 path: source-centric, plain text streaming, no tools ─────────────
    if (isV2Body(body)) {
        const pack = getPromptPack(body.engine)
        if (!pack) {
            return new Response(`Unknown engine: ${body.engine}`, { status: 400 })
        }
        const hasSource = body.currentSource && body.currentSource.trim().length > 0
        const userPrompt = hasSource
            ? fillModifyTemplate(pack.modifyPromptTemplate, body.userMessage, body.currentSource)
            : body.userMessage

        const result = streamText({
            model: getModel(),
            system: pack.systemPrompt,
            messages: [{ role: 'user', content: userPrompt }],
        })

        const stream = new ReadableStream({
            async start(controller) {
                try {
                    for await (const part of result.fullStream) {
                        if (part.type === 'text-delta') {
                            controller.enqueue(encoder.encode(`0:${JSON.stringify(part.text)}\n`))
                        } else if (part.type === 'error') {
                            controller.enqueue(
                                encoder.encode(`e:${JSON.stringify({ error: String(part.error) })}\n`),
                            )
                        }
                    }
                } catch (err: unknown) {
                    const msg = err instanceof Error ? err.message : String(err)
                    controller.enqueue(encoder.encode(`e:${JSON.stringify({ error: msg })}\n`))
                } finally {
                    controller.close()
                }
            },
        })

        return new Response(stream, {
            headers: {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                Connection: 'keep-alive',
            },
        })
    }

    // ── Legacy path: tool-centric chat (kept for /draw?engine=legacy) ────────
    const legacy = body as LegacyBody
    const systemPrompt = buildSystemPrompt(legacy.currentDiagramCode ?? null)

    const result = streamText({
        model: getModel(),
        system: systemPrompt,
        messages: legacy.messages,
        tools: DRAWING_TOOLS,
    })

    const stream = new ReadableStream({
        async start(controller) {
            try {
                for await (const part of result.fullStream) {
                    if (part.type === 'text-delta') {
                        controller.enqueue(encoder.encode(`0:${JSON.stringify(part.text)}\n`))
                    } else if (part.type === 'tool-call') {
                        controller.enqueue(
                            encoder.encode(
                                `9:${JSON.stringify({
                                    toolCallId: part.toolCallId,
                                    toolName: part.toolName,
                                    args: part.input,
                                })}\n`,
                            ),
                        )
                    } else if (part.type === 'error') {
                        controller.enqueue(
                            encoder.encode(`e:${JSON.stringify({ error: String(part.error) })}\n`),
                        )
                    }
                }
            } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : String(err)
                controller.enqueue(encoder.encode(`e:${JSON.stringify({ error: msg })}\n`))
            } finally {
                controller.close()
            }
        },
    })

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
        },
    })
}
