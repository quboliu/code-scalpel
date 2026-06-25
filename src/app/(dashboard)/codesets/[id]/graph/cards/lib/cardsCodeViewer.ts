export type CodeViewerRange = {
    start: number
    end: number
}

export type CodeViewerLineSegment =
    | {
        kind: 'fold'
        omittedCount: number
    }
    | {
        kind: 'line'
        lineNumber: number
        text: string
        highlighted: boolean
    }

export type CodeViewerDisplayMode = 'full' | 'focused'

const DEFAULT_CONTEXT_LINES = 6

export function splitCodeViewerLines(content: string): string[] {
    return content.split('\n')
}

export function buildCodeViewerSegments(
    content: string,
    range: CodeViewerRange | null,
    mode: CodeViewerDisplayMode,
    contextLines = DEFAULT_CONTEXT_LINES,
): CodeViewerLineSegment[] {
    const lines = splitCodeViewerLines(content)
    if (!range || mode === 'full') return allLineSegments(lines, range)

    const totalLines = lines.length
    const start = clampLine(range.start, totalLines)
    const end = clampLine(Math.max(range.end, range.start), totalLines)
    const windowStart = clampLine(start - Math.max(0, contextLines), totalLines)
    const windowEnd = clampLine(end + Math.max(0, contextLines), totalLines)
    const segments: CodeViewerLineSegment[] = []

    if (windowStart > 1) {
        segments.push({ kind: 'fold', omittedCount: windowStart - 1 })
    }

    for (let lineIndex = windowStart - 1; lineIndex < windowEnd; lineIndex += 1) {
        const lineNumber = lineIndex + 1
        segments.push({
            kind: 'line',
            lineNumber,
            text: lines[lineIndex] ?? '',
            highlighted: lineNumber >= start && lineNumber <= end,
        })
    }

    if (windowEnd < totalLines) {
        segments.push({ kind: 'fold', omittedCount: totalLines - windowEnd })
    }

    return segments
}

export function visibleCodeViewerText(segments: CodeViewerLineSegment[]): string {
    return segments
        .filter((segment): segment is Extract<CodeViewerLineSegment, { kind: 'line' }> => segment.kind === 'line')
        .map((segment) => segment.text)
        .join('\n')
}

function allLineSegments(lines: string[], range: CodeViewerRange | null): CodeViewerLineSegment[] {
    return lines.map((line, index) => {
        const lineNumber = index + 1
        return {
            kind: 'line',
            lineNumber,
            text: line,
            highlighted: range ? lineNumber >= range.start && lineNumber <= range.end : false,
        }
    })
}

function clampLine(lineNumber: number, totalLines: number): number {
    return Math.min(Math.max(1, lineNumber), Math.max(1, totalLines))
}
