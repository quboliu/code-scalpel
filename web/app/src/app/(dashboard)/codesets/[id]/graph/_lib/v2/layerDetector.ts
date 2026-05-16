// 移植自 Understand-Anything 原型 packages/core/src/analyzer/layer-detector.ts
// 启发式：按文件夹 / 节点名关键字识别架构层（API / Service / Data / UI / ...）。
//
// Go-friendly：原 patterns 主要面向 JS/TS 项目，这里追加 Go 常见目录
// （cmd / internal / pkg / handler / repo / db / store / api）。
import type { KGNode } from '../types'
import { getNodeFilePath } from '../buildFileTree'

export interface LayerDef {
    id: string
    name: string
    description: string
    patterns: string[]
    /** ProjectOverview 卡片上的色环（用我们 P1 token）*/
    accent: string
}

export const LAYER_DEFS: LayerDef[] = [
    {
        id: 'layer:api',
        name: 'API Layer',
        description: 'HTTP / RPC 入口、路由、handler',
        patterns: ['routes', 'router', 'handler', 'controller', 'endpoint', 'api', 'rpc', 'grpc', 'rest'],
        accent: 'var(--color-node-endpoint)',
    },
    {
        id: 'layer:service',
        name: 'Service Layer',
        description: '业务逻辑、用例编排',
        patterns: ['service', 'usecase', 'use-case', 'business', 'manager', 'orchestrator'],
        accent: 'var(--color-node-service)',
    },
    {
        id: 'layer:data',
        name: 'Data Layer',
        description: '数据模型、存储、仓储',
        patterns: ['model', 'entity', 'schema', 'database', 'db', 'migration', 'repository', 'repo', 'store', 'persistence', 'storage', 'dao'],
        accent: 'var(--color-node-table)',
    },
    {
        id: 'layer:ui',
        name: 'UI Layer',
        description: '用户界面组件、视图',
        patterns: ['component', 'view', 'page', 'screen', 'layout', 'widget', 'ui', 'frontend'],
        accent: 'var(--color-node-document)',
    },
    {
        id: 'layer:middleware',
        name: 'Middleware Layer',
        description: '中间件、拦截器、过滤器',
        patterns: ['middleware', 'interceptor', 'guard', 'filter', 'pipe'],
        accent: 'var(--color-node-pipeline)',
    },
    {
        id: 'layer:infra',
        name: 'Infrastructure Layer',
        description: '基础设施、配置、客户端',
        patterns: ['infra', 'infrastructure', 'config', 'client', 'transport', 'network'],
        accent: 'var(--color-node-resource)',
    },
    {
        id: 'layer:util',
        name: 'Utility Layer',
        description: '工具、辅助、共享',
        patterns: ['util', 'utils', 'helper', 'common', 'shared', 'lib'],
        accent: 'var(--color-node-module)',
    },
    {
        id: 'layer:cmd',
        name: 'Entrypoints',
        description: 'CLI / main / 启动入口',
        patterns: ['cmd', 'main', 'entrypoint', 'bin'],
        accent: 'var(--color-node-concept)',
    },
]

/** 节点的 layerId。null 表示无法判定。*/
export function detectNodeLayer(node: KGNode): string | null {
    const filePath = getNodeFilePath(node)
    const packageName = node.package?.toLowerCase() ?? ''
    const label = (node.label || '').toLowerCase()
    const searchSpace = `${(filePath || '').toLowerCase()} ${packageName} ${label}`

    for (const layer of LAYER_DEFS) {
        for (const pattern of layer.patterns) {
            // 用 word-boundary-ish 匹配：让 "store" 不会匹配到 "restore"
            const re = new RegExp(`(^|[/_\\-\\s\\.])${pattern}($|[/_\\-\\s\\.])`)
            if (re.test(searchSpace)) return layer.id
        }
    }
    return null
}

/** 节点列表 → 各 layer 内的 nodeIds + ungrouped。*/
export function groupByLayer(nodes: KGNode[]): {
    layers: Array<{ layer: LayerDef; nodeIds: string[] }>
    ungrouped: string[]
} {
    const buckets = new Map<string, string[]>()
    const ungrouped: string[] = []
    for (const node of nodes) {
        const lid = detectNodeLayer(node)
        if (!lid) {
            ungrouped.push(node.id)
            continue
        }
        const arr = buckets.get(lid) ?? []
        arr.push(node.id)
        buckets.set(lid, arr)
    }
    const layers = LAYER_DEFS
        .filter((l) => buckets.has(l.id))
        .map((l) => ({ layer: l, nodeIds: buckets.get(l.id) || [] }))
    return { layers, ungrouped }
}
