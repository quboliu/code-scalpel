'use client'

import { FileCode2, FileText, Folder, Hash, Image as ImageIcon } from 'lucide-react'
import {
    fetchCodesetCandidates,
    fetchDiagramSetCandidates,
    fetchProjectFileCandidates,
    fetchProjectSymbolCandidates,
} from '@/components/composer'
import type { ComposerRegistry, ReferenceKindConfig } from '@/components/composer'

/**
 * codeRegistry — the code-agent surface's capability registry for the shared
 * Composer (ADR 0015 §三 + §六 + 03-design §B；切片 4 + 切片 5).
 *
 *  - `@` referenceKinds: codeset / diagram_set (+ symbol / file 当有 projectId 时)。
 *    The code agent references repos (codesets) + diagrams; it does NOT offer
 *    writing_paradigm / diagram_paradigm (filtered by surface, §六 — doc / draw
 *    concerns). symbol / file 依赖当前 codeset 上下文（projectId），仅在该上下文
 *    存在时注册，候选源复用 graph catalog / files tree（切片 5，无新后端端点）。
 *  - `/` commands: a few built-in 转控 (clear) + skill-backed domain commands
 *    merged in at runtime via skillCommandQuery (target_type=codeset).
 *
 * Candidate fetchers normalise each kind's endpoint to the §A.3 `{items}` shape.
 */

type BuildOpts = {
    /** Localised labels (caller passes t('composer.kind.*') / t('agent.cmd.*')). */
    labels: {
        codeset: string
        diagramSet: string
        symbol: string
        file: string
        cmdClear: string
    }
    /** 当前 codeset / project id；提供时启用 symbol / file 真候选源。 */
    projectId?: string
    /** Built-in command handlers wired by AgentPage (return true = consumed). */
    onClear?: () => void | boolean
}

const iconCls = 'h-3.5 w-3.5 text-muted-foreground'

export function buildCodeRegistry(opts: BuildOpts): ComposerRegistry {
    const { labels, projectId } = opts

    // symbol / file 仅在有 projectId（当前 codeset 上下文）时接通真候选源。
    const codeKinds: ReferenceKindConfig[] = projectId
        ? [
              {
                  kind: 'symbol',
                  label: labels.symbol,
                  icon: <Hash className={iconCls} />,
                  fetch: (query) => fetchProjectSymbolCandidates(projectId, query),
              },
              {
                  kind: 'file',
                  label: labels.file,
                  icon: <FileText className={iconCls} />,
                  fetch: (query) => fetchProjectFileCandidates(projectId, query),
              },
          ]
        : []

    return {
        referenceKinds: [
            {
                kind: 'codeset',
                label: labels.codeset,
                icon: <Folder className={iconCls} />,
                fetch: fetchCodesetCandidates,
            },
            {
                kind: 'diagram_set',
                label: labels.diagramSet,
                icon: <ImageIcon className={iconCls} />,
                fetch: fetchDiagramSetCandidates,
            },
            ...codeKinds,
        ],
        commands: [
            {
                builtin: 'clear',
                name: 'clear',
                description: labels.cmdClear,
                icon: <FileCode2 className={iconCls} />,
                run: opts.onClear,
            },
        ],
        // `/` 领域命令来源：code skills（target_type=codeset，scope=available；§A.4）。
        skillCommandQuery: { targetType: 'codeset' },
    }
}
