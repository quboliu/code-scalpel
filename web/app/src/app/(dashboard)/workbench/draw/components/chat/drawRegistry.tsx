'use client'

import { FileCode2, Folder, Image as ImageIcon, Zap } from 'lucide-react'
import { api } from '@/lib/api'
import type { CandidateList, ComposerRegistry } from '@/components/composer'

/**
 * drawRegistry — the draw surface's capability registry for the shared Composer
 * (ADR 0015 §三 + 03-design §B).
 *
 *  - `@` referenceKinds: codeset / diagram_set / diagram_paradigm. Draw does NOT
 *    offer document / writing_paradigm (filtered by surface, §六).
 *  - `/` commands: a few built-in 转控 (clear / web / fullscreen — wired what's
 *    feasible, rest stubbed); skill-backed domain commands merge in at runtime
 *    via skillCommandQuery (target_type=draw + current engine).
 *
 * Candidate fetchers normalise each kind's endpoint to the §A.3 `{items}` shape.
 */

type BuildOpts = {
    engine: string
    /** Localised labels (caller passes t('composer.kind.*') / t('workbench.draw.cmd.*')). */
    labels: {
        codeset: string
        diagramSet: string
        diagramParadigm: string
        cmdClear: string
        cmdWeb: string
        cmdFullscreen: string
    }
    /** Built-in command handlers wired by AIChat (return true = consumed). */
    onClear?: () => void | boolean
    onToggleWeb?: () => void | boolean
    onToggleFullscreen?: () => void | boolean
}

const iconCls = 'h-3.5 w-3.5 text-muted-foreground'

export function buildDrawRegistry(opts: BuildOpts): ComposerRegistry {
    const { engine, labels } = opts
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
                            meta: { sub: p.language ?? undefined, description: p.description || undefined },
                        })),
                    }
                },
            },
            {
                kind: 'diagram_set',
                label: labels.diagramSet,
                icon: <ImageIcon className={iconCls} />,
                fetch: async ({ q, engine: eng, pageSize }): Promise<CandidateList> => {
                    const res = await api.composer.candidatesDiagramSet({
                        q,
                        engine: eng,
                        page_size: pageSize ?? 8,
                    })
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
                kind: 'diagram_paradigm',
                label: labels.diagramParadigm,
                icon: <Zap className={iconCls} />,
                fetch: async ({ q, engine: eng, pageSize }): Promise<CandidateList> => {
                    const res = await api.composer.candidatesDiagramParadigm({
                        q,
                        engine: eng,
                        page_size: pageSize ?? 8,
                    })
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
                icon: <FileCode2 className={iconCls} />,
                run: opts.onClear,
            },
            {
                builtin: 'web',
                name: 'web',
                description: labels.cmdWeb,
                run: opts.onToggleWeb,
            },
            {
                builtin: 'fullscreen',
                name: 'fullscreen',
                description: labels.cmdFullscreen,
                run: opts.onToggleFullscreen,
            },
        ],
        skillCommandQuery: { targetType: 'draw', engine },
    }
}
