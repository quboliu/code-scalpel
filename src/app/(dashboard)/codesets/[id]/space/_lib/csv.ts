export type CsvRow = string[]
export type CsvRows = CsvRow[]

const MINIMAL_TABLE_COLUMN = 2
const MAX_PREVIEW_ROWS = 200
const DEFAULT_DELIMITER = ','

export function parseCsvContent(content: string, delimiter = DEFAULT_DELIMITER): CsvRows {
    const normalizedInput = normalizeCsvInput(content)
    if (!normalizedInput) return [['']]

    const rows: CsvRows = []
    let row: CsvRow = []
    let field = ''
    let inQuotes = false

    for (let i = 0; i < normalizedInput.length; i++) {
        const ch = normalizedInput[i]
        const next = normalizedInput[i + 1]

        if (inQuotes) {
            if (ch === '"') {
                if (next === '"') {
                    field += '"'
                    i += 1
                    continue
                }
                inQuotes = false
                continue
            }
            field += ch
            continue
        }

        if (ch === '"') {
            inQuotes = true
            continue
        }

        if (ch === delimiter) {
            row.push(field)
            field = ''
            continue
        }

        if (ch === '\n') {
            row.push(field)
            rows.push(row)
            row = []
            field = ''
            continue
        }

        field += ch
    }

    row.push(field)
    rows.push(row)

    const normalized = rows.filter((r, index) => r.some((c) => c.length > 0) || index === 0)
    return padColumns(normalized)
}

function padColumns(rows: CsvRows): CsvRows {
    const maxCols = Math.max(
        MINIMAL_TABLE_COLUMN,
        ...rows.map((r) => r.length),
    )

    return rows.map((r) => {
        if (r.length === maxCols) return [...r]
        const next = [...r]
        while (next.length < maxCols) next.push('')
        return next
    })
}

export function stringifyCsvContent(rows: CsvRows, delimiter = DEFAULT_DELIMITER): string {
    const escaped = rows.map((r) =>
        r
            .map((cell) => toCsvCell(cell ?? '', delimiter))
            .join(delimiter),
    )
    return escaped.join('\n')
}

function toCsvCell(value: string, delimiter = DEFAULT_DELIMITER): string {
    const source = value ?? ''
    const shouldQuote = /[\",\n\r]/.test(source) || source.includes(delimiter)
    if (!shouldQuote) return source
    return `"${source.replace(/"/g, '""')}"`
}

export function normalizeCsvInput(content: string): string {
    return (content ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

export function truncateRows(rows: CsvRows, limit = MAX_PREVIEW_ROWS): { rows: CsvRows; truncated: boolean } {
    if (rows.length <= limit) {
        return { rows, truncated: false }
    }
    return {
        rows: rows.slice(0, limit),
        truncated: true,
    }
}

export function createEmptyCsv(): string {
    return 'header1,header2\nvalue1,value2'
}
