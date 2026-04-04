import { createOpenAI } from '@ai-sdk/openai'
import { streamText } from 'ai'
import { DRAWING_TOOLS, buildSystemPrompt } from '@/lib/drawing/ai-tools'

// Support multiple providers via env vars.
// Default: OpenAI-compatible endpoint (works with OpenAI, DeepSeek, Ollama, etc.)
function getModel() {
    const provider = createOpenAI({
        baseURL: process.env.DRAW_AI_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
        apiKey: process.env.DRAW_AI_API_KEY || process.env.OPENAI_API_KEY || '',
    })
    return provider(process.env.DRAW_AI_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini')
}

export async function POST(req: Request) {
    const { messages, currentDiagramCode } = await req.json()

    const systemPrompt = buildSystemPrompt(currentDiagramCode ?? null)

    const result = streamText({
        model: getModel(),
        system: systemPrompt,
        messages,
        tools: DRAWING_TOOLS,
    })

    // Use SSE format compatible with our client-side parser.
    // Stream text + tool calls as JSON events.
    const encoder = new TextEncoder()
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
            } catch (err: any) {
                controller.enqueue(
                    encoder.encode(`e:${JSON.stringify({ error: err.message })}\n`),
                )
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
