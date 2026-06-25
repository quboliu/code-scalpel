'use client'

import { create } from 'zustand'
import { api, resolveApiBase } from '@/lib/api'

// ---- Types ----

export type TaskType = 'qa' | 'ask' | 'analyze' | 'card' | 'skill'

export type TaskStatus = 'running' | 'completed' | 'failed' | 'cancelled'

export interface QAMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    question?: string
    loading?: boolean
    thinking?: string
    error?: string
    toolSteps?: QAToolStep[]
    sources?: any[]
    cypher?: string
    columns?: string[]
    rows?: unknown[][]
    totalRows?: number
    usage?: any
    chain?: { steps: any[]; duration?: number }
    graph?: { nodes: any[]; edges: any[] }
}

export interface QAToolStep {
    toolName: string
    reasoning: string
    status: 'running' | 'success' | 'failed'
    output?: string
    error?: string
    durationMs?: number
}

export interface TaskEntry {
    id: string
    type: TaskType
    projectId: string
    status: TaskStatus
    createdAt: number
    label: string
    // QA-specific
    messages?: QAMessage[]
    // Unified-loop QA per-thread conversation id (ADR 0016 §五, task step 2).
    // Minted by the backend on the first turn (SSE `conversation` event) and
    // round-tripped on the next turn so QA gets cross-turn memory. Undefined when
    // QA is still served by the legacy pipeline (which never emits it).
    conversationId?: string
    // Agent-specific
    sessionId?: string
    // Streaming indicators (non-critical, for UI)
    lastStreamText?: string
    currentTool?: string | null
    stepCount?: number
}

interface TaskStore {
    tasks: Record<string, TaskEntry>

    // QA task management
    startQATask: (projectId: string, question: string, history: { role: string; content: string }[], existingMessages: QAMessage[]) => string
    updateQAMessage: (taskId: string, messageId: string, update: Partial<QAMessage>) => void

    // Agent task management
    registerAgentTask: (taskId: string, entry: Omit<TaskEntry, 'id' | 'createdAt' | 'status' | 'messages'>) => void
    updateAgentTask: (taskId: string, update: Partial<Pick<TaskEntry, 'status' | 'lastStreamText' | 'currentTool' | 'stepCount'>>) => void
    connectAgentStream: (taskId: string) => void

    // Common
    cancelTask: (taskId: string) => void
    removeTask: (taskId: string) => void
    getProjectTasks: (projectId: string) => TaskEntry[]
    getActiveTasks: () => TaskEntry[]
    cleanupCompleted: () => void
}

// Runtime SSE connections (not serializable, not in store state)
const _abortControllers = new Map<string, AbortController>()

// Helper: read SSE stream from a fetch response
async function readSSE(
    response: Response,
    signal: AbortSignal,
    onEvent: (event: string, data: any) => void,
) {
    const reader = response.body?.getReader()
    if (!reader) return
    const decoder = new TextDecoder()
    let buffer = ''
    try {
        while (!signal.aborted) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() || ''
            let currentEvent = ''
            for (const line of lines) {
                if (line.startsWith('event: ')) {
                    currentEvent = line.slice(7).trim()
                } else if (line.startsWith('data: ')) {
                    const raw = line.slice(6)
                    try {
                        onEvent(currentEvent, JSON.parse(raw))
                    } catch {
                        onEvent(currentEvent, raw)
                    }
                    currentEvent = ''
                }
            }
        }
    } catch (err: any) {
        if (err?.name !== 'AbortError') throw err
    } finally {
        reader.releaseLock()
    }
}

