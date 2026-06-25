// Task 202605240820-skills-remove-cover：cover 已删，原 pickSkillAnchor / getCategoryLetter 等
// 仅服务于 cover 的部分也一并删除。此文件现在只保留 category 标签与 category→icon 映射，
// 用于卡片顶部 category TagPill 内的小 icon 前缀。

import type { LucideIcon } from 'lucide-react'
import { Compass, Search, Sparkles, Wand2 } from 'lucide-react'

export type SkillCategory = 'analysis' | 'generation' | 'exploration' | 'custom' | string

const CATEGORY_ICON: Record<string, LucideIcon> = {
    analysis: Search,
    generation: Wand2,
    exploration: Compass,
    custom: Sparkles,
}

export const CATEGORY_LABELS: Record<string, { label: string }> = {
    analysis: { label: '分析' },
    generation: { label: '生成' },
    exploration: { label: '探索' },
    custom: { label: '自定义' },
}

/** category → lucide icon component；未知 category fallback Sparkles。 */
export function getCategoryIcon(category: SkillCategory): LucideIcon {
    return CATEGORY_ICON[category] || Sparkles
}
