// 模型页注册表（task 202607050155 追加轮）：能力 / 参数 / 功能点三张表。
// 功能点清单来自后端真实调用点扫描（CompletionProvider/Embed 消费方逐包核对），
// 拒绝「文本生成」式宽泛分类。新增功能点 = 追加一条 FUNCTION_POINTS。

export type CapabilityKey = 'chat' | 'embedding' | 'vision' | 'image-gen' | 'stt' | 'tts' | 'tool-use' | 'structured'

export const CAPABILITIES: Array<{ key: CapabilityKey; zh: string; en: string }> = [
    { key: 'chat', zh: '对话生成', en: 'Chat' },
    { key: 'embedding', zh: 'Embedding', en: 'Embedding' },
    { key: 'vision', zh: '视觉理解', en: 'Vision' },
    { key: 'image-gen', zh: '图像生成', en: 'Image gen' },
    { key: 'stt', zh: '语音识别', en: 'Speech-to-text' },
    { key: 'tts', zh: '语音合成', en: 'Text-to-speech' },
    { key: 'tool-use', zh: '工具调用', en: 'Tool use' },
    { key: 'structured', zh: '结构化输出', en: 'Structured' },
]

export type ParamKey = 'max_timeout' | 'max_parallel' | 'max_tokens' | 'temperature' | 'context_window' | 'retries'

export const PARAM_DEFS: Record<ParamKey, { zh: string; en: string; placeholder: string; unit?: string }> = {
    max_timeout: { zh: '最大超时', en: 'Max timeout', placeholder: '120s', unit: 's' },
    max_parallel: { zh: '最大并行', en: 'Max parallel', placeholder: '4' },
    max_tokens: { zh: '最大 Tokens', en: 'Max tokens', placeholder: '4096' },
    temperature: { zh: '温度', en: 'Temperature', placeholder: '0.3' },
    context_window: { zh: '上下文窗口', en: 'Context window', placeholder: '128000' },
    retries: { zh: '重试次数', en: 'Retries', placeholder: '2' },
}

export interface FunctionPoint {
    key: string
    zh: string
    en: string
    module: { zh: string; en: string }
    caps: CapabilityKey[]
    params: ParamKey[]
    /** 后端调用点（backend-requests 对账用） */
    source: string
}

const M = {
    graph: { zh: '图谱', en: 'Graph' },
    draw: { zh: '绘图', en: 'Draw' },
    docs: { zh: '文档', en: 'Docs' },
    profile: { zh: 'Profile', en: 'Profile' },
    agent: { zh: 'Agent', en: 'Agent' },
    governance: { zh: '治理', en: 'Governance' },
    retrieval: { zh: '检索', en: 'Retrieval' },
} as const

