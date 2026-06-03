// Shared `/` command 分组 + 页相关排序（ADR 0015 §三-bis）。
//
// 这是 Composer 的**共享能力**：draw / doc / code / Cody 四个表面都通过
// <Composer/> 复用同一份分组排序逻辑，不在任一表面单独 hack。
//
// 不变量（供键盘导航依赖）：
//  - buildCommandRows 返回的是一个**扁平有序数组**，组内顺序即最终渲染顺序；
//    每行带 `groupKey` / `groupLabel`，MentionPopover 在 groupKey 变化处插入组头。
//  - highlight 索引始终是该扁平数组的下标，组头不占索引位 → ↑↓/Enter 行为不变。

import type { ReactNode } from 'react'
import type { CommandConfig, SkillCategory, SkillCommand } from './types'

/** 一行已分组、已排序的 `/` 命令（扁平列表中的一项）。 */
export interface CommandRow {
    /** Stable key + what Composer arms on select. */
    key: string
    name: string
    description?: string
    icon?: ReactNode
    /** 'builtin' executes immediately; 'skill' arms the turn. */
    source: 'builtin' | 'skill'
    /** 分组键（稳定，用于在渲染时判断「组是否切换」+ 取组头文案 key）。 */
    groupKey: string
    /** 已本地化的组头文案。 */
    groupLabel: string
}

/** 内置转控命令固定为一个组，恒排在最前。 */
const BUILTIN_GROUP_KEY = 'builtin'

/**
 * skill category 的稳定展示顺序（页相关命中后的二级排序）。
 * 未知 category 归到末尾。
 */
const CATEGORY_ORDER: SkillCategory[] = ['analysis', 'generation', 'exploration', 'custom']

function categoryRank(c?: SkillCategory): number {
    const i = c ? CATEGORY_ORDER.indexOf(c) : -1
    return i === -1 ? CATEGORY_ORDER.length : i
}

/** 组头文案的 i18n key（内置 + 各 category）。 */
export function groupLabelKey(groupKey: string): string {
    if (groupKey === BUILTIN_GROUP_KEY) return 'composer.command.group.builtin'
    return `composer.command.group.${groupKey}`
}

/**
 * 构建扁平、已分组、已排序的 `/` 命令行。
 *
 * @param builtins        本表面静态内置命令（CommandConfig），按声明序，恒在最前一组
 * @param skills          运行时拉取的 skill 命令
 * @param query           `/` 后的查询片段（小写匹配 name）
 * @param surfaceTarget   当前表面 `skillCommandQuery.targetType`（页相关判据）；Cody 为 ''
 * @param translate       i18n t()，用于组头文案
 */
export function buildCommandRows(args: {
    builtins: CommandConfig[]
    skills: SkillCommand[]
    query: string
    surfaceTarget?: string
    translate: (key: string) => string
}): CommandRow[] {
    const { builtins, skills, query, surfaceTarget, translate } = args
    const q = query.toLowerCase()

    const builtinLabel = translate(groupLabelKey(BUILTIN_GROUP_KEY))
    const builtinRows: CommandRow[] = builtins
        .filter((c) => c.name.toLowerCase().includes(q))
        .map((c) => ({
            key: `builtin:${c.builtin}`,
            name: c.name,
            description: c.description,
            icon: c.icon,
            source: 'builtin' as const,
            groupKey: BUILTIN_GROUP_KEY,
            groupLabel: builtinLabel,
        }))

    const matchedSkills = skills.filter((s) => s.name.toLowerCase().includes(q))

    // 页相关：targetType 与当前表面匹配者为「相关」。Cody（surfaceTarget='')
    // 没有偏好，relevant 恒 false → 退化为纯 category 字母/既有序。
    const isRelevant = (s: SkillCommand): boolean =>
        !!surfaceTarget && !!s.targetType && s.targetType === surfaceTarget

    // 稳定排序：相关优先 → category 顺序 → 原始拉取序（name 兜底）。
    const indexed = matchedSkills.map((s, i) => ({ s, i }))
    indexed.sort((a, b) => {
        const ra = isRelevant(a.s) ? 0 : 1
        const rb = isRelevant(b.s) ? 0 : 1
        if (ra !== rb) return ra - rb
        const ca = categoryRank(a.s.category)
        const cb = categoryRank(b.s.category)
        if (ca !== cb) return ca - cb
        return a.i - b.i
    })

    const skillRows: CommandRow[] = indexed.map(({ s }) => {
        const groupKey = s.category ?? 'custom'
        return {
            key: `skill:${s.slug}`,
            name: s.name,
            description: s.description,
            source: 'skill' as const,
            groupKey,
            groupLabel: translate(groupLabelKey(groupKey)),
        }
    })

    // 内置恒在最前；skill 已在组内排好。由于「相关」可能跨 category 提前，
    // 这里以稳定排序后的 skillRows 的出现顺序定义组的呈现顺序——
    // MentionPopover 只在 groupKey 相邻变化时插组头，故同一 category 被
    // 拆成多段时会重复组头；为避免割裂，按「首次出现的组顺序」再聚合一次。
    const orderedSkillRows = regroupByFirstAppearance(skillRows)

    return [...builtinRows, ...orderedSkillRows]
}

/**
 * 按组「首次出现顺序」把同 groupKey 的行聚到一起，保持组内相对序。
 * 这样即便页相关命中把某 category 的个别行提前，最终每个 category 仍是
 * 一个连续段、组头只出现一次；而「含相关命中的组」因其首行更靠前，整体提前。
 */
function regroupByFirstAppearance(rows: CommandRow[]): CommandRow[] {
    const order: string[] = []
    const buckets = new Map<string, CommandRow[]>()
    for (const r of rows) {
        if (!buckets.has(r.groupKey)) {
            buckets.set(r.groupKey, [])
            order.push(r.groupKey)
        }
        buckets.get(r.groupKey)!.push(r)
    }
    return order.flatMap((k) => buckets.get(k)!)
}
