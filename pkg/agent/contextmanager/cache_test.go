package contextmanager

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// TestPrefixStable_EmptyIsStable: an empty replay history has nothing to break.
func TestPrefixStable_EmptyIsStable(t *testing.T) {
	if !PrefixStable(nil) {
		t.Fatal("empty history should be considered prefix-stable")
	}
}

// TestPrefixStable_NormalTurnIsStable: a plain (non-boundary-led) history is the
// stable continuation of the prior turn, so the model-side cache can be reused.
func TestPrefixStable_NormalTurnIsStable(t *testing.T) {
	history := buildHistory(3, 100)
	if !PrefixStable(history) {
		t.Fatal("a non-compacted turn should be prefix-stable")
	}
}

// TestPrefixStable_PostCompactionTurnBreaksLineage: the turn immediately after a
// compaction starts with the boundary marker — the prefix was just rewritten, so
// the cache lineage is broken for this turn.
func TestPrefixStable_PostCompactionTurnBreaksLineage(t *testing.T) {
	boundary := NewBoundaryMessage("摘要", CompactMetadata{Type: "auto"})
	recent := buildHistory(2, 100)
	replay := append([]agent.Message{boundary}, recent...)

	if PrefixStable(replay) {
		t.Fatal("the post-compaction turn (boundary at head) must break cache lineage")
	}
}

// TestPrefixStable_BoundaryNotAtHeadIsStable: once the boundary is no longer at the
// head (a later turn has appended fresh messages and the replay slice begins with
// the boundary only on the first post-compact turn), the prefix is again stable.
// Here we simulate a replay that does NOT start with a boundary.
func TestPrefixStable_BoundaryMidHistoryIsStable(t *testing.T) {
	// In practice MessagesAfterCompactBoundary keeps the boundary at index 0; this
	// guards the pure predicate: only a head boundary breaks lineage.
	pre := buildHistory(1, 50)
	boundary := NewBoundaryMessage("摘要", CompactMetadata{Type: "auto"})
	var replay []agent.Message
	replay = append(replay, pre...)
	replay = append(replay, boundary)
	if !PrefixStable(replay) {
		t.Fatal("a boundary that is not at the head must not break lineage")
	}
}