export const FUNCTION_POINTS: FunctionPoint[] = [
    { key: 'graph.qa', zh: '图谱问答（text2cypher）', en: 'Graph Q&A (text2cypher)', module: M.graph, caps: ['chat', 'structured'], params: ['max_timeout', 'max_tokens', 'temperature'], source: 'pkg/api/graph/service.go' },
    { key: 'graph.explain', zh: '子图解释', en: 'Subgraph explain', module: M.graph, caps: ['chat'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/graph/service.go' },
    { key: 'map.insight', zh: '地图实体解释', en: 'Map entity insight', module: M.graph, caps: ['chat'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/graph/map_geojson.go' },
    { key: 'draw.agent', zh: '绘图 Agent 对话', en: 'Draw agent chat', module: M.draw, caps: ['chat', 'tool-use'], params: ['max_timeout', 'max_parallel', 'max_tokens', 'temperature'], source: 'pkg/api/drawchat/service.go' },
    { key: 'draw.vision', zh: '绘图视觉理解（图像→图表）', en: 'Draw vision (image→diagram)', module: M.draw, caps: ['vision'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/drawchat/vision.go' },
    { key: 'diagram.paradigm', zh: '图表范式蒸馏', en: 'Diagram paradigm distill', module: M.draw, caps: ['chat', 'structured'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/diagramparadigm/service.go' },
    { key: 'doc.creation', zh: '文档创作流水线', en: 'Doc creation pipeline', module: M.docs, caps: ['chat', 'structured'], params: ['max_timeout', 'max_parallel', 'max_tokens', 'temperature'], source: 'pkg/api/doccreation/service.go' },
    { key: 'doc.collection', zh: '文档集辅助生成', en: 'Doc collection assist', module: M.docs, caps: ['chat'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/doccollection/service.go' },
    { key: 'studio.edit', zh: 'Studio 批注编辑', en: 'Studio annotate-edit', module: M.docs, caps: ['chat'], params: ['max_timeout', 'max_tokens', 'temperature'], source: 'pkg/api/studio/edit_service.go' },
    { key: 'generation.profile', zh: 'Profile 卡生成', en: 'Profile card generation', module: M.profile, caps: ['chat', 'structured'], params: ['max_timeout', 'max_parallel', 'max_tokens'], source: 'pkg/generation/processor.go' },
    { key: 'generation.translate', zh: 'Profile 中英翻译', en: 'Profile translation', module: M.profile, caps: ['chat'], params: ['max_timeout', 'max_tokens'], source: 'pkg/generation/orchestrator.go' },
    { key: 'agent.session', zh: 'Code Agent 主循环', en: 'Code agent loop', module: M.agent, caps: ['chat', 'tool-use'], params: ['max_timeout', 'max_parallel', 'max_tokens', 'context_window', 'retries'], source: 'pkg/agent' },
    { key: 'routine.agentic', zh: 'Agentic 定时例程', en: 'Agentic routines', module: M.agent, caps: ['chat', 'tool-use'], params: ['max_timeout', 'max_parallel'], source: 'pkg/agent (routine runner)' },
    { key: 'cody.chat', zh: 'Cody 助手对话', en: 'Cody assistant', module: M.agent, caps: ['chat'], params: ['max_timeout', 'max_tokens', 'temperature'], source: 'pkg/api (cody/advisor)' },
    { key: 'dlp.review', zh: 'DLP 敏感信息复审', en: 'DLP LLM review', module: M.governance, caps: ['chat', 'structured'], params: ['max_timeout', 'max_parallel'], source: 'pkg/dlp/llm_reviewer.go' },
    { key: 'lexicon.normalize', zh: '术语归一化', en: 'Lexicon normalize', module: M.governance, caps: ['chat', 'structured'], params: ['max_timeout', 'max_parallel'], source: 'pkg/lexicon/normalizer.go' },
    { key: 'retrieval.entity', zh: '实体语义检索向量化', en: 'Entity retrieval embedding', module: M.retrieval, caps: ['embedding'], params: ['max_timeout', 'max_parallel'], source: 'pkg/rag' },
    { key: 'memory.embed', zh: '记忆向量化', en: 'Memory embedding', module: M.retrieval, caps: ['embedding'], params: ['max_timeout'], source: 'pkg/memory' },
    { key: 'diagram.embed', zh: '图表检索向量化', en: 'Diagram embedding', module: M.retrieval, caps: ['embedding'], params: ['max_timeout'], source: 'pkg/diagramsets' },
]

// ── 本地暂存（后端接入前的配置蓝图存储） ─────────────────────────────────────
export interface PoolEntry {
    id: string
    provider: string
    model: string
    baseUrl?: string
    apiKeyMasked?: string
    caps: CapabilityKey[]
    /** 真实来源：backend = 现有 generation/embedding 配置；local = 本地暂存 */
    origin: 'backend' | 'local'
}

export interface FnBinding {
    modelId?: string
    params: Partial<Record<ParamKey, string>>
}

const POOL_KEY = 'cs-model-pool'
const BINDING_KEY = 'cs-fn-bindings'
const DEFAULTS_KEY = 'cs-cap-defaults'

export function loadLocalPool(): PoolEntry[] {
    try {
        return JSON.parse(localStorage.getItem(POOL_KEY) || '[]') as PoolEntry[]
    } catch {
        return []
    }
}
export function saveLocalPool(entries: PoolEntry[]) {
    localStorage.setItem(POOL_KEY, JSON.stringify(entries))
}
export function loadBindings(): Record<string, FnBinding> {
    try {
        return JSON.parse(localStorage.getItem(BINDING_KEY) || '{}') as Record<string, FnBinding>
    } catch {
        return {}
    }
}
export function saveBindings(bindings: Record<string, FnBinding>) {
    localStorage.setItem(BINDING_KEY, JSON.stringify(bindings))
}
export function loadCapDefaults(): Partial<Record<CapabilityKey, string>> {
    try {
        return JSON.parse(localStorage.getItem(DEFAULTS_KEY) || '{}') as Partial<Record<CapabilityKey, string>>
    } catch {
        return {}
    }
}
export function saveCapDefaults(defaults: Partial<Record<CapabilityKey, string>>) {
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify(defaults))
}
