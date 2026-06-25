'use client'

import { useCallback } from 'react'
import type { CommandRow } from './commandGroups'
import type { CommandConfig, ComposerCommand } from './types'

const BUILTIN_COMMAND_PREFIX = 'builtin:'
const SKILL_COMMAND_PREFIX = 'skill:'

export function builtinIdFromCommandRow(row: CommandRow): string | null {
    if (row.source !== 'builtin') return null
    return row.key.slice(BUILTIN_COMMAND_PREFIX.length)
}

export function skillSlugFromCommandRow(row: CommandRow): string | null {
    if (row.source !== 'skill') return null
    return row.key.slice(SKILL_COMMAND_PREFIX.length)
}

export function findBuiltinCommandConfig(
    commands: CommandConfig[],
    row: CommandRow,
): CommandConfig | undefined {
    const builtinId = builtinIdFromCommandRow(row)
    if (builtinId == null) return undefined
    return commands.find((command) => command.builtin === builtinId)
}

type UseCommandSelectionArgs = {
    commandRows: CommandRow[]
    commands: CommandConfig[]
    onCommandChange: (next: ComposerCommand | null) => void
    onAfterSelect?: () => void
}

type UseCommandSelectionResult = {
    armCommand: (row: CommandRow) => void
    selectCommandRow: (index: number) => void
}

export function useCommandSelection({
    commandRows,
    commands,
    onCommandChange,
    onAfterSelect,
}: UseCommandSelectionArgs): UseCommandSelectionResult {
    const armCommand = useCallback(
        (row: CommandRow) => {
            onAfterSelect?.()
            if (row.source === 'builtin') {
                const cfg = findBuiltinCommandConfig(commands, row)
                // 内置命令选中即执行；run() 返回 true 视为已消费（不落 chip）。
                const consumed = cfg?.run?.()
                if (consumed) return
                onCommandChange({ builtin: cfg?.builtin })
                return
            }

            // skill 命令：arm-the-turn，落模式 chip。
            onCommandChange({ skillSlug: skillSlugFromCommandRow(row) ?? undefined })
        },
        [commands, onAfterSelect, onCommandChange],
    )

    const selectCommandRow = useCallback(
        (index: number) => {
            const row = commandRows[index]
            if (row) armCommand(row)
        },
        [commandRows, armCommand],
    )

    return { armCommand, selectCommandRow }
}
