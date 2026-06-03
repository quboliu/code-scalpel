/**
 * Cody 页面感知 —— 路由驱动的页面上下文推导器。
 *
 * 把当前 pathname（+ 可选的页面动态资源）推导成结构化 PageContext，随每次对话
 * 请求带给 advisor，使 Cody 能「知道用户在哪个页面、这个页面能干嘛、有哪些资源」，
 * 并能通过 request_page_action 触发白名单内的页面动作（第一阶段：导航类）。
 *
 * 设计取舍：不要求每个页面手写注册（surface 太大、易漏）。改为集中式 ROUTE_TABLE
 * 把路由 pattern 映射到 module/title/description/actions；codeset 等带 :id 的路由由
 * deriver 注入参数。页面可选地通过 useCodyPageContextStore push 动态资源做增强。
 */

export type PageActionKind = 'navigate' | 'click' | 'custom'

export interface PageActionParamSchema {
    type: string
    description: string
    required?: boolean
}

export interface PageAction {
    /** 唯一动作 id（白名单 key）。agent 调 request_page_action 时传这个。 */
    id: string
    label: string
    /** 给 agent 看的用途说明。 */
    description: string
    kind: PageActionKind
    /** navigate 类的目标路由（可含 :param 占位，由 params 填充）。 */
    to?: string
    params?: Record<string, PageActionParamSchema>
}

export interface PageResource {
    type: string
    id?: string
    name?: string
    [k: string]: unknown
}

export interface PageContext {
    route: string
    module: string
    title: string
    description: string
    resources: PageResource[]
    actions: PageAction[]
}

interface RouteEntry {
    /** 用于匹配 pathname 的正则；位置捕获组按 paramNames 顺序注入到 params。 */
    test: RegExp
    /** test 正则各捕获组对应的参数名（顺序一一对应）。 */
    paramNames?: string[]
    module: string
    title: string
    description: string
    /** 基于路由参数生成动作（动态填充 :id）。 */
    actions: (params: Record<string, string>) => PageAction[]
}

/** codeset 详情页的标准 tab 导航动作（id 形如 codeset.tab.graph）。 */
function codesetTabActions(codesetId: string): PageAction[] {
    const tab = (slug: string, label: string, desc: string): PageAction => ({
        id: `codeset.tab.${slug || 'overview'}`,
        label,
        description: desc,
        kind: 'navigate',
        to: `/codesets/${codesetId}${slug ? '/' + slug : ''}`,
    })
    return [
        tab('', '概览', '回到该 codeset 的概览页（项目摘要、上传入口）'),
        tab('graph', '图谱', '打开代码结构图谱视图'),
        tab('files', '文件', '浏览该 codeset 的源文件'),
        tab('space', '空间', '打开 Space 工作区'),
        tab('qa', '问答', '打开针对该 codeset 的问答页'),
        tab('agent', '智能体', '打开 codeset 级 Agent 分析页'),
        tab('profile', '画像', '查看该 codeset 的复杂度/热力画像'),
        {
            id: 'codeset.list',
            label: '返回 codeset 列表',
            description: '离开当前 codeset，回到 codeset 列表页',
            kind: 'navigate',
            to: '/codesets',
        },
    ]
}

/** 顶层模块互相跳转动作（任何页面都可用的全局导航）。 */
const GLOBAL_NAV_ACTIONS: PageAction[] = [
    { id: 'nav.codesets', label: 'Codesets', description: '前往 Codesets（代码集）列表', kind: 'navigate', to: '/codesets' },
    { id: 'nav.doc-collections', label: '文档集', description: '前往文档集列表', kind: 'navigate', to: '/doc-collections' },
    { id: 'nav.diagram-sets', label: '图集', description: '前往图集列表', kind: 'navigate', to: '/diagram-sets' },
    { id: 'nav.skills', label: '技能', description: '前往技能（Skills）页', kind: 'navigate', to: '/skills' },
    { id: 'nav.tack', label: 'Tack', description: '前往 Tack（工具/工作流/记忆等）页', kind: 'navigate', to: '/tack' },
    { id: 'nav.tasks', label: '任务', description: '前往任务列表页', kind: 'navigate', to: '/tasks' },
    { id: 'nav.workbench', label: '工作台', description: '前往工作台（code/doc/draw）', kind: 'navigate', to: '/workbench' },
]

