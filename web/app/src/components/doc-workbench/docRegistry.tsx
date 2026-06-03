'use client'

import { FileText, FolderGit2, MessageSquarePlus, Workflow } from 'lucide-react'
import { api } from '@/lib/api'
import type { CandidateList, ComposerRegistry } from '@/components/composer'

/**
 * docRegistry —— doc 创作助手副栏（DocAiRail）的能力注册表（ADR 0015 §三 + 03 §B，切片 2）。
 *
 *  - `@` referenceKinds: codeset / diagram_set / writing_paradigm。
 *    doc 表面 **不含** diagram_paradigm（那是 draw 专属，§六 按表面过滤），也不含
 *    document（不在本切片 scope）。
 *  - `/` commands: 内置转控（/clear 清空对话）+ doc skill（运行时经 skillCommandQuery
 *    `target_type=document`、无 engine 合并进来）。
 *
 * 候选 fetcher 复用 slice-1 已就绪的 api.composer.candidates*，并归一到 §A.3 的
 * `{items:[{id,name,meta}]}` 形状。注意：writing_paradigm 候选来自
 * /doc-creation/templates，其 id 即 **template version id**（与既有
 * DocContextValue.template.id 语义一致），直接映射 document_template_version_id。
 */

type BuildOpts = {
    /** 本地化标签（caller 传 t('composer.kind.*') / t('workbench.doc.cmd.*')）。 */
    labels: {
        codeset: string
        diagramSet: string
        writingParadigm: string
        cmdClear: string
    }
    /** /clear 内置转控处理器（返回 true = 已消费，不落 chip）。 */
    onClear?: () => void | boolean
}

const iconCls = 'h-3.5 w-3.5 text-muted-foreground'

export function buildDocRegistry(opts: BuildOpts): ComposerRegistry {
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
                icon: <Workflow className={iconCls} />,
                fetch: async ({ q, pageSize }): Promise<CandidateList> => {
                    // doc 表面不按 engine 过滤图集（可引用任意自有图集）。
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
                kind: 'writing_paradigm',
                label: labels.writingParadigm,
                icon: <FileText className={iconCls} />,
                fetch: async ({ q, pageSize }): Promise<CandidateList> => {
                    const res = await api.composer.candidatesWritingParadigm({ q, page_size: pageSize ?? 8 })
                    return {
                        items: (res.templates ?? []).map((tpl) => ({
                            // id = template version id（直接映射 document_template_version_id）
                            id: tpl.id,
                            name: `${tpl.template_name} v${tpl.version_no}`,
                            meta: { preview: tpl.body_markdown },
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
        // doc skill：target_type=document，无 engine（§A.4）。
        skillCommandQuery: { targetType: 'document' },
    }
}
