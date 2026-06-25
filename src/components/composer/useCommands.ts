'use client'

import { useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api'
import { buildCommandRows, type CommandRow } from './commandGroups'
import type { ComposerCommand, ComposerRegistry, SkillCommand } from './types'

type UseCommandsArgs = {
    registry: ComposerRegistry
    query: string | null
    command: ComposerCommand | null
    translate: (key: string) => string
}

type UseCommandsResult = {
    commandRows: CommandRow[]
    commandLabel: string | null
    loading: boolean
}

export function useCommands({
    registry,
    query,
    command,
    translate,
}: UseCommandsArgs): UseCommandsResult {
    const [skillCommands, setSkillCommands] = useState<SkillCommand[]>([])
    const [loading, setLoading] = useState(false)

    const skillQuery = registry.skillCommandQuery
    useEffect(() => {
        if (!skillQuery) {
            setSkillCommands([])
            return
        }
        let cancelled = false
        setLoading(true)
        api.composer
            .skillCommands({
                target_type: skillQuery.targetType,
                engine: skillQuery.engine,
                scope: 'available',
            })
            .then((res) => {
                if (cancelled) return
                setSkillCommands(
                    (res.skills ?? []).map((s) => ({
                        slug: s.slug,
                        name: s.slug,
                        description: s.description || s.name,
                        category: s.category,
                        targetType: s.target_type,
                    })),
                )
            })
            .catch(() => {
                if (!cancelled) setSkillCommands([])
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })
        return () => {
            cancelled = true
        }
    }, [skillQuery])

    const commandRows: CommandRow[] = useMemo(() => {
        if (query == null) return []
        return buildCommandRows({
            builtins: registry.commands,
            skills: skillCommands,
            query,
            surfaceTarget: registry.skillCommandQuery?.targetType,
            translate,
        })
    }, [query, registry.commands, registry.skillCommandQuery, skillCommands, translate])

    const commandLabel = useMemo(() => {
        if (!command) return null
        if (command.builtin) {
            return registry.commands.find((c) => c.builtin === command.builtin)?.name ?? command.builtin
        }
        if (command.skillSlug) {
            return skillCommands.find((s) => s.slug === command.skillSlug)?.name ?? command.skillSlug
        }
        return null
    }, [command, registry.commands, skillCommands])

    return { commandRows, commandLabel, loading }
}
