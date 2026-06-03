package contextmanager

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// fakeSummarize records the messages it was asked to summarize and returns a fixed
// summary, so tests can assert WHAT got summarized (only older groups) and that the
// boundary carries the summary.
type fakeSummarize struct {
	got     []agent.Message
	summary string
	err     error
	calls   int
}

func (f *fakeSummarize) fn(_ context.Context, history []agent.Message) (string, error) {
	f.calls++
	f.got = history
	if f.err != nil {
		return "", f.err
	}
	return f.summary, nil
}

// overBudget returns a Budget whose threshold is a fraction of the supplied
// history's full token estimate, forcing compaction.
func overBudget(history []agent.Message, fraction int) Budget {
	full := 0
	for _, m := range history {
		full += estimateMessageTokens(m)
	}
	return Budget{ContextLimit: full / fraction, OutputReserve: 0, CompactBuffer: 0}
}

// ---- ShouldCompact ----------------------------------------------------------

func TestShouldCompact_NilSummarizerNeverCompacts(t *testing.T) {
	history := buildHistory(8, 1200)
	c := &Compactor{Budget: overBudget(history, 3), KeepRecentGroups: 4, Summarize: nil}
	if c.ShouldCompact(history) {
		t.Fatal("a Compactor without a summarizer must never compact (Phase 1 fallback)")
	}
}

func TestShouldCompact_UnderBudgetDoesNotCompact(t *testing.T) {
	history := buildHistory(8, 1200)
	f := &fakeSummarize{summary: "s"}
	c := &Compactor{Budget: Budget{ContextLimit: 10_000_000}, KeepRecentGroups: 4, Summarize: f.fn}
	if c.ShouldCompact(history) {
		t.Fatal("under-budget history must not trigger compaction")
	}
}

func TestShouldCompact_NotEnoughOlderGroups(t *testing.T) {
	// Only 4 groups but we keep 4 → nothing older to summarize even if over budget.
	history := buildHistory(4, 1200)
	f := &fakeSummarize{summary: "s"}
	c := &Compactor{Budget: overBudget(history, 3), KeepRecentGroups: 4, Summarize: f.fn}
	if c.ShouldCompact(history) {
		t.Fatal("with groups <= keepRecent there is nothing older to compact")
	}
}

func TestShouldCompact_OverBudgetWithOlderGroups(t *testing.T) {
	history := buildHistory(8, 1200)
	f := &fakeSummarize{summary: "s"}
	c := &Compactor{Budget: overBudget(history, 3), KeepRecentGroups: 4, Summarize: f.fn}
	if !c.ShouldCompact(history) {
		t.Fatal("over-budget history with older groups should compact")
	}
}

// ---- Compact: the load-bearing pairing invariant ---------------------------

// TestCompact_NeverSplitsToolPairing_AndBoundaryReplayUsable builds an over-long
// history of complete tool-using turn groups, compacts it, and asserts:
//   - the summarizer only saw the OLDER groups (never the kept-recent suffix),
//   - the recent groups kept verbatim have NO orphan tool pairing,
//   - the post-compact replay [boundary]++recent, after boundary→text rewrite,
//     contains the summary text AND still has no orphan tool_result.
func TestCompact_NeverSplitsToolPairing_AndBoundaryReplayUsable(t *testing.T) {
	history := buildHistory(8, 1200)
	f := &fakeSummarize{summary: "压缩摘要：分析了 8 个工具调用轮次。"}
	c := &Compactor{Budget: overBudget(history, 3), KeepRecentGroups: 4, Summarize: f.fn}

	res, err := c.Compact(context.Background(), history)
	if err != nil {
		t.Fatalf("compact: %v", err)
	}
	if !res.Compacted {
		t.Fatal("expected compaction to occur")
	}

	// Summarizer saw only the older 4 groups (each group = 4 messages).
	if f.calls != 1 {
		t.Fatalf("summarizer should be called exactly once, got %d", f.calls)
	}
	wantOlder := 4 * 4 // 4 older groups * 4 messages each
	if len(f.got) != wantOlder {
		t.Fatalf("summarizer should see the older groups only: got %d msgs want %d", len(f.got), wantOlder)
	}
	// The summarized older slice must itself be pairing-complete (no split).
	assertNoOrphans(t, f.got, "summarized older slice")

	// Kept-recent verbatim slice: 4 groups * 4 messages.
	if len(res.Recent) != 4*4 {
		t.Fatalf("recent kept verbatim: got %d msgs want 16", len(res.Recent))
	}
	assertNoOrphans(t, res.Recent, "kept recent slice")

	// Boundary is a system message carrying the summary.
	if !IsBoundaryMessage(res.Boundary) {
		t.Fatal("res.Boundary must be a boundary message")
	}

	// Post-compact replay, rewritten for the model.
	replay := append([]agent.Message{res.Boundary}, res.Recent...)
	rendered := BoundaryToReplayMessages(replay)
	// First message must now be a plain user text carrying the summary.
	if rendered[0].Role != agent.RoleUser || rendered[0].Content[0].Type != "text" {
		t.Fatalf("replayed boundary must be a user text message, got role=%q type=%q",
			rendered[0].Role, rendered[0].Content[0].Type)
	}
	if !strings.Contains(rendered[0].Content[0].Text, f.summary) {
		t.Fatalf("replayed boundary text must contain the summary; got %q", rendered[0].Content[0].Text)
	}
	// The whole replayed history must have no orphan tool pairing.
	assertNoOrphans(t, rendered, "rendered replay")
}