const ROUTE_TABLE: RouteEntry[] = [
    {
        test: /^\/codesets\/new\/?$/,
        module: 'codeset-new',
        title: '新建 Codeset',
        description: '创建一个新的 codeset（代码集），上传或导入源码以供后续分析。',
        actions: () => [{ id: 'codeset.list', label: '返回列表', description: '取消新建，回到 codeset 列表', kind: 'navigate', to: '/codesets' }],
    },
    {
        test: /^\/codesets\/([^/]+)\/graph(?:\/[^/]+)?\/?$/,
        paramNames: ['codesetId'],
        module: 'codeset-graph',
        title: 'Codeset 图谱',
        description: '当前 codeset 的代码结构图谱视图（包/类/函数及其依赖关系的可视化）。支持探索器、目录、查询、洞察等子视图。',
        actions: (p) => codesetTabActions(p.codesetId),
    },
    {
        test: /^\/codesets\/([^/]+)\/files\/?$/,
        paramNames: ['codesetId'],
        module: 'codeset-files',
        title: 'Codeset 文件',
        description: '当前 codeset 的源文件浏览器。',
        actions: (p) => codesetTabActions(p.codesetId),
    },
    {
        test: /^\/codesets\/([^/]+)\/space(?:\/.*)?$/,
        paramNames: ['codesetId'],
        module: 'codeset-space',
        title: 'Codeset 空间',
        description: '当前 codeset 的 Space 工作区，组织文档/笔记/产出等。',
        actions: (p) => codesetTabActions(p.codesetId),
    },
    {
        test: /^\/codesets\/([^/]+)\/qa\/?$/,
        paramNames: ['codesetId'],
        module: 'codeset-qa',
        title: 'Codeset 问答',
        description: '针对当前 codeset 的问答页，可就该项目的代码提问。',
        actions: (p) => codesetTabActions(p.codesetId),
    },
    {
        test: /^\/codesets\/([^/]+)\/(?:agent|analysis)(?:\/.*)?$/,
        paramNames: ['codesetId'],
        module: 'codeset-agent',
        title: 'Codeset 智能体',
        description: '当前 codeset 的 Agent 分析页，可运行分析卡片/决策牌组、查看分析运行结果。',
        actions: (p) => codesetTabActions(p.codesetId),
    },
    {
        test: /^\/codesets\/([^/]+)\/profile\/?$/,
        paramNames: ['codesetId'],
        module: 'codeset-profile',
        title: 'Codeset 画像',
        description: '当前 codeset 的复杂度/热力画像。',
        actions: (p) => codesetTabActions(p.codesetId),
    },
    {
        test: /^\/codesets\/([^/]+)(?:\/(?:explorer|catalog|query|insights|runs|artifacts|upload))?(?:\/.*)?$/,
        paramNames: ['codesetId'],
        module: 'codeset-detail',
        title: 'Codeset 概览',
        description: '当前 codeset 的概览页：项目摘要、语言、Job 统计与上传入口，以及通往图谱/文件/空间/问答/智能体/画像的各 tab。',
        actions: (p) => codesetTabActions(p.codesetId),
    },
    {
        test: /^\/codesets\/?$/,
        module: 'codesets',
        title: 'Codesets 列表',
        description: 'Codesets（代码集）列表页：浏览、搜索所有项目，可新建 codeset 或点入某个项目。',
        actions: () => [
            { id: 'codeset.new', label: '新建 Codeset', description: '前往新建 codeset 页', kind: 'navigate', to: '/codesets/new' },
        ],
    },
    {
        test: /^\/doc-collections(?:\/.*)?$/,
        module: 'doc-collections',
        title: '文档集',
        description: '文档集页：管理与浏览文档集合及其中的文档。',
        actions: () => [],
    },
    {
        test: /^\/document-templates(?:\/.*)?$/,
        module: 'document-templates',
        title: '文档模板',
        description: '文档模板页：管理文档生成模板。',
        actions: () => [],
    },
    {
        test: /^\/diagram-sets(?:\/.*)?$/,
        module: 'diagram-sets',
        title: '图集',
        description: '图集页：管理与浏览图（diagram）集合。',
        actions: () => [],
    },
    {
        test: /^\/graph-templates(?:\/.*)?$/,
        module: 'graph-templates',
        title: '图模板',
        description: '图模板页：管理图谱生成模板。',
        actions: () => [],
    },
    {
        test: /^\/graph-db(?:\/.*)?$/,
        module: 'graph-db',
        title: '图数据库',
        description: '图数据库页：直接查询/浏览底层知识图谱。',
        actions: () => [],
    },
    {
        test: /^\/skills(?:\/.*)?$/,
        module: 'skills',
        title: '技能',
        description: '技能（Skills）页：浏览、查看、编辑平台提供的 agent 技能。',
        actions: () => [],
    },
    {
        test: /^\/tack(?:\/[^/]+)?(?:\/.*)?$/,
        module: 'tack',
        title: 'Tack',
        description: 'Tack 页：集中管理工具（tools）、工作流（workflows）、技能（skills）、记忆（memory）与 LLM 配置。',
        actions: () => [
            { id: 'tack.tools', label: '工具', description: '前往 Tack 工具子页', kind: 'navigate', to: '/tack/tools' },
            { id: 'tack.workflows', label: '工作流', description: '前往 Tack 工作流子页', kind: 'navigate', to: '/tack/workflows' },
            { id: 'tack.skills', label: '技能', description: '前往 Tack 技能子页', kind: 'navigate', to: '/tack/skills' },
            { id: 'tack.memory', label: '记忆', description: '前往 Tack 记忆子页', kind: 'navigate', to: '/tack/memory' },
            { id: 'tack.llm', label: 'LLM', description: '前往 Tack LLM 配置子页', kind: 'navigate', to: '/tack/llm' },
        ],
    },
    {
        test: /^\/tasks(?:\/[^/]+)?(?:\/.*)?$/,
        module: 'tasks',
        title: '任务',
        description: '任务页：查看所有任务、Agent 任务、服务等运行状态。',
        actions: () => [
            { id: 'tasks.all', label: '全部任务', description: '前往全部任务子页', kind: 'navigate', to: '/tasks/all' },
            { id: 'tasks.agent', label: 'Agent 任务', description: '前往 Agent 任务子页', kind: 'navigate', to: '/tasks/agent' },
            { id: 'tasks.services', label: '服务', description: '前往服务子页', kind: 'navigate', to: '/tasks/services' },
        ],
    },
    {
        test: /^\/workbench(?:\/[^/]+)?(?:\/.*)?$/,
        module: 'workbench',
        title: '工作台',
        description: '工作台：code / doc / draw 三类沉浸式工作区。',
        actions: () => [
            { id: 'workbench.code', label: 'Code 工作台', description: '前往 code 工作台', kind: 'navigate', to: '/workbench/code' },
            { id: 'workbench.doc', label: 'Doc 工作台', description: '前往 doc 工作台', kind: 'navigate', to: '/workbench/doc' },
            { id: 'workbench.draw', label: 'Draw 工作台', description: '前往 draw 工作台', kind: 'navigate', to: '/workbench/draw' },
        ],
    },
    {
        test: /^\/assistant(?:\/.*)?$/,
        module: 'assistant',
        title: '助手',
        description: '助手页。',
        actions: () => [],
    },
]

