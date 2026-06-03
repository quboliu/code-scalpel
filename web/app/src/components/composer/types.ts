// Shared chat Composer types — the registry-driven `@` 引用 / `/` 命令 contract.
//
// Frozen against ADR 0015 + task 202606030216-composer-mention-slash 03-design.md
// §A.1 / §A.2 / §B. The TS literals here MUST stay in lock-step with the Go
// constants in drawchat/dto.go (Track B). Do not rename a kind string without
// changing both sides + the frozen contract section in 03-design.md.

import type { ReactNode } from 'react'

/**
 * Canonical resource kinds that a `@` reference can point at (ADR 0015 §六).
 *  - codeset           → Project (整个仓库；后端走检索句柄而非 inline)
 *  - diagram_set       → DiagramSet（图集）
 *  - document          → Document（文档 / 用户口语「文章」）
 *  - writing_paradigm  → DocumentTemplate（写作范式 / 「模板」）
 *  - diagram_paradigm  → DiagramTemplate（图范式）
 *
 * symbol / file are deliberately NOT in v1 (depend on codeset analysis).
 */
export type ReferenceKind =
    | 'codeset'
    | 'diagram_set'
    | 'document'
    | 'writing_paradigm'
    | 'diagram_paradigm'

/**
 * A confirmed `@` reference, sent to the backend as a structured attachment
 * (decoupled from the human-readable text). Matches Go `Reference` in
 * drawchat/dto.go: `{kind, id, label?}`.
 *
 * `label` is for log / re-display only — the backend re-derives and does not
 * trust it (per §A.2).
 */
export interface ComposerReference {
    kind: ReferenceKind
    id: string
    label?: string
}

/**
 * A `/` command invocation armed for the next turn (arm-the-turn, ADR 0015 §八).
 *  - skillSlug → skill-backed 领域命令；后端把该 skill 的 prompt 拌进本轮
 *  - builtin   → 纯 UI / 转控内置命令（一般前端自处理，留扩展位）
 * Maps to Go `CommandInvocation` `{skill_slug?, builtin?}`.
 */
export interface ComposerCommand {
    skillSlug?: string
    builtin?: string
}

/** Normalised candidate item returned by every kind's fetcher (§A.3 shape). */
export interface CandidateItem {
    id: string
    name: string
    meta?: {
        engine?: string
        tags?: string[]
        /** Optional one-line subtitle / preview hint surfaced in the popover. */
        sub?: string
        [k: string]: unknown
    }
}

/** Uniform candidate-list response shape (§A.3). */
export interface CandidateList {
    items: CandidateItem[]
}

/** Query passed to a kind's candidate fetcher. */
export interface CandidateQuery {
    q: string
    /** Engine filter (only meaningful for diagram_set / diagram_paradigm on draw). */
    engine?: string
    pageSize?: number
}

/**
 * Per-kind config injected by each surface's registry. The Composer itself
 * does not hard-code any menu — a surface declares which kinds it can `@`,
 * each with its own fetcher + icon + group label.
 */
export interface ReferenceKindConfig {
    kind: ReferenceKind
    /** Group / section label shown in the inline popover (already localised). */
    label: string
    icon?: ReactNode
    /** Normalised candidate fetcher (debounced + scope=mine handled in useCandidates). */
    fetch: (query: CandidateQuery) => Promise<CandidateList>
}

/** A statically-registered built-in `/` command (pure UI / 转控). */
export interface CommandConfig {
    /** Builtin id, e.g. `clear` / `web` / `fullscreen`. */
    builtin: string
    /** Trigger text shown after `/`, e.g. `clear`. */
    name: string
    description?: string
    icon?: ReactNode
    /**
     * 内置命令选中即执行（ADR 0015 §八）。返回 true 表示已消费（清空 `/` 状态、
     * 不落模式 chip）；返回 false / undefined 时按 arm-the-turn 落 chip。
     */
    run?: () => void | boolean
}

/** Skill 分类（与后端 `Skill.category` 对齐，ADR 0015 §三-bis 分组依据）。 */
export type SkillCategory = 'analysis' | 'generation' | 'exploration' | 'custom'

/**
 * Skill-backed `/` command, fetched at runtime per §A.4 and merged with the
 * static built-ins in the popover.
 *
 * `category` / `targetType` 用于共享 Composer 的「分组 + 页相关排序」
 * （ADR 0015 §三-bis）：分组按 category，排序把 targetType 与当前表面
 * (`skillCommandQuery.targetType`) 匹配者提前。两者由后端 `Skill` 透传。
 */
export interface SkillCommand {
    slug: string
    name: string
    description?: string
    category?: SkillCategory
    /** 后端 `Skill.target_type`；用于页相关排序。 */
    targetType?: string
}

/** Per-surface query for the skill-command list endpoint (§A.4). */
export interface SkillCommandQuery {
    targetType: string
    engine?: string
}

/**
 * The injected capability registry. Each surface (draw / doc / Cody / code-agent)
 * builds its own and passes it to <Composer registry=... />.
 */
export interface ComposerRegistry {
    referenceKinds: ReferenceKindConfig[]
    commands: CommandConfig[]
    skillCommandQuery?: SkillCommandQuery
}