// TestCompact_BoundaryMetadataRoundTrips checks the metadata JSON survives the
// boundary block round trip (it rides through the unified store as the block's
// Content jsonb).
func TestCompact_BoundaryMetadataRoundTrips(t *testing.T) {
	history := buildHistory(8, 1200)
	f := &fakeSummarize{summary: "s"}
	c := &Compactor{Budget: overBudget(history, 3), KeepRecentGroups: 4, Summarize: f.fn}

	res, err := c.Compact(context.Background(), history)
	if err != nil || !res.Compacted {
		t.Fatalf("compact: err=%v compacted=%v", err, res.Compacted)
	}
	block := res.Boundary.Content[0]
	var meta CompactMetadata
	if err := json.Unmarshal([]byte(block.Content), &meta); err != nil {
		t.Fatalf("boundary metadata must be valid JSON: %v (raw=%q)", err, block.Content)
	}
	if meta.Type != "auto" {
		t.Errorf("meta.Type: got %q want auto", meta.Type)
	}
	if meta.SummarizedGroups != 4 {
		t.Errorf("meta.SummarizedGroups: got %d want 4", meta.SummarizedGroups)
	}
	if meta.PreCompactTokens <= 0 {
		t.Errorf("meta.PreCompactTokens should be positive, got %d", meta.PreCompactTokens)
	}
}

// TestCompact_SummarizerErrorIsSoftFailure: an error returns Compacted=false and
// the error, so the caller falls back to windowing (and bumps the breaker).
func TestCompact_SummarizerErrorIsSoftFailure(t *testing.T) {
	history := buildHistory(8, 1200)
	f := &fakeSummarize{err: errors.New("model down")}
	c := &Compactor{Budget: overBudget(history, 3), KeepRecentGroups: 4, Summarize: f.fn}

	res, err := c.Compact(context.Background(), history)
	if err == nil {
		t.Fatal("expected error to propagate")
	}
	if res.Compacted {
		t.Fatal("a failed summary must not report Compacted=true")
	}
}

// TestCompact_EmptySummaryNotApplied: an empty summary must not replace real
// history with nothing.
func TestCompact_EmptySummaryNotApplied(t *testing.T) {
	history := buildHistory(8, 1200)
	f := &fakeSummarize{summary: ""}
	c := &Compactor{Budget: overBudget(history, 3), KeepRecentGroups: 4, Summarize: f.fn}

	res, err := c.Compact(context.Background(), history)
	if err != nil {
		t.Fatalf("compact: %v", err)
	}
	if res.Compacted {
		t.Fatal("empty summary must yield Compacted=false")
	}
}

// TestCompact_NothingOlderThanKeep: when there are not more groups than keep-recent,
// Compact is a no-op (Compacted=false), and the summarizer is never called.
func TestCompact_NothingOlderThanKeep(t *testing.T) {
	history := buildHistory(3, 100)
	f := &fakeSummarize{summary: "s"}
	c := &Compactor{Budget: overBudget(history, 100), KeepRecentGroups: 4, Summarize: f.fn}

	res, err := c.Compact(context.Background(), history)
	if err != nil {
		t.Fatalf("compact: %v", err)
	}
	if res.Compacted {
		t.Fatal("nothing older than keep-recent → no compaction")
	}
	if f.calls != 0 {
		t.Fatalf("summarizer must not be called when nothing to compact, got %d calls", f.calls)
	}
}

