// 6 种 Analysis API 的结果统一归一化成 AnalysisDisplayResult，
// 让 AnalysisPanel 用单一 UI 渲染所有分析结果。
import type {
    AnalysisCallerInfo,
    AnalysisImpactReport,
    AnalysisImplementor,
    AnalysisInterfaceInfo,
    AnalysisFieldAccess,
    AnalysisEntity,
} from '@/lib/api'

export type AnalysisKind = 'callers' | 'callees' | 'impact' | 'implementations' | 'interfacesOf' | 'fieldAccess'

export interface DisplayItem {
    /** 节点稳定 id（用于跳转：先按 id 找，找不到再按 qualified_name fallback）*/
    id?: string
    /** qualified_name（兜底用于跳转）*/
    qualifiedName?: string
    name: string
    kind?: string
    file?: string
    line?: number
    extra?: string  // 调用深度 / 实现方式等次要信息
}

export interface DisplaySection {
    label: string
    items: DisplayItem[]
}

export interface AnalysisDisplayResult {
    kind: AnalysisKind
    /** 整个分析的标题（如 "Callers of DoubleValue"）*/
    title: string
    /** 副标题（统计 / 元信息）*/
    subtitle?: string
    sections: DisplaySection[]
    isEmpty: boolean
}

const LABEL_ZH: Record<AnalysisKind, string> = {
    callers: '调用者',
    callees: '被调用者',
    impact: '影响范围',
    implementations: '实现者',
    interfacesOf: '实现的接口',
    fieldAccess: '字段访问',
}
const LABEL_EN: Record<AnalysisKind, string> = {
    callers: 'Callers',
    callees: 'Callees',
    impact: 'Impact',
    implementations: 'Implementations',
    interfacesOf: 'Interfaces',
    fieldAccess: 'Field Access',
}

export function analysisLabel(kind: AnalysisKind, locale: string): string {
    return locale === 'zh' ? LABEL_ZH[kind] : LABEL_EN[kind]
}

function entityToItem(e: AnalysisEntity): DisplayItem {
    return {
        id: e.id,
        qualifiedName: e.qualified_name,
        name: e.qualified_name || e.name,
        kind: e.kind,
        file: e.file,
        line: e.start_line,
    }
}

function callerInfoToItem(c: AnalysisCallerInfo): DisplayItem {
    return {
        id: c.id,
        name: c.name,
        kind: c.kind,
        file: c.file,
        line: c.start_line,
        extra: c.depth > 0 ? `depth ${c.depth}` : undefined,
    }
}

export function normalizeCallers(data: AnalysisCallerInfo[] | null | undefined, nodeName: string, locale: string): AnalysisDisplayResult {
    const zh = locale === 'zh'
    const arr = data ?? []
    return {
        kind: 'callers',
        title: zh ? `${nodeName} 的调用者` : `Callers of ${nodeName}`,
        subtitle: zh ? `${arr.length} 个调用者` : `${arr.length} caller(s)`,
        sections: arr.length > 0 ? [{ label: zh ? '调用者' : 'Callers', items: arr.map(callerInfoToItem) }] : [],
        isEmpty: arr.length === 0,
    }
}

export function normalizeCallees(data: AnalysisCallerInfo[] | null | undefined, nodeName: string, locale: string): AnalysisDisplayResult {
    const zh = locale === 'zh'
    const arr = data ?? []
    return {
        kind: 'callees',
        title: zh ? `${nodeName} 调用了` : `Called by ${nodeName}`,
        subtitle: zh ? `${arr.length} 个被调用者` : `${arr.length} callee(s)`,
        sections: arr.length > 0 ? [{ label: zh ? '被调用者' : 'Callees', items: arr.map(callerInfoToItem) }] : [],
        isEmpty: arr.length === 0,
    }
}

