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

// ── 三 key 一致性快照（localStorage 红线：pool/defaults/bindings 永远整体读写） ──
export interface ModelsSnapshot {
    localPool: PoolEntry[]
    capDefaults: Partial<Record<CapabilityKey, string>>
    bindings: Record<string, FnBinding>
}

export function loadSnapshot(): ModelsSnapshot {
    return { localPool: loadLocalPool(), capDefaults: loadCapDefaults(), bindings: loadBindings() }
}

/** 原子覆盖三处 localStorage（同一调用内顺序写全，不做部分写入）。 */
export function saveSnapshot(snapshot: ModelsSnapshot) {
    saveLocalPool(snapshot.localPool)
    saveCapDefaults(snapshot.capDefaults)
    saveBindings(snapshot.bindings)
}

// 后端真实条目的固定 id 与其能力（page 拼装后端条目时保持同一映射，导入校验据此对账）。
export const BACKEND_ENTRY_IDS = ['backend:generation', 'backend:embedding'] as const
const BACKEND_ENTRY_CAPS: Record<(typeof BACKEND_ENTRY_IDS)[number], CapabilityKey[]> = {
    'backend:generation': ['chat', 'tool-use', 'structured'],
    'backend:embedding': ['embedding'],
}

/** 删除本地条目并同步清理 capDefaults / bindings 中的悬挂引用，返回新快照。 */
export function removeEntryEverywhere(snapshot: ModelsSnapshot, id: string): ModelsSnapshot {
    const localPool = snapshot.localPool.filter((entry) => entry.id !== id)
    const capDefaults: Partial<Record<CapabilityKey, string>> = {}
    for (const [cap, modelId] of Object.entries(snapshot.capDefaults)) {
        if (modelId !== id) capDefaults[cap as CapabilityKey] = modelId
    }
    const bindings: Record<string, FnBinding> = {}
    for (const [fnKey, binding] of Object.entries(snapshot.bindings)) {
        const next: FnBinding = binding.modelId === id ? { ...binding, modelId: undefined } : binding
        if (next.modelId || Object.keys(next.params).length > 0) bindings[fnKey] = next
    }
    return { localPool, capDefaults, bindings }
}

// ── v1 版本化导出 / 导入 ────────────────────────────────────────────────────
export const EXPORT_SCHEMA = 'cs-models-blueprint'
export const EXPORT_VERSION = 1

export interface ModelsExportV1 extends ModelsSnapshot {
    schema: typeof EXPORT_SCHEMA
    version: typeof EXPORT_VERSION
    /** ISO 时间戳 */
    exportedAt: string
}

export function buildExport(snapshot: ModelsSnapshot): ModelsExportV1 {
    return {
        schema: EXPORT_SCHEMA,
        version: EXPORT_VERSION,
        exportedAt: new Date().toISOString(),
        localPool: snapshot.localPool,
        capDefaults: snapshot.capDefaults,
        bindings: snapshot.bindings,
    }
}

export function serializeExport(snapshot: ModelsSnapshot): string {
    return JSON.stringify(buildExport(snapshot), null, 2)
}

export type ImportFailure = 'json' | 'schema' | 'values'
export type ImportResult = { ok: true; snapshot: ModelsSnapshot } | { ok: false; reason: ImportFailure }

const CAPABILITY_KEYS = new Set<string>(CAPABILITIES.map((cap) => cap.key))
const PARAM_KEYS = new Set<string>(Object.keys(PARAM_DEFS))
const FUNCTION_KEYS = new Set<string>(FUNCTION_POINTS.map((fn) => fn.key))

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function knownModelCaps(id: string, pool: PoolEntry[]): CapabilityKey[] | null {
    const local = pool.find((entry) => entry.id === id)
    if (local) return local.caps
    if (id in BACKEND_ENTRY_CAPS) return BACKEND_ENTRY_CAPS[id as (typeof BACKEND_ENTRY_IDS)[number]]
    return null
}

function parsePoolEntry(value: unknown): PoolEntry | null {
    if (!isRecord(value)) return null
    const { id, provider, model, baseUrl, apiKeyMasked, caps } = value
    if (typeof id !== 'string' || !id.trim()) return null
    if (typeof provider !== 'string' || !provider.trim()) return null
    if (typeof model !== 'string' || !model.trim()) return null
    if (baseUrl !== undefined && typeof baseUrl !== 'string') return null
    if (apiKeyMasked !== undefined && typeof apiKeyMasked !== 'string') return null
    if (!Array.isArray(caps) || caps.length === 0) return null
    if (!caps.every((cap) => typeof cap === 'string' && CAPABILITY_KEYS.has(cap))) return null
    return {
        id,
        provider,
        model,
        baseUrl: baseUrl as string | undefined,
        apiKeyMasked: apiKeyMasked as string | undefined,
        caps: caps as CapabilityKey[],
        origin: 'local',
    }
}

