'use client'

import { FileCode2, Folder, Image as ImageIcon, Zap } from 'lucide-react'
import {
    buildParadigmReferenceRegistry,
    fetchCodesetCandidates,
    fetchDiagramParadigmCandidates,
    fetchDiagramSetCandidates,
} from '@/components/composer'
import type { ComposerRegistry, ParadigmReferenceRegistryOptions } from '@/components/composer'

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
    /** S4b 双链参照 opt-in；由 surface i18n caller 提供全部文案。 */
    paradigmReferences?: ParadigmReferenceRegistryOptions
}

const iconCls = 'h-3.5 w-3.5 text-muted-foreground'

export function buildDrawRegistry(opts: BuildOpts): ComposerRegistry {
    const { engine, labels } = opts
    const bilink = opts.paradigmReferences
        ? buildParadigmReferenceRegistry(opts.paradigmReferences)
        : null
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
            {
                kind: 'diagram_paradigm',
                label: labels.diagramParadigm,
                icon: <Zap className={iconCls} />,
                fetch: fetchDiagramParadigmCandidates,
            },
            ...(bilink?.referenceKinds ?? []),
        ],
        ...(bilink ? { referenceBrowser: bilink.referenceBrowser } : {}),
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