const FALLBACK: Omit<RouteEntry, 'test'> = {
    module: 'unknown',
    title: 'Code Scalpel',
    description: 'Code Scalpel 平台页面。',
    actions: () => [],
}

/** 把 to 里的 :param 占位用 params 填充。 */
export function resolveActionTarget(to: string, params?: Record<string, unknown>): string {
    if (!params) return to
    return to.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, (_m, key) => {
        const v = params[key]
        return v == null ? `:${key}` : String(v)
    })
}

/**
 * Cody 页面感知「默认引用」推导（ADR 0015 §三-bis，切片 3）。
 *
 * 与 PageContext / 路由限制注册表正交：这是**加法式**的「当前页主对象」，被
 * Cody 自动预挂成可删的默认 `@` 引用（同 code-agent 自动挂 codeset 的 UX）。
 * registry 本身保持稳定全集，绝不按路由增删。
 *
 * 主对象推导规则（其余路由返回 null，即只用稳定 registry，无默认引用）：
 *   - /workbench/draw（hash #diagram=<id> / #load-diagram=<id> 打开了某图）→ @diagram_set:<id>
 *   - /workbench/doc（query ?doc=<id> 打开了某文档）→ @document:<id>
 *   - /codesets/<id>/*（path 段）→ @codeset:<id>
 *
 * 读 window.location 而非仅 pathname：draw 用 hash、doc 用 query 承载当前实体 id，
 * 这两者不进 usePathname()。在 SSR / 无 window 时返回 null（安全降级）。
 */