/** 解析并校验 v1 导入文件；任何畸形都整体拒绝，调用方不得部分写入。 */
export function parseImport(text: string): ImportResult {
    let raw: unknown
    try {
        raw = JSON.parse(text)
    } catch {
        return { ok: false, reason: 'json' }
    }
    if (!isRecord(raw)) return { ok: false, reason: 'schema' }
    if (raw.schema !== EXPORT_SCHEMA || raw.version !== EXPORT_VERSION) return { ok: false, reason: 'schema' }
    if (typeof raw.exportedAt !== 'string') return { ok: false, reason: 'schema' }
    if (!Array.isArray(raw.localPool) || !isRecord(raw.capDefaults) || !isRecord(raw.bindings)) {
        return { ok: false, reason: 'schema' }
    }

    const localPool: PoolEntry[] = []
    const seenIds = new Set<string>()
    for (const value of raw.localPool) {
        const entry = parsePoolEntry(value)
        if (!entry || seenIds.has(entry.id) || (entry.id in BACKEND_ENTRY_CAPS)) return { ok: false, reason: 'values' }
        seenIds.add(entry.id)
        localPool.push(entry)
    }

    const capDefaults: Partial<Record<CapabilityKey, string>> = {}
    for (const [cap, modelId] of Object.entries(raw.capDefaults)) {
        if (!CAPABILITY_KEYS.has(cap) || typeof modelId !== 'string' || !modelId) return { ok: false, reason: 'values' }
        const caps = knownModelCaps(modelId, localPool)
        if (!caps || !caps.includes(cap as CapabilityKey)) return { ok: false, reason: 'values' }
        capDefaults[cap as CapabilityKey] = modelId
    }

    const bindings: Record<string, FnBinding> = {}
    for (const [fnKey, value] of Object.entries(raw.bindings)) {
        if (!FUNCTION_KEYS.has(fnKey) || !isRecord(value)) return { ok: false, reason: 'values' }
        const { modelId, params } = value
        if (modelId !== undefined) {
            if (typeof modelId !== 'string') return { ok: false, reason: 'values' }
            const modelCaps = knownModelCaps(modelId, localPool)
            if (!modelCaps) return { ok: false, reason: 'values' }
            // 绑定模型的能力必须覆盖该功能点所需的全部能力（与页面下拉候选同一规则）。
            const required = FUNCTION_POINTS.find((fn) => fn.key === fnKey)?.caps ?? []
            if (!required.every((cap) => modelCaps.includes(cap))) return { ok: false, reason: 'values' }
        }
        if (!isRecord(params)) return { ok: false, reason: 'values' }
        const cleanParams: Partial<Record<ParamKey, string>> = {}
        for (const [param, paramValue] of Object.entries(params)) {
            if (!PARAM_KEYS.has(param) || typeof paramValue !== 'string') return { ok: false, reason: 'values' }
            cleanParams[param as ParamKey] = paramValue
        }
        bindings[fnKey] = { modelId: modelId as string | undefined, params: cleanParams }
    }

    return { ok: true, snapshot: { localPool, capDefaults, bindings } }
}

// ── 差异预览（导入确认前展示新增/删除/覆盖数量） ─────────────────────────────
export interface CountDiff {
    added: number
    removed: number
    changed: number
}
export interface ModelsDiff {
    pool: CountDiff
    defaults: CountDiff
    bindings: CountDiff
}

function diffRecords<T>(current: Record<string, T>, next: Record<string, T>): CountDiff {
    const diff: CountDiff = { added: 0, removed: 0, changed: 0 }
    for (const key of Object.keys(next)) {
        if (!(key in current)) diff.added += 1
        else if (JSON.stringify(current[key]) !== JSON.stringify(next[key])) diff.changed += 1
    }
    for (const key of Object.keys(current)) if (!(key in next)) diff.removed += 1
    return diff
}

export function diffSnapshots(current: ModelsSnapshot, next: ModelsSnapshot): ModelsDiff {
    const toPoolRecord = (pool: PoolEntry[]) => Object.fromEntries(pool.map((entry) => [entry.id, entry]))
    return {
        pool: diffRecords(toPoolRecord(current.localPool), toPoolRecord(next.localPool)),
        defaults: diffRecords(current.capDefaults as Record<string, string>, next.capDefaults as Record<string, string>),
        bindings: diffRecords(current.bindings, next.bindings),
    }
}