export function normalizeImpact(data: AnalysisImpactReport | null | undefined, nodeName: string, locale: string): AnalysisDisplayResult {
    const zh = locale === 'zh'
    const d = data ?? ({} as AnalysisImpactReport)
    const sections: DisplaySection[] = []
    if (d.direct_callers?.length) {
        sections.push({ label: zh ? '直接调用者' : 'Direct callers', items: d.direct_callers.map(entityToItem) })
    }
    if (d.transitive_callers?.length) {
        sections.push({ label: zh ? '传递调用者' : 'Transitive callers', items: d.transitive_callers.map(callerInfoToItem) })
    }
    if (d.implementors?.length) {
        sections.push({ label: zh ? '实现者' : 'Implementors', items: d.implementors.map(entityToItem) })
    }
    if (d.readers?.length) {
        sections.push({ label: zh ? '读取者' : 'Readers', items: d.readers.map(entityToItem) })
    }
    if (d.writers?.length) {
        sections.push({ label: zh ? '写入者' : 'Writers', items: d.writers.map(entityToItem) })
    }
    const total = sections.reduce((sum, s) => sum + s.items.length, 0)
    return {
        kind: 'impact',
        title: zh ? `${nodeName} 的影响范围` : `Impact of ${nodeName}`,
        subtitle: (zh ? `${total} 处受影响 · ${d.affected_packages?.length || 0} 个包` : `${total} affected · ${d.affected_packages?.length || 0} package(s)`),
        sections,
        isEmpty: total === 0,
    }
}

export function normalizeImplementations(data: AnalysisImplementor[] | null | undefined, nodeName: string, locale: string): AnalysisDisplayResult {
    const zh = locale === 'zh'
    const arr = data ?? []
    const items: DisplayItem[] = arr.map(d => ({
        id: d.type_id,
        name: d.type_name,
        kind: d.kind,
        file: d.file,
        line: d.start_line,
        extra: d.via_pointer ? (zh ? '通过指针' : 'via pointer') : undefined,
    }))
    return {
        kind: 'implementations',
        title: zh ? `${nodeName} 的实现者` : `Implementations of ${nodeName}`,
        subtitle: zh ? `${items.length} 个实现` : `${items.length} implementor(s)`,
        sections: items.length > 0 ? [{ label: zh ? '实现者' : 'Implementors', items }] : [],
        isEmpty: items.length === 0,
    }
}

export function normalizeInterfacesOf(data: AnalysisInterfaceInfo[] | null | undefined, nodeName: string, locale: string): AnalysisDisplayResult {
    const zh = locale === 'zh'
    const arr = data ?? []
    const items: DisplayItem[] = arr.map(d => ({
        id: d.interface_id,
        name: d.interface_name,
        kind: 'Interface',
        file: d.file,
        extra: d.method_count ? `${d.method_count} ${zh ? '个方法' : 'methods'}` : undefined,
    }))
    return {
        kind: 'interfacesOf',
        title: zh ? `${nodeName} 实现的接口` : `Interfaces of ${nodeName}`,
        subtitle: zh ? `${items.length} 个接口` : `${items.length} interface(s)`,
        sections: items.length > 0 ? [{ label: zh ? '接口' : 'Interfaces', items }] : [],
        isEmpty: items.length === 0,
    }
}

export function normalizeFieldAccess(data: AnalysisFieldAccess | null | undefined, nodeName: string, locale: string): AnalysisDisplayResult {
    const zh = locale === 'zh'
    const d = data ?? ({} as AnalysisFieldAccess)
    const sections: DisplaySection[] = []
    if (d.readers?.length) {
        sections.push({ label: zh ? '读取者' : 'Readers', items: d.readers.map(entityToItem) })
    }
    if (d.writers?.length) {
        sections.push({ label: zh ? '写入者' : 'Writers', items: d.writers.map(entityToItem) })
    }
    const total = sections.reduce((s, sec) => s + sec.items.length, 0)
    return {
        kind: 'fieldAccess',
        title: zh ? `${nodeName} 的字段访问` : `Field access of ${nodeName}`,
        subtitle: zh ? `${d.readers?.length || 0} 读 / ${d.writers?.length || 0} 写` : `${d.readers?.length || 0} read / ${d.writers?.length || 0} write`,
        sections,
        isEmpty: total === 0,
    }
}
