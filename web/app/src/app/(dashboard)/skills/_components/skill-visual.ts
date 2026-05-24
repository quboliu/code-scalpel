// Task 202605240737-skills-module-redesign：把 skill 的视觉锚点决策从 SkillCard 抽出。
// 决策优先级（与 design 03-design.md Q1 一致）：
//   1. skill.icon (单字符 emoji，若有)
//   2. category 默认 lucide icon
//   3. firstEmoji(name) (从中文/英文 name 抽 emoji)
//   4. category 中文首字
// 选择渲染哪一种由调用方决断（card 用 icon 主导，list 也用 icon 主导以保持一致）。

import type { LucideIcon } from 'lucide-react'
import { Compass, Search, Sparkles, Wand2 } from 'lucide-react'
import { firstEmoji } from '@/lib/tag-color'

export type SkillCategory = 'analysis' | 'generation' | 'exploration' | 'custom' | string

const CATEGORY_ICON: Record<string, LucideIcon> = {
    analysis: Search,
    generation: Wand2,
    exploration: Compass,
    custom: Sparkles,
}

const CATEGORY_LETTER: Record<string, string> = {
    analysis: '分',
    generation: '生',
    exploration: '探',
    custom: '自',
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

/** category → 中文首字（emoji 抽不到时的最后 fallback）。 */
export function getCategoryLetter(category: SkillCategory): string {
    return CATEGORY_LETTER[category] || '•'
}

export type SkillVisualAnchor =
    | { kind: 'emoji'; value: string }
    | { kind: 'icon'; Icon: LucideIcon }
    | { kind: 'letter'; value: string }

/**
 * 给一个 skill 决断「视觉锚点」。
 * preferIcon=true 时优先 lucide icon（卡片 cover / list 缩略块用）。
 * preferIcon=false 时优先 emoji（如果 SkillEditor 头部要用 emoji）。
 */
export function pickSkillAnchor(
    skill: { icon?: string; name: string; category?: string },
    preferIcon = true,
): SkillVisualAnchor {
    const explicitEmoji = (skill.icon || '').trim()
    if (explicitEmoji && !preferIcon) {
        return { kind: 'emoji', value: explicitEmoji }
    }
    if (preferIcon) {
        return { kind: 'icon', Icon: getCategoryIcon(skill.category || 'custom') }
    }
    const e = firstEmoji(skill.name)
    if (e) return { kind: 'emoji', value: e }
    return { kind: 'letter', value: getCategoryLetter(skill.category || 'custom') }
}