// TestCompact_KeepRecentClampedToOne: KeepRecentGroups <= 0 keeps at least 1 group
// (the live turn always survives).
func TestCompact_KeepRecentClampedToOne(t *testing.T) {
	history := buildHistory(5, 1200)
	f := &fakeSummarize{summary: "s"}
	c := &Compactor{Budget: overBudget(history, 3), KeepRecentGroups: 0, Summarize: f.fn}

	res, err := c.Compact(context.Background(), history)
	if err != nil || !res.Compacted {
		t.Fatalf("compact: err=%v compacted=%v", err, res.Compacted)
	}
	// 5 groups, keep clamped to 1 → 1 group (4 messages) kept verbatim.
	if len(res.Recent) != 4 {
		t.Fatalf("keep-recent clamped to 1 group: got %d msgs want 4", len(res.Recent))
	}
}

// ---- MessagesAfterCompactBoundary -------------------------------------------

func TestMessagesAfterCompactBoundary_NoBoundaryReturnsAll(t *testing.T) {
	history := buildHistory(3, 100)
	out := MessagesAfterCompactBoundary(history)
	if len(out) != len(history) {
		t.Fatalf("no boundary → return all: got %d want %d", len(out), len(history))
	}
}

func TestMessagesAfterCompactBoundary_StartsAtLastBoundary(t *testing.T) {
	// [oldGroup, BOUNDARY, recentGroup] — resume should start at BOUNDARY.
	old := buildHistory(2, 100)
	boundary := NewBoundaryMessage("摘要1", CompactMetadata{Type: "auto"})
	recent := buildHistory(1, 100)

	var history []agent.Message
	history = append(history, old...)
	history = append(history, boundary)
	history = append(history, recent...)

	out := MessagesAfterCompactBoundary(history)
	if !IsBoundaryMessage(out[0]) {
		t.Fatalf("resume must start at the boundary marker, got role=%q", out[0].Role)
	}
	// boundary (1) + recent group (4) = 5.
	if len(out) != 1+len(recent) {
		t.Fatalf("got %d want %d", len(out), 1+len(recent))
	}
}

func TestMessagesAfterCompactBoundary_PicksLastOfMultiple(t *testing.T) {
	b1 := NewBoundaryMessage("摘要1", CompactMetadata{Type: "auto"})
	b2 := NewBoundaryMessage("摘要2", CompactMetadata{Type: "auto"})
	mid := buildHistory(1, 50)
	tail := buildHistory(1, 50)

	var history []agent.Message
	history = append(history, b1)
	history = append(history, mid...)
	history = append(history, b2)
	history = append(history, tail...)

	out := MessagesAfterCompactBoundary(history)
	// Must start at b2 (the LAST boundary), carrying its summary.
	if !IsBoundaryMessage(out[0]) || out[0].Content[0].Text != "摘要2" {
		t.Fatalf("must resume from the LAST boundary; got %+v", out[0])
	}
	if len(out) != 1+len(tail) {
		t.Fatalf("got %d want %d", len(out), 1+len(tail))
	}
}

// TestBoundaryReplay_LeavesNonBoundaryUntouched ensures the rewrite only touches
// boundary markers.
func TestBoundaryReplay_LeavesNonBoundaryUntouched(t *testing.T) {
	history := buildHistory(2, 100)
	out := BoundaryToReplayMessages(history)
	if len(out) != len(history) {
		t.Fatalf("non-boundary history length must be preserved: got %d want %d", len(out), len(history))
	}
	for i := range out {
		if out[i].Role != history[i].Role {
			t.Errorf("msg %d role changed: %q -> %q", i, history[i].Role, out[i].Role)
		}
	}
}

// assertNoOrphans asserts every tool_result has its tool_use and vice versa.
func assertNoOrphans(t *testing.T, msgs []agent.Message, label string) {
	t.Helper()
	uses := collectToolUseIDs(msgs)
	refs := collectToolResultRefs(msgs)
	for ref := range refs {
		if !uses[ref] {
			t.Errorf("%s: orphan tool_result for %q (tool_use split away)", label, ref)
		}
	}
	for id := range uses {
		if !refs[id] {
			t.Errorf("%s: tool_use %q lost its tool_result", label, id)
		}
	}
}
