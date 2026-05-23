'use client'

import dynamic from 'next/dynamic'
import { useMemo, useState } from 'react'

import { createEmptyCsv, normalizeCsvInput, parseCsvContent, stringifyCsvContent } from '../../_lib/csv'

const MonacoEditor = dynamic(() => import('@monaco-editor/react').then((m) => m.default), { ssr: false })

const MONACO_OPTIONS = {
    fontSize: 13,
    minimap: {
        enabled: false,
    },
    scrollBeyondLastLine: false,
    wordWrap: 'on',
    tabSize: 2,
    automaticLayout: true,
} as const

interface Props {
    content: string
    draft: string
    setDraft: (next: string) => void
    mode: 'text' | 'grid'
    readOnly?: boolean
}

export function CsvEditor({ draft, setDraft, mode, readOnly }: Props) {
    const [editing, setEditing] = useState<{ row: number; col: number } | null>(null)
    const [editingValue, setEditingValue] = useState('')

    const normalizedDraft = useMemo(() => normalizeCsvInput(draft), [draft])

    const rows = useMemo(() => {
        return parseCsvContent(normalizedDraft || createEmptyCsv())
    }, [normalizedDraft])

    const columns = rows[0]?.length ?? 0
    // Performance guard for grid mode: do NOT render unbounded rows. The full
    // `rows` array is kept in memory and is the source of truth for serialise;
    // only the rendered slice is capped. Editing past the cap requires text
    // mode (banner makes that explicit). This is a pragmatic substitute for a
    // virtual scroller — sufficient for the typical Space-CSV scale.
    const MAX_GRID_RENDER_ROWS = 500
    const truncatedRows = rows.length - 1 > MAX_GRID_RENDER_ROWS
        ? rows.length - 1 - MAX_GRID_RENDER_ROWS
        : 0

    const syncDraft = (nextRows: string[][]) => {
        const next = stringifyCsvContent(nextRows)
        setDraft(next)
    }

    const startEdit = (row: number, col: number) => {
        setEditing({ row, col })
        setEditingValue(rows[row]?.[col] ?? '')
    }

    const cancelEdit = () => {
        setEditing(null)
        setEditingValue('')
    }

    const confirmEdit = (nextRow: number, nextCol: number) => {
        if (!editing) return
        const nextRows = rows.map((row) => [...row])
        while (nextRows[editing.row].length < nextRows[0].length) nextRows[editing.row].push('')
        nextRows[editing.row][editing.col] = editingValue
        syncDraft(nextRows)

        if (nextRow < 0 || nextCol < 0) {
            setEditing(null)
            setEditingValue('')
            return
        }

        if (nextRow < nextRows.length && nextCol < nextRows[0].length) {
            setEditing({ row: nextRow, col: nextCol })
            setEditingValue(nextRows[nextRow][nextCol] ?? '')
            return
        }
        setEditing(null)
        setEditingValue('')
    }

    const ensureRect = () => {
        const maxCols = Math.max(2, ...rows.map((row) => row.length))
        return rows.map((row) => {
            const next = [...row]
            while (next.length < maxCols) next.push('')
            return next
        })
    }

    const addRow = () => {
        const next = ensureRect()
        next.push(new Array(columns || 2).fill(''))
        syncDraft(next)
    }

    const removeRow = () => {
        if (rows.length <= 1) return
        const next = ensureRect().slice(0, Math.max(1, rows.length - 1))
        syncDraft(next)
        if (editing && editing.row >= next.length) {
            cancelEdit()
        }
    }

    const addCol = () => {
        const next = ensureRect().map((row) => [...row, ''])
        syncDraft(next)
    }

    const removeCol = () => {
        const maxCols = Math.max(2, ...rows.map((row) => row.length))
        if (maxCols <= 2) return
        const next = ensureRect().map((row) => row.slice(0, row.length - 1))
        syncDraft(next)
        if (editing && editing.col >= next[0].length) {
            setEditing({ row: editing.row, col: next[editing.row].length - 1 })
            setEditingValue(next[editing.row]?.[next[editing.row].length - 1] ?? '')
        }
    }

    if (mode === 'text') {
        return (
            <div className="h-full">
                <MonacoEditor
                    language="plaintext"
                    value={draft}
                    onChange={(next) => setDraft(next ?? '')}
                    options={{
                        ...MONACO_OPTIONS,
                        readOnly,
                    }}
                />
            </div>
        )
    }

    const rectRows = ensureRect()

    return (
        <div className="flex h-full flex-col">
            <div className="mb-2 flex items-center justify-end gap-2 border-b border-border px-2 py-1 text-xs">
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1 disabled:opacity-50"
                    onClick={addRow}
                    disabled={readOnly}
                >
                    + 行
                </button>
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1 disabled:opacity-50"
                    onClick={addCol}
                    disabled={readOnly}
                >
                    + 列
                </button>
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1 disabled:opacity-50"
                    onClick={removeRow}
                    disabled={readOnly || rows.length <= 1}
                >
                    − 行
                </button>
                <button
                    type="button"
                    className="rounded border border-border px-2 py-1 disabled:opacity-50"
                    onClick={removeCol}
                    disabled={readOnly || Math.max(2, ...rows.map((row) => row.length)) <= 2}
                >
                    − 列
                </button>
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
                <table className="min-w-full border-collapse text-sm">
                    <thead>
                        <tr>
                            {rectRows[0]?.map((cell, colIndex) => (
                                <th
                                    key={`h-${colIndex}`}
                                    className="sticky top-0 z-10 bg-muted border-b border-r border-border px-3 py-2"
                                >
                                    {editing && editing.row === 0 && editing.col === colIndex ? (
                                        <input
                                            value={editingValue}
                                            onChange={(event) => setEditingValue(event.target.value)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter') {
                                                    event.preventDefault()
                                                    confirmEdit(0, colIndex + 1)
                                                } else if (event.key === 'Tab') {
                                                    event.preventDefault()
                                                    confirmEdit(0, colIndex + 1)
                                                } else if (event.key === 'Escape') {
                                                    event.preventDefault()
                                                    cancelEdit()
                                                }
                                            }}
                                            onBlur={() => {
                                                confirmEdit(editing.row, editing.col)
                                            }}
                                            autoFocus
                                            className="w-full bg-transparent outline-none"
                                        />
                                    ) : (
                                        <span
                                            role="presentation"
                                            onDoubleClick={() => {
                                                if (readOnly) return
                                                startEdit(0, colIndex)
                                            }}
                                            className="block cursor-text"
                                        >
                                            {cell}
                                        </span>
                                    )}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rectRows.slice(1, 1 + MAX_GRID_RENDER_ROWS).map((row, rowOffset) => {
                            const rowIndex = rowOffset + 1
                            return (
                                <tr key={`r-${rowIndex}`}>
                                    {row.map((cell, colIndex) => (
                                        <td
                                            key={`c-${rowIndex}-${colIndex}`}
                                            className="border-b border-r border-border px-3 py-2"
                                        >
                                            {editing && editing.row === rowIndex && editing.col === colIndex ? (
                                                <input
                                                    value={editingValue}
                                                    onChange={(event) => setEditingValue(event.target.value)}
                                                    onKeyDown={(event) => {
                                                        if (event.key === 'Enter') {
                                                            event.preventDefault()
                                                            const canDown = rowIndex + 1 < rectRows.length
                                                            confirmEdit(canDown ? rowIndex + 1 : rowIndex, editing.col)
                                                        } else if (event.key === 'Tab') {
                                                            event.preventDefault()
                                                            const canRight = colIndex + 1 < row.length
                                                            confirmEdit(canRight ? rowIndex : rowIndex, canRight ? colIndex + 1 : colIndex)
                                                        } else if (event.key === 'Escape') {
                                                            event.preventDefault()
                                                            cancelEdit()
                                                        }
                                                    }}
                                                    onBlur={() => {
                                                        confirmEdit(editing.row, editing.col)
                                                    }}
                                                    autoFocus
                                                    className="w-full bg-transparent outline-none"
                                                />
                                            ) : (
                                                <span
                                                    role="presentation"
                                                    onDoubleClick={() => {
                                                        if (readOnly) return
                                                        startEdit(rowIndex, colIndex)
                                                    }}
                                                    className="block cursor-text"
                                                >
                                                    {cell}
                                                </span>
                                            )}
                                        </td>
                                    ))}
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
                {truncatedRows > 0 ? (
                    <p className="px-3 py-2 text-xs text-muted-foreground">
                        已渲染前 {MAX_GRID_RENDER_ROWS} 行；剩余 {truncatedRows} 行未在表格显示，请切到文本模式编辑或浏览。
                    </p>
                ) : null}
            </div>
        </div>
    )
}
