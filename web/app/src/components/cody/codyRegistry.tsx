'use client'

import { FileText, FolderGit2, Image as ImageIcon, MessageSquarePlus, Palette, Workflow } from 'lucide-react'
import { api } from '@/lib/api'
import type { CandidateList, ComposerRegistry, ReferenceKind } from '@/components/composer'

/**
 * codyRegistry —— 全局总 agent Cody 的能力注册表（ADR 0015 §三-bis，切片 3）。
 *
 * 关键决策（推翻初稿「按路由切注册表」）：Cody 不属于任何工具，是悬浮于所有页之上
 * 的**那一个**助手，工具集必须**稳定一致**。因此：
 *   - `@` referenceKinds = **全部** 5 种 owner-scoped kind（codeset / diagram_set /
 *     document / writing_paradigm / diagram_paradigm），**不按路由增删**。
 *   - `/` commands = 内置转控（/clear）+ 全集 skill（`skillCommandQuery.targetType=''`
 *     → 后端 ListSkillsFiltered 空 target_type + scope=available 返回该用户全部可见
 *     skill，跨 code / document / draw 类别）。
 *
 * 真正的「页面感知」放在**默认引用**层（见 Cody.tsx + lib/cody/page-context
 * derivePrimaryReference）：当前页主对象自动预挂成可删的默认 `@` 引用，而非裁剪
 * registry。如此 Cody 更强（任何资源可引、任何 skill 可调）、更可预测（菜单恒定）。
 *
 * 候选 fetcher 复用 slice-1 已就绪的 api.composer.candidates*，归一到 §A.3
 * `{items:[{id,name,meta}]}` 形状。
 */

type BuildOpts = {
    /** 本地化标签（caller 传 t('composer.kind.*') / t('cody.cmd.*')）。 */
    labels: {
        codeset: string
        diagramSet: string
        document: string
        writingParadigm: string
        diagramParadigm: string
        cmdClear: string
    }
    /** /clear 内置转控处理器（返回 true = 已消费，不落 chip）。 */
    onClear?: () => void | boolean
}

const iconCls = 'h-3.5 w-3.5 text-muted-foreground'

export function buildCodyRegistry(opts: BuildOpts): ComposerRegistry {
    const { labels } = opts
    return {
        referenceKinds: [
            {
                kind: 'codeset',
                label: labels.codeset,
                icon: <FolderGit2 className={iconCls} />,
                fetch: async ({ q, pageSize }): Promise<CandidateList> => {
                    const res = await api.composer.candidatesCodeset({ q, page_size: pageSize ?? 8 })
                    return {
                        items: (res.projects ?? []).map((p) => ({
                            id: p.id,
                            name: p.name,
                            meta: { sub: p.language ?? undefined, description: p.description || undefined },
                        })),
                    }
                },
            },
            {
                kind: 'diagram_set',
                label: labels.diagramSet,
                icon: <ImageIcon className={iconCls} />,
                fetch: async ({ q, pageSize }): Promise<CandidateList> => {
                    // Cody 不按 engine 过滤——可引用任意自有图集。
                    const res = await api.composer.candidatesDiagramSet({ q, page_size: pageSize ?? 8 })
                    return {
                        items: (res.items ?? []).map((d) => ({
                            id: d.id,
                            name: d.name,
                            meta: {
                                engine: d.engine,
                                thumbnail: d.thumbnail,
                                source: d.source,
                                description: d.summary || d.description,
                            },
                        })),
                    }
                },
            },
            {
                kind: 'document',
                label: labels.document,
                icon: <FileText className={iconCls} />,
                fetch: async ({ q, pageSize }): Promise<CandidateList> => {
                    const res = await api.composer.candidatesDocument({ q, page_size: pageSize ?? 8 })
                    return {
                        items: (res.documents ?? []).map((d) => ({
                            id: d.id,
                            name: d.title,
                            meta: { preview: d.markdown, count: d.word_count },
                        })),
                    }
                },
            },
            {
                kind: 'writing_paradigm',
                label: labels.writingParadigm,
                icon: <Workflow className={iconCls} />,
                fetch: async ({ q, pageSize }): Promise<CandidateList> => {
                    const res = await api.composer.candidatesWritingParadigm({ q, page_size: pageSize ?? 8 })
                    return {
                        items: (res.templates ?? []).map((tpl) => ({
                            // id = template version id（与 §A.1 一致）
                            id: tpl.id,
                            name: `${tpl.template_name} v${tpl.version_no}`,
                            meta: { preview: tpl.body_markdown },
                        })),
                    }
                },
            },
            {
                kind: 'diagram_paradigm',
                label: labels.diagramParadigm,
                icon: <Palette className={iconCls} />,
                fetch: async ({ q, pageSize }): Promise<CandidateList> => {
                    // Cody 不限引擎——列全部自有/系统图范式。
                    const res = await api.composer.candidatesDiagramParadigm({ q, page_size: pageSize ?? 8 })
                    return {
                        items: (res.paradigms ?? []).map((p) => ({
                            id: p.id,
                            name: p.name,
                            meta: { engine: p.engine, sub: p.description, description: p.description },
                        })),
                    }
                },
            },
        ],
        commands: [
            {
                builtin: 'clear',
                name: 'clear',
                description: labels.cmdClear,
                icon: <MessageSquarePlus className={iconCls} />,
                run: opts.onClear,
            },
        ],
        // 全集 skill：空 target_type → 后端返回该用户跨类别全部可见 skill（§A.4 + §三-bis）。
        skillCommandQuery: { targetType: '' },
    }
}

/** 候选 fetcher 映射表，供 Cody 给默认引用回填友好 label（按 kind 单条查名）。 */
export async function fetchReferenceLabel(kind: ReferenceKind, id: string): Promise<string | null> {
    try {
        switch (kind) {
            case 'codeset': {
                const res = await api.composer.candidatesCodeset({ page_size: 50 })
                return res.projects?.find((p) => p.id === id)?.name ?? null
            }
            case 'diagram_set': {
                const res = await api.composer.candidatesDiagramSet({ page_size: 50 })
                return res.items?.find((d) => d.id === id)?.name ?? null
            }
            case 'document': {
                const res = await api.composer.candidatesDocument({ page_size: 50 })
                return res.documents?.find((d) => d.id === id)?.title ?? null
            }
            default:
                return null
        }
    } catch {
        return null
    }
}
