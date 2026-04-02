package agent

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/google/uuid"
)

func TestToolResultManager_SmallResult(t *testing.T) {
	mgr := NewToolResultManager(DefaultToolResultLimits(), t.TempDir())
	sid := uuid.New()

	output := "small result"
	got := mgr.ProcessResult(sid, "tu1", "test_tool", output)
	if got != output {
		t.Errorf("small result should pass through unchanged, got %d chars", len(got))
	}
}

func TestToolResultManager_OversizedResult(t *testing.T) {
	limits := ToolResultLimits{
		DefaultMaxResultChars: 100,
		MaxPerMessageChars:    500,
		PreviewChars:          20,
	}
	dir := t.TempDir()
	mgr := NewToolResultManager(limits, dir)
	sid := uuid.New()

	// Create a 200-char result (exceeds 100 limit)
	output := longString(200)
	got := mgr.ProcessResult(sid, "tu1", "test_tool", output)

	// Should be a preview, not the full output
	if len(got) >= 200 {
		t.Errorf("oversized result should be previewed, got %d chars", len(got))
	}
	if len(got) < 20 {
		t.Errorf("preview should contain at least PreviewChars, got %d chars", len(got))
	}

	// Check that file was persisted
	resultDir := filepath.Join(dir, sid.String(), "tool-results")
	entries, err := os.ReadDir(resultDir)
	if err != nil {
		t.Fatalf("expected persisted file dir: %v", err)
	}
	if len(entries) != 1 {
		t.Errorf("expected 1 persisted file, got %d", len(entries))
	}

	// Verify persisted content
	data, _ := os.ReadFile(filepath.Join(resultDir, entries[0].Name()))
	if len(data) != 200 {
		t.Errorf("persisted file should have full content, got %d bytes", len(data))
	}
}

func TestToolResultManager_ProcessBatch(t *testing.T) {
	limits := ToolResultLimits{
		DefaultMaxResultChars: 1000, // per-tool limit high
		MaxPerMessageChars:    200,  // batch limit low — forces both to be persisted
		PreviewChars:          20,
	}
	mgr := NewToolResultManager(limits, t.TempDir())
	sid := uuid.New()

	entries := []toolResultEntry{
		{ToolUseID: "t1", ToolName: "a", Output: longString(300)},
		{ToolUseID: "t2", ToolName: "b", Output: longString(300)},
	}
	// Total = 600 > 200 batch limit

	result := mgr.ProcessBatch(sid, entries)
	totalChars := 0
	for _, e := range result {
		totalChars += len(e.Output)
	}
	// After processing, total should be significantly less than original 600
	if totalChars >= 600 {
		t.Errorf("batch should be reduced from 600, got %d", totalChars)
	}
	// At least one entry should have been persisted (contains preview tag)
	persisted := false
	for _, e := range result {
		if len(e.Output) < 300 {
			persisted = true
		}
	}
	if !persisted {
		t.Error("at least one entry should have been persisted/previewed")
	}
}

func TestToolResultManager_PreviewCharsLargerThanOutput(t *testing.T) {
	limits := ToolResultLimits{
		DefaultMaxResultChars: 10, // very low
		MaxPerMessageChars:    500,
		PreviewChars:          9999, // larger than any output
	}
	mgr := NewToolResultManager(limits, t.TempDir())
	sid := uuid.New()

	output := longString(50) // exceeds 10 limit
	got := mgr.ProcessResult(sid, "tu1", "test_tool", output)

	// Should not panic, and should contain a preview
	if len(got) == 0 {
		t.Error("result should not be empty")
	}
}
