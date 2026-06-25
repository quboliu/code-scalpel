'use client'

import { FileText, FolderGit2, Image as ImageIcon, MessageSquarePlus, Palette, Workflow } from 'lucide-react'
import {
    fetchCodesetCandidates,
    fetchDiagramParadigmCandidates,
    fetchDiagramSetWithBuiltinCandidates,
    fetchDocumentCandidates,
    fetchMyMarkdownFileCandidates,
    fetchWritingParadigmCandidates,
} from '@/components/composer'
import type { ComposerRegistry } from '@/components/composer'

/**
 * codyRegistry —— 全局总 agent Cody 的能力注册表（ADR 0015 §三-bis，切片 3）。
 *
 * 关键决策（推翻初稿「按路由切注册表」）：Cody 不属于任何工具，是悬浮于所有页之上
 * 的**那一个**助手，工具集必须**稳定一致**。因此：
 *   - `@` referenceKinds = 稳定全集（codeset / diagram_set / document /
 *     writing_paradigm / diagram_paradigm / file），**不按路由增删**。
 *     diagram_set 额外包含平台 builtin 图集；file 只包含当前用户拥有的
 *     codeset Space markdown 文件。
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
        file: string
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
                fetch: fetchCodesetCandidates,
            },
            {
                kind: 'diagram_set',
                label: labels.diagramSet,
                icon: <ImageIcon className={iconCls} />,
                // Cody 不按 engine 过滤。除自有图集外，平台 builtin 图集是系统资源；
                // 不包含他人 published 图集，避免绕过 ADR 0015 Fork-first。
                fetch: fetchDiagramSetWithBuiltinCandidates,
            },
            {
                kind: 'file',
                label: labels.file,
                icon: <FileText className={iconCls} />,
                fetch: fetchMyMarkdownFileCandidates,
            },
            {
                kind: 'document',
                label: labels.document,
                icon: <FileText className={iconCls} />,
                fetch: fetchDocumentCandidates,
            },
            {
                kind: 'writing_paradigm',
                label: labels.writingParadigm,
                icon: <Workflow className={iconCls} />,
                // id = template version id（与 §A.1 一致）。
                fetch: fetchWritingParadigmCandidates,
            },
            {
                kind: 'diagram_paradigm',
                label: labels.diagramParadigm,
                icon: <Palette className={iconCls} />,
                // Cody 不限引擎——列全部自有/系统图范式。
                fetch: fetchDiagramParadigmCandidates,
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
