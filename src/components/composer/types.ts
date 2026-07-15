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
 *  - symbol            → 某 codeset 内的代码符号（函数/类型/…，来自 graph catalog）
 *  - file              → 某 codeset 内的文件（来自 files/tree）
 *
 * symbol / file 依赖一个「当前 codeset / projectId」上下文，故只在有该上下文的
 * 表面（code-agent / 页面感知 Cody）注册；draw / doc 无固定 project，不注册
 * （与 §六 按表面过滤一致）。本轮前端先接通真候选源（graph catalog / files tree），
 * 选中可落 tray、meta 带 file:line 供展示；后端 resolver 不强依赖（加法式）。
 */
export type LegacyReferenceKind =
    | 'codeset'
    | 'diagram_set'
    | 'document'
    | 'writing_paradigm'
    | 'diagram_paradigm'
    | 'symbol'
    | 'file'

/** S4b 双链参照只接受这三类 owner asset。 */
export type ComposerParadigmAssetKind = 'codeset' | 'document' | 'diagram'

/**
 * `paradigm` / `asset` 是 S4b 的新参照契约。旧 kind 仍服务 Cody / code-agent
 * 等 `{kind,id,label}` 引用，两者不可互相改名或折叠。
 */
export type ReferenceKind = LegacyReferenceKind | 'paradigm' | 'asset'

/**
 * A confirmed `@` reference, sent to the backend as a structured attachment
 * (decoupled from the human-readable text). Matches Go `Reference` in
 * drawchat/dto.go: `{kind, id, label?}`.
 *
 * `label` is for log / re-display only — the backend re-derives and does not
 * trust it (per §A.2).
 */
type ComposerReferenceBase = {
    id: string
    label?: string
}

export type LegacyComposerReference = ComposerReferenceBase & {
    kind: LegacyReferenceKind
}

export type ParadigmComposerReference = ComposerReferenceBase & {
    kind: 'paradigm'
}

export type AssetComposerReference = ComposerReferenceBase & {
    kind: 'asset'
    /** UI camelCase；wire serializer 严格投影为 `asset_kind`。 */
    assetKind: ComposerParadigmAssetKind
    /** 由 `/paradigms/by-asset` 的 `total` 得到，仅用于候选/副文案展示。 */
    paradigmCount: number
}

export type ComposerReference =
    | LegacyComposerReference
    | ParadigmComposerReference
    | AssetComposerReference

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
    /**
     * 候选需携带超出 `{kind,id,label}` 的结构化身份时，在此放置完整
     * reference。inline 与 Browse 必须共用同一 converter 消费它。
     */
    reference?: ComposerReference
    meta?: {
        engine?: string
        tags?: string[]
        /** Optional one-line subtitle / preview hint surfaced in the popover. */
        sub?: string
        // ── BrowseModal 深预览字段（切片 5，全部由 fetcher 从候选端点已内联的
        //    字段塞入，零额外 detail API；预览栏按 kind 选择性渲染）。 ──
        /** 缩略图 base64 / url（diagram_set）。 */
        thumbnail?: string
        /** markdown / body 摘要正文（document / writing_paradigm）。 */
        preview?: string
        /** 源码片段（diagram_set 的 source）。 */
        source?: string
        /** 简短描述（codeset / diagram_paradigm / diagram_set）。 */
        description?: string
        /** 数值型副信息，如 word_count。 */
        count?: number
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
    /**
     * 可选的连续 section。不配置时完全沿用旧的 kind round-robin；
     * 配置后候选按 registry 顺序连续渲染，不与其他 section 交错。
     */
    section?: {
        key: string
        label: string
    }
    /** 专用发现面的短 tab 名；省略时回退到 label。 */
    browseLabel?: string
    /** chip 副文案由 surface 的 i18n caller 注入，共享 Composer 不硬编码。 */
    formatReferenceSubtitle?: (reference: ComposerReference) => string | undefined
    /** Normalised candidate fetcher (debounced + scope=mine handled in useCandidates). */
    fetch: (query: CandidateQuery) => Promise<CandidateList>
}

/** S4b 发现面 opt-in；未配置的 registry 仍使用原 BrowseModal。 */
export interface ReferenceBrowserConfig {
    referenceKinds: ReferenceKindConfig[]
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
    referenceBrowser?: ReferenceBrowserConfig
    commands: CommandConfig[]
    skillCommandQuery?: SkillCommandQuery
}
