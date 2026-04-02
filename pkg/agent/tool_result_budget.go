package agent

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"

	"github.com/google/uuid"
)

// ToolResultLimits configures tool result size management.
type ToolResultLimits struct {
	// DefaultMaxResultChars is the per-tool result size before persisting to disk.
	DefaultMaxResultChars int
	// MaxPerMessageChars caps the aggregate size of tool results in one message.
	MaxPerMessageChars int
	// PreviewChars is how many characters of preview to show when persisting.
	PreviewChars int
}

// DefaultToolResultLimits returns sensible defaults (aligned with Claude Code's limits).
func DefaultToolResultLimits() ToolResultLimits {
	return ToolResultLimits{
		DefaultMaxResultChars: 50_000,
		MaxPerMessageChars:    200_000,
		PreviewChars:          2_000,
	}
}

// ToolResultManager manages tool result sizes, persisting oversized results to disk.
type ToolResultManager struct {
	limits    ToolResultLimits
	storePath string // base directory for persisted results
}

// NewToolResultManager creates a result manager.
// storePath is the base directory where oversized results are saved
// (e.g. "/tmp/code-scalpel/tool-results").
func NewToolResultManager(limits ToolResultLimits, storePath string) *ToolResultManager {
	return &ToolResultManager{limits: limits, storePath: storePath}
}

// ProcessResult checks a single tool result against the per-tool limit.
// If oversized, it persists to disk and returns a preview.
func (m *ToolResultManager) ProcessResult(sessionID uuid.UUID, toolUseID, toolName, output string) string {
	maxChars := m.limits.DefaultMaxResultChars
	if maxChars <= 0 || len(output) <= maxChars {
		return output
	}

	previewLen := m.limits.PreviewChars
	if previewLen > len(output) {
		previewLen = len(output)
	}
	if previewLen <= 0 {
		previewLen = 500 // safety floor
	}

	// Persist to disk
	filePath, err := m.persistToFile(sessionID, toolUseID, output)
	if err != nil {
		// Fallback: truncate with metadata
		return output[:previewLen] + fmt.Sprintf(
			"\n...[结果已截断，原始长度: %d 字符，持久化失败: %v]",
			len(output), err)
	}

	_ = filePath // not exposed to the LLM
	return fmt.Sprintf(
		"<tool-result-preview>\n%s\n...\n"+
			"[完整结果已保存，共 %d 字符。如需查看更多数据可再次查询或缩小查询范围。]\n"+
			"</tool-result-preview>",
		output[:previewLen], len(output))
}

// toolResultEntry pairs a tool_use ID with its output for batch processing.
type toolResultEntry struct {
	ToolUseID string
	ToolName  string
	Output    string
}

// ProcessBatch checks the aggregate size of a batch of tool results.
// If the total exceeds MaxPerMessageChars, the largest results are
// truncated with previews until the batch fits.
func (m *ToolResultManager) ProcessBatch(sessionID uuid.UUID, entries []toolResultEntry) []toolResultEntry {
	totalChars := 0
	for _, e := range entries {
		totalChars += len(e.Output)
	}

	if m.limits.MaxPerMessageChars <= 0 || totalChars <= m.limits.MaxPerMessageChars {
		return entries
	}

	// Sort indices by output size descending
	indices := make([]int, len(entries))
	for i := range indices {
		indices[i] = i
	}
	sort.Slice(indices, func(a, b int) bool {
		return len(entries[indices[a]].Output) > len(entries[indices[b]].Output)
	})

	result := make([]toolResultEntry, len(entries))
	copy(result, entries)

	previewLen := m.limits.PreviewChars
	if previewLen <= 0 {
		previewLen = 500
	}

	for _, idx := range indices {
		if totalChars <= m.limits.MaxPerMessageChars {
			break
		}
		e := &result[idx]
		if len(e.Output) <= previewLen {
			continue // Too small to compact further
		}
		originalSize := len(e.Output)

		// Try to persist to disk; on failure, just truncate.
		filePath, err := m.persistToFile(sessionID, e.ToolUseID, e.Output)
		_ = filePath
		pl := previewLen
		if pl > len(e.Output) {
			pl = len(e.Output)
		}
		if err != nil {
			e.Output = e.Output[:pl] + fmt.Sprintf(
				"\n...[批次预算限制：结果已截断，原始长度 %d 字符]", originalSize)
		} else {
			e.Output = fmt.Sprintf(
				"<tool-result-preview>\n%s\n...\n"+
					"[批次预算限制：完整结果已保存，共 %d 字符]\n"+
					"</tool-result-preview>",
				e.Output[:pl], originalSize)
		}

		totalChars -= originalSize
		totalChars += len(e.Output)
	}

	return result
}

func (m *ToolResultManager) persistToFile(sessionID uuid.UUID, toolUseID, output string) (string, error) {
	dir := filepath.Join(m.storePath, sessionID.String(), "tool-results")
	if err := os.MkdirAll(dir, 0755); err != nil {
		return "", err
	}

	// Sanitize toolUseID for filename
	safeID := toolUseID
	if len(safeID) > 64 {
		safeID = safeID[:64]
	}

	filePath := filepath.Join(dir, safeID+".txt")
	if err := os.WriteFile(filePath, []byte(output), 0644); err != nil {
		return "", err
	}
	return filePath, nil
}

// StorePath returns the base storage path (for cleanup, etc.).
func (m *ToolResultManager) StorePath() string {
	return m.storePath
}

