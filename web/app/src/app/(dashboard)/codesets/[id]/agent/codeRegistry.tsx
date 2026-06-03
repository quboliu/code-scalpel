'use client'

import { FileCode2, Folder, Image as ImageIcon } from 'lucide-react'
import { api } from '@/lib/api'
import type { CandidateList, ComposerRegistry } from '@/components/composer'

/**
 * codeRegistry — the code-agent surface's capability registry for the shared
 * Composer (ADR 0015 §三 + §六 + 03-design §B；切片 4).
 *
 *  - `@` referenceKinds: codeset / diagram_set. The code agent references repos
 *    (codesets) + diagrams; it does NOT offer writing_paradigm / diagram_paradigm
 *    (filtered by surface, §六 — those are doc / draw concerns).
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
        cmdClear: string
    }
    /** Built-in command handlers wired by AgentPage (return true = consumed). */
    onClear?: () => void | boolean
}

const iconCls = 'h-3.5 w-3.5 text-muted-foreground'

export function buildCodeRegistry(opts: BuildOpts): ComposerRegistry {
    const { labels } = opts
    return {
        referenceKinds: [
            {
                kind: 'codeset',
                label: labels.codeset,
                icon: <Folder className={iconCls} />,
                fetch: async ({ q, pageSize }): Promise<CandidateList> => {
                    const res = await api.composer.candidatesCodeset({ q, page_size: pageSize ?? 8 })
                    return {
                        items: (res.projects ?? []).map((p) => ({
                            id: p.id,
                            name: p.name,
                            meta: { sub: p.language ?? undefined },
                        })),
                    }
                },
            },
            {
                kind: 'diagram_set',
                label: labels.diagramSet,
                icon: <ImageIcon className={iconCls} />,
                fetch: async ({ q, pageSize }): Promise<CandidateList> => {
                    const res = await api.composer.candidatesDiagramSet({ q, page_size: pageSize ?? 8 })
                    return {
                        items: (res.items ?? []).map((d) => ({
                            id: d.id,
                            name: d.name,
                            meta: { engine: d.engine },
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
                icon: <FileCode2 className={iconCls} />,
                run: opts.onClear,
            },
        ],
        // `/` 领域命令来源：code skills（target_type=codeset，scope=available；§A.4）。
        skillCommandQuery: { targetType: 'codeset' },
    }
}
