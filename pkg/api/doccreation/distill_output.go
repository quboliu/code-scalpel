package doccreation

import (
	"fmt"
	"strings"

	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

func normalizeLLMParadigm(raw string) (paradigm.ParadigmDoc, error) {
	normalized, err := paradigm.Normalize(paradigm.SchemaVersionParadigmDoc, raw, "")
	if err != nil {
		return paradigm.ParadigmDoc{}, invalidParadigmOutputError(err, raw)
	}
	if err := paradigm.Validate(normalized); err != nil {
		return paradigm.ParadigmDoc{}, invalidParadigmOutputError(err, raw)
	}
	return normalized, nil
}

func tryNormalizeLLMParadigm(raw string) *paradigm.ParadigmDoc {
	trimmed := strings.TrimSpace(raw)
	if !strings.HasPrefix(trimmed, "{") {
		return nil
	}
	normalized, err := normalizeLLMParadigm(trimmed)
	if err != nil {
		return nil
	}
	return &normalized
}

func stripMarkdownFence(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	lines := strings.Split(trimmed, "\n")
	if len(lines) < 2 {
		return trimmed
	}
	first := strings.TrimSpace(lines[0])
	last := strings.TrimSpace(lines[len(lines)-1])
	if isMarkdownFenceStart(first, "```") && isFenceClose(last, "```") {
		return strings.TrimSpace(strings.Join(lines[1:len(lines)-1], "\n"))
	}
	if isMarkdownFenceStart(first, "~~~") && isFenceClose(last, "~~~") {
		return strings.TrimSpace(strings.Join(lines[1:len(lines)-1], "\n"))
	}
	return trimmed
}

func isMarkdownFenceStart(line, marker string) bool {
	if !strings.HasPrefix(line, marker) {
		return false
	}
	rest := strings.TrimSpace(strings.TrimPrefix(line, marker))
	return rest == "" || strings.EqualFold(rest, "markdown") || strings.EqualFold(rest, "md")
}

func isFenceClose(line, marker string) bool {
	return line == marker
}

func emptyParadigmDoc() paradigm.ParadigmDoc {
	normalized, err := paradigm.Normalize(paradigm.SchemaVersionParadigmDoc, "{}", "")
	if err != nil {
		return paradigm.ParadigmDoc{}
	}
	return normalized
}

func invalidParadigmOutputError(err error, raw string) error {
	return fmt.Errorf("%w: %v; output_snippet=%q", ErrParadigmDistillInvalidOutput, err, truncateWithMarker(raw, 500))
}
