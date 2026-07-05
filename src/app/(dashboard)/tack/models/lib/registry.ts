import { Bot, BookOpen, Brain, Contact, Eye, Files, FileSearch, Highlighter, Languages, Library, Map, MessagesSquare, Network, PenTool, Repeat, Share2, Shapes, ShieldAlert, Sparkles, type LucideIcon } from 'lucide-react'

// 模型页注册表（task 202607050155 追加轮）：能力 / 参数 / 功能点三张表。
// 功能点清单来自后端真实调用点扫描（CompletionProvider/Embed 消费方逐包核对），
// 拒绝「文本生成」式宽泛分类。新增功能点 = 追加一条 FUNCTION_POINTS。

export type CapabilityKey = 'chat' | 'embedding' | 'vision' | 'image-gen' | 'stt' | 'tts' | 'tool-use' | 'structured'

// 能力色相（chip=淡底深字；dot=左栏筛选色点）——全站语义一致。
export const CAPABILITIES: Array<{ key: CapabilityKey; zh: string; en: string; chip: string; dot: string }> = [
    { key: 'chat', zh: '对话生成', en: 'Chat', chip: 'border-blue-100 bg-blue-50 text-blue-700', dot: '#2563eb' },
    { key: 'embedding', zh: 'Embedding', en: 'Embedding', chip: 'border-cyan-100 bg-cyan-50 text-cyan-700', dot: '#0891b2' },
    { key: 'vision', zh: '视觉理解', en: 'Vision', chip: 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700', dot: '#c026d3' },
    { key: 'image-gen', zh: '图像生成', en: 'Image gen', chip: 'border-pink-100 bg-pink-50 text-pink-700', dot: '#db2777' },
    { key: 'stt', zh: '语音识别', en: 'Speech-to-text', chip: 'border-amber-100 bg-amber-50 text-amber-700', dot: '#d97706' },
    { key: 'tts', zh: '语音合成', en: 'Text-to-speech', chip: 'border-orange-100 bg-orange-50 text-orange-700', dot: '#ea580c' },
    { key: 'tool-use', zh: '工具调用', en: 'Tool use', chip: 'border-emerald-100 bg-emerald-50 text-emerald-700', dot: '#059669' },
    { key: 'structured', zh: '结构化输出', en: 'Structured', chip: 'border-violet-100 bg-violet-50 text-violet-700', dot: '#7c3aed' },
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
    icon: LucideIcon
    module: { zh: string; en: string; badge: string; dot: string }
    caps: CapabilityKey[]
    params: ParamKey[]
    /** 后端调用点（backend-requests 对账用） */
    source: string
}

// 模块色系统：badge=分节头图标签底色；accent=行左侧色条；dot=左栏色点。
const M = {
    graph: { zh: '图谱', en: 'Graph', badge: 'border-blue-100 bg-blue-50 text-blue-700', dot: '#2563eb' },
    draw: { zh: '绘图', en: 'Draw', badge: 'border-fuchsia-100 bg-fuchsia-50 text-fuchsia-700', dot: '#c026d3' },
    docs: { zh: '文档', en: 'Docs', badge: 'border-sky-100 bg-sky-50 text-sky-700', dot: '#0284c7' },
    profile: { zh: 'Profile', en: 'Profile', badge: 'border-violet-100 bg-violet-50 text-violet-700', dot: '#7c3aed' },
    agent: { zh: 'Agent', en: 'Agent', badge: 'border-emerald-100 bg-emerald-50 text-emerald-700', dot: '#059669' },
    governance: { zh: '治理', en: 'Governance', badge: 'border-amber-100 bg-amber-50 text-amber-700', dot: '#d97706' },
    retrieval: { zh: '检索', en: 'Retrieval', badge: 'border-cyan-100 bg-cyan-50 text-cyan-700', dot: '#0891b2' },
} as const

export const FUNCTION_POINTS: FunctionPoint[] = [
    { key: 'graph.qa', icon: MessagesSquare, zh: '图谱问答（text2cypher）', en: 'Graph Q&A (text2cypher)', module: M.graph, caps: ['chat', 'structured'], params: ['max_timeout', 'max_tokens', 'temperature'], source: 'pkg/api/graph/service.go' },
    { key: 'graph.explain', icon: Share2, zh: '子图解释', en: 'Subgraph explain', module: M.graph, caps: ['chat'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/graph/service.go' },
    { key: 'map.insight', icon: Map, zh: '地图实体解释', en: 'Map entity insight', module: M.graph, caps: ['chat'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/graph/map_geojson.go' },
    { key: 'draw.agent', icon: PenTool, zh: '绘图 Agent 对话', en: 'Draw agent chat', module: M.draw, caps: ['chat', 'tool-use'], params: ['max_timeout', 'max_parallel', 'max_tokens', 'temperature'], source: 'pkg/api/drawchat/service.go' },
    { key: 'draw.vision', icon: Eye, zh: '绘图视觉理解（图像→图表）', en: 'Draw vision (image→diagram)', module: M.draw, caps: ['vision'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/drawchat/vision.go' },
    { key: 'diagram.paradigm', icon: Shapes, zh: '图表范式蒸馏', en: 'Diagram paradigm distill', module: M.draw, caps: ['chat', 'structured'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/diagramparadigm/service.go' },
    { key: 'doc.creation', icon: Files, zh: '文档创作流水线', en: 'Doc creation pipeline', module: M.docs, caps: ['chat', 'structured'], params: ['max_timeout', 'max_parallel', 'max_tokens', 'temperature'], source: 'pkg/api/doccreation/service.go' },
    { key: 'doc.collection', icon: Library, zh: '文档集辅助生成', en: 'Doc collection assist', module: M.docs, caps: ['chat'], params: ['max_timeout', 'max_tokens'], source: 'pkg/api/doccollection/service.go' },
    { key: 'studio.edit', icon: Highlighter, zh: 'Studio 批注编辑', en: 'Studio annotate-edit', module: M.docs, caps: ['chat'], params: ['max_timeout', 'max_tokens', 'temperature'], source: 'pkg/api/studio/edit_service.go' },
    { key: 'generation.profile', icon: Contact, zh: 'Profile 卡生成', en: 'Profile card generation', module: M.profile, caps: ['chat', 'structured'], params: ['max_timeout', 'max_parallel', 'max_tokens'], source: 'pkg/generation/processor.go' },
    { key: 'generation.translate', icon: Languages, zh: 'Profile 中英翻译', en: 'Profile translation', module: M.profile, caps: ['chat'], params: ['max_timeout', 'max_tokens'], source: 'pkg/generation/orchestrator.go' },
    { key: 'agent.session', icon: Bot, zh: 'Code Agent 主循环', en: 'Code agent loop', module: M.agent, caps: ['chat', 'tool-use'], params: ['max_timeout', 'max_parallel', 'max_tokens', 'context_window', 'retries'], source: 'pkg/agent' },
    { key: 'routine.agentic', icon: Repeat, zh: 'Agentic 定时例程', en: 'Agentic routines', module: M.agent, caps: ['chat', 'tool-use'], params: ['max_timeout', 'max_parallel'], source: 'pkg/agent (routine runner)' },
    { key: 'cody.chat', icon: Sparkles, zh: 'Cody 助手对话', en: 'Cody assistant', module: M.agent, caps: ['chat'], params: ['max_timeout', 'max_tokens', 'temperature'], source: 'pkg/api (cody/advisor)' },
    { key: 'dlp.review', icon: ShieldAlert, zh: 'DLP 敏感信息复审', en: 'DLP LLM review', module: M.governance, caps: ['chat', 'structured'], params: ['max_timeout', 'max_parallel'], source: 'pkg/dlp/llm_reviewer.go' },
    { key: 'lexicon.normalize', icon: BookOpen, zh: '术语归一化', en: 'Lexicon normalize', module: M.governance, caps: ['chat', 'structured'], params: ['max_timeout', 'max_parallel'], source: 'pkg/lexicon/normalizer.go' },
    { key: 'retrieval.entity', icon: FileSearch, zh: '实体语义检索向量化', en: 'Entity retrieval embedding', module: M.retrieval, caps: ['embedding'], params: ['max_timeout', 'max_parallel'], source: 'pkg/rag' },
    { key: 'memory.embed', icon: Brain, zh: '记忆向量化', en: 'Memory embedding', module: M.retrieval, caps: ['embedding'], params: ['max_timeout'], source: 'pkg/memory' },
    { key: 'diagram.embed', icon: Network, zh: '图表检索向量化', en: 'Diagram embedding', module: M.retrieval, caps: ['embedding'], params: ['max_timeout'], source: 'pkg/diagramsets' },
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