export type PrimaryReferenceKind = 'codeset' | 'document' | 'diagram_set'

export interface PrimaryReference {
    kind: PrimaryReferenceKind
    id: string
}

export function derivePrimaryReference(pathname: string): PrimaryReference | null {
    if (typeof window === 'undefined') return null

    // /codesets/<id>/* → @codeset:<id>（id 在 path，pathname 即够；排除 /codesets/new）
    const codesetMatch = /^\/codesets\/([^/]+)/.exec(pathname)
    if (codesetMatch && codesetMatch[1] && codesetMatch[1] !== 'new') {
        return { kind: 'codeset', id: codesetMatch[1] }
    }

    // /workbench/draw#diagram=<id> | #load-diagram=<id> → @diagram_set:<id>
    if (/^\/workbench\/draw/.test(pathname)) {
        const raw = window.location.hash.replace(/^#/, '')
        const hashParams = new URLSearchParams(raw)
        const did = hashParams.get('diagram') || hashParams.get('load-diagram')
        if (did) return { kind: 'diagram_set', id: did }
        return null
    }

    // /workbench/doc?doc=<id> → @document:<id>
    if (/^\/workbench\/doc/.test(pathname)) {
        const sp = new URLSearchParams(window.location.search)
        const docId = sp.get('doc')?.trim()
        if (docId) return { kind: 'document', id: docId }
        return null
    }

    return null
}

/**
 * 由 pathname 推导基础 PageContext。extraResources 由页面动态注入（可选）。
 */
export function derivePageContext(
    pathname: string,
    extraResources: PageResource[] = [],
): PageContext {
    let matched: RouteEntry | null = null
    let routeParams: Record<string, string> = {}

    for (const entry of ROUTE_TABLE) {
        const m = entry.test.exec(pathname)
        if (m) {
            matched = entry
            routeParams = {}
            if (entry.paramNames) {
                entry.paramNames.forEach((name, i) => {
                    const v = m[i + 1]
                    if (v != null) routeParams[name] = v
                })
            }
            break
        }
    }

    const base = matched ?? { test: /.*/, ...FALLBACK }
    // 每页动作 = 页面自身动作 + 全局模块导航（让 Cody 能从任意页带用户去任意顶层模块）；
    // 按 id 去重，避免与页面自身动作重复。
    const pageActions = base.actions(routeParams)
    const seen = new Set(pageActions.map((a) => a.id))
    const actions = [...pageActions, ...GLOBAL_NAV_ACTIONS.filter((a) => !seen.has(a.id))]

    const resources: PageResource[] = [...extraResources]
    if (routeParams.codesetId) {
        // 仅当页面未注入更具体的 codeset 资源时，补一个 id-only 占位
        if (!resources.some((r) => r.type === 'codeset')) {
            resources.push({ type: 'codeset', id: routeParams.codesetId })
        }
    }

    return {
        route: pathname,
        module: base.module,
        title: base.title,
        description: base.description,
        resources,
        actions,
    }
}