export const useTaskStore = create<TaskStore>((set, get) => ({
    tasks: {},

    // ---- QA Task ----

    startQATask: (projectId, question, history, existingMessages) => {
        const taskId = `qa-${projectId}-${Date.now()}`
        const userMsg: QAMessage = {
            id: `user-${Date.now()}`,
            role: 'user',
            content: question,
        }
        const assistantId = `assistant-${Date.now()}`
        const assistantMsg: QAMessage = {
            id: assistantId,
            role: 'assistant',
            content: '',
            question,
            loading: true,
            toolSteps: [],
        }
        const messages: QAMessage[] = [...existingMessages, userMsg, assistantMsg]

        // Carry the per-thread conversation id across task entries (each question is
        // a fresh task entry but the same QA thread). The most recent QA task for
        // this project holds the id minted on a prior turn; seed it here and send it
        // back so the unified loop resumes the same thread (ADR 0016 §五).
        const priorConversationId = Object.values(get().tasks)
            .filter(t => t.type === 'qa' && t.projectId === projectId && t.conversationId)
            .sort((a, b) => b.createdAt - a.createdAt)[0]?.conversationId

        const entry: TaskEntry = {
            id: taskId,
            type: 'qa',
            projectId,
            status: 'running',
            createdAt: Date.now(),
            label: question.length > 40 ? question.slice(0, 40) + '...' : question,
            messages,
            conversationId: priorConversationId,
        }

        set(state => ({ tasks: { ...state.tasks, [taskId]: entry } }))

        // Start SSE in background
        const controller = new AbortController()
        _abortControllers.set(taskId, controller)

        const startTime = performance.now()
        const toolSteps: QAToolStep[] = []
        let accumulatedContent = ''

        ;(async () => {
            try {
                const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
                const headers: HeadersInit = {
                    'Content-Type': 'application/json',
                    'Accept': 'text/event-stream',
                }
                if (token) {
                    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`
                }
                const base = resolveApiBase()

                const response = await fetch(`${base}/projects/${projectId}/graph/qa`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ question, history, conversation_id: priorConversationId }),
                    signal: controller.signal,
                })

                if (!response.ok) {
                    const err = await response.json().catch(() => ({ error: 'Unknown error' }))
                    throw new Error(err.error || 'Request failed')
                }

                await readSSE(response, controller.signal, (event, d) => {
                    const updateMsg = (update: Partial<QAMessage>) => {
                        get().updateQAMessage(taskId, assistantId, update)
                    }

                    switch (event) {
                        case 'conversation': {
                            // Unified-loop QA minted / resumed the thread id; persist
                            // it on this task entry so the next turn round-trips it.
                            const cid = d?.conversation_id
                            if (cid) {
                                set(state => {
                                    const task = state.tasks[taskId]
                                    if (!task) return state
                                    return { tasks: { ...state.tasks, [taskId]: { ...task, conversationId: cid } } }
                                })
                            }
                            break
                        }
                        case 'thinking': {
                            const reasoning = d?.reasoning || ''
                            const toolName = d?.tool || ''
                            const status = d?.status || ''
                            const text = status === 'done'
                                ? '分析完成，正在生成回答...'
                                : toolName ? `思考中：准备调用 ${toolName}...` : reasoning
                            updateMsg({ thinking: text })
                            break
                        }
                        case 'tool_start': {
                            const step: QAToolStep = {
                                toolName: d?.tool_name || 'unknown',
                                reasoning: d?.reasoning || '',
                                status: 'running',
                            }
                            toolSteps.push(step)
                            updateMsg({
                                thinking: `正在调用 ${step.toolName}...`,
                                toolSteps: [...toolSteps],
                            })
                            set(state => {
                                const task = state.tasks[taskId]
                                if (!task) return state
                                return { tasks: { ...state.tasks, [taskId]: { ...task, currentTool: step.toolName, stepCount: toolSteps.length } } }
                            })
                            break
                        }
                        case 'tool_result': {
                            const last = toolSteps[toolSteps.length - 1]
                            if (last) {
                                last.status = d?.status || 'success'
                                last.output = d?.output || ''
                                last.error = d?.error || ''
                                last.durationMs = d?.duration_ms || 0
                            }
                            updateMsg({ toolSteps: [...toolSteps] })
                            set(state => {
                                const task = state.tasks[taskId]
                                if (!task) return state
                                return { tasks: { ...state.tasks, [taskId]: { ...task, currentTool: null } } }
                            })
                            break
                        }
                        case 'answering': {
                            updateMsg({ thinking: '正在综合推理生成回答...' })
                            break
                        }
                        case 'delta': {
                            accumulatedContent += (d?.content || '')
                            updateMsg({ content: accumulatedContent, thinking: undefined })
                            set(state => {
                                const task = state.tasks[taskId]
                                if (!task) return state
                                const snippet = accumulatedContent.length > 80 ? accumulatedContent.slice(-80) : accumulatedContent
                                return { tasks: { ...state.tasks, [taskId]: { ...task, lastStreamText: snippet } } }
                            })
                            break
                        }
                        case 'pipeline': {
                            const steps = (d?.steps || []).map((s: any) => ({
                                name: s.name,
                                channel: s.channel,
                                hitCount: s.hit_count,
                                confidence: s.confidence,
                                durationMs: s.duration_ms,
                                detail: s.detail,
                            }))
                            const duration = Math.round(performance.now() - startTime)
                            updateMsg({
                                chain: { steps, duration: d?.total_ms ?? duration },
                                usage: d?.usage || undefined,
                            })
                            break
                        }
                        case 'retrieval': {
                            updateMsg({ sources: d?.sources || [] })
                            break
                        }
                        case 'graph': {
                            if (d?.nodes && d.nodes.length > 0) {
                                updateMsg({ graph: { nodes: d.nodes, edges: d.edges || [] } })
                            }
                            break
                        }
                        case 'done': {
                            updateMsg({
                                loading: false,
                                thinking: undefined,
                                cypher: d?.cypher || undefined,
                                columns: d?.columns || undefined,
                                rows: d?.rows || undefined,
                                totalRows: d?.total_rows || undefined,
                                error: d?.error || undefined,
                            })
                            break
                        }
                        case 'error': {
                            updateMsg({
                                loading: false,
                                thinking: undefined,
                                error: d?.error || '请求失败',
                            })
                            break
                        }
                    }
                })

                // Ensure loading cleared
                get().updateQAMessage(taskId, assistantId, { loading: false, thinking: undefined })
                set(state => {
                    const task = state.tasks[taskId]
                    if (!task) return state
                    return { tasks: { ...state.tasks, [taskId]: { ...task, status: 'completed', currentTool: null } } }
                })
            } catch (err: any) {
                if (err?.name === 'AbortError') {
                    set(state => {
                        const task = state.tasks[taskId]
                        if (!task) return state
                        return { tasks: { ...state.tasks, [taskId]: { ...task, status: 'cancelled' } } }
                    })
                } else {
                    get().updateQAMessage(taskId, assistantId, {
                        content: '',
                        question,
                        error: err?.message || '问答请求失败',
                        loading: false,
                        thinking: undefined,
                    })
                    set(state => {
                        const task = state.tasks[taskId]
                        if (!task) return state
                        return { tasks: { ...state.tasks, [taskId]: { ...task, status: 'failed' } } }
                    })
                }
            } finally {
                _abortControllers.delete(taskId)
            }
        })()

        return taskId
    },

    updateQAMessage: (taskId, messageId, update) => {
        set(state => {
            const task = state.tasks[taskId]
            if (!task || !task.messages) return state
            const messages = task.messages.map(m =>
                m.id === messageId ? { ...m, ...update } : m
            )
            return { tasks: { ...state.tasks, [taskId]: { ...task, messages } } }
        })
    },

    // ---- Agent Task ----

    registerAgentTask: (taskId, entry) => {
        set(state => ({
            tasks: {
                ...state.tasks,
                [taskId]: {
                    ...entry,
                    id: taskId,
                    status: 'running' as TaskStatus,
                    createdAt: Date.now(),
                },
            },
        }))
    },

    updateAgentTask: (taskId, update) => {
        set(state => {
            const task = state.tasks[taskId]
            if (!task) return state
            return { tasks: { ...state.tasks, [taskId]: { ...task, ...update } } }
        })
    },

    connectAgentStream: (taskId) => {
        const task = get().tasks[taskId]
        if (!task?.sessionId) return

        // Don't reconnect if already connected
        if (_abortControllers.has(taskId)) return

        const controller = new AbortController()
        _abortControllers.set(taskId, controller)

        ;(async () => {
            try {
                const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
                const base = resolveApiBase()
                const headers: HeadersInit = { 'Accept': 'text/event-stream' }
                if (token) (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`

                const response = await fetch(`${base}/agent/sessions/${task.sessionId}/stream`, {
                    headers,
                    signal: controller.signal,
                })
                if (!response.ok) return

                await readSSE(response, controller.signal, (event, d) => {
                    switch (event) {
                        case 'text_delta': {
                            const text = typeof d === 'object' ? (d?.text ?? '') : String(d)
                            set(state => {
                                const t = state.tasks[taskId]
                                if (!t) return state
                                const combined = (t.lastStreamText || '') + text
                                return { tasks: { ...state.tasks, [taskId]: { ...t, lastStreamText: combined.slice(-100), currentTool: null } } }
                            })
                            break
                        }
                        case 'tool_use': {
                            const name = d?.name || d?.tool_name || 'tool'
                            set(state => {
                                const t = state.tasks[taskId]
                                if (!t) return state
                                return { tasks: { ...state.tasks, [taskId]: { ...t, currentTool: name, stepCount: (t.stepCount || 0) + 1 } } }
                            })
                            break
                        }
                        case 'tool_result': {
                            set(state => {
                                const t = state.tasks[taskId]
                                if (!t) return state
                                return { tasks: { ...state.tasks, [taskId]: { ...t, currentTool: null } } }
                            })
                            break
                        }
                        case 'step_complete':
                        case 'step_start': {
                            set(state => {
                                const t = state.tasks[taskId]
                                if (!t) return state
                                return { tasks: { ...state.tasks, [taskId]: { ...t, stepCount: (t.stepCount || 0) + 1 } } }
                            })
                            break
                        }
                        case 'session_done':
                        case 'done': {
                            set(state => {
                                const t = state.tasks[taskId]
                                if (!t) return state
                                return { tasks: { ...state.tasks, [taskId]: { ...t, status: 'completed', currentTool: null } } }
                            })
                            break
                        }
                        case 'error': {
                            set(state => {
                                const t = state.tasks[taskId]
                                if (!t) return state
                                return { tasks: { ...state.tasks, [taskId]: { ...t, status: 'failed', currentTool: null } } }
                            })
                            break
                        }
                    }
                })

                // Stream ended naturally
                set(state => {
                    const t = state.tasks[taskId]
                    if (!t || t.status !== 'running') return state
                    return { tasks: { ...state.tasks, [taskId]: { ...t, status: 'completed' } } }
                })
            } catch (err: any) {
                if (err?.name !== 'AbortError') {
                    set(state => {
                        const t = state.tasks[taskId]
                        if (!t) return state
                        return { tasks: { ...state.tasks, [taskId]: { ...t, status: 'failed' } } }
                    })
                }
            } finally {
                _abortControllers.delete(taskId)
            }
        })()
    },

    // ---- Common ----

    cancelTask: (taskId) => {
        const task = get().tasks[taskId]
        if (!task) return

        // Abort SSE connection
        const ctrl = _abortControllers.get(taskId)
        if (ctrl) {
            ctrl.abort()
            _abortControllers.delete(taskId)
        }

        // For agent tasks, also cancel on backend
        if (task.sessionId && task.type !== 'qa') {
            api.agent.cancel(task.sessionId).catch(() => {})
        }

        set(state => ({
            tasks: {
                ...state.tasks,
                [taskId]: { ...state.tasks[taskId], status: 'cancelled' },
            },
        }))
    },

    removeTask: (taskId) => {
        // Abort if still streaming
        const ctrl = _abortControllers.get(taskId)
        if (ctrl) {
            ctrl.abort()
            _abortControllers.delete(taskId)
        }
        set(state => {
            const { [taskId]: _, ...rest } = state.tasks
            return { tasks: rest }
        })
    },

    getProjectTasks: (projectId) => {
        return Object.values(get().tasks).filter(t => t.projectId === projectId)
    },

    getActiveTasks: () => {
        return Object.values(get().tasks).filter(t => t.status === 'running')
    },

    cleanupCompleted: () => {
        const cutoff = Date.now() - 30 * 60 * 1000 // 30 min ago
        set(state => {
            const tasks = { ...state.tasks }
            for (const [id, task] of Object.entries(tasks)) {
                if (task.status !== 'running' && task.createdAt < cutoff) {
                    delete tasks[id]
                }
            }
            return { tasks }
        })
    },
}))
