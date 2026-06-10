// Package contextmanager implements the unified Agent Harness context window
// management (ADR 0016 §六, Phase 1). It is a small set of pure functions that
// the agent loop calls to:
//
//   - estimate the token cost of content blocks (EstimateTokens),
//   - window a loaded conversation history down to a token budget without ever
//     splitting a tool_use from its tool_result (WindowToBudget),
//   - convert stored models.Message rows back into the loop's agent.Message
//     type, preserving the full trajectory (ToLLMMessages).
//
// Phase 1 only windows (drops the oldest complete turns); compaction /
// summarization is deferred to Phase 2. The package is deliberately dependency
// -light (no DB, no LLM) so the windowing policy is trivially unit-testable —
// in particular the hard invariant from ADR 0016 §二 that tool_use ↔ tool_result
// pairing is never broken.
package contextmanager

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// Budget describes the token window available to the conversation history.
// The effective threshold is ContextLimit - OutputReserve - CompactBuffer:
//   - ContextLimit  — the model's full context window.
//   - OutputReserve — tokens held back for the model's own output this turn.
//   - CompactBuffer — slack so we window proactively before hitting the wall
//     (CC reserves a similar headroom before compaction kicks in).
type Budget struct {
	ContextLimit  int
	OutputReserve int
	CompactBuffer int
}

// Threshold returns the maximum number of history tokens allowed under this
// budget: ContextLimit - OutputReserve - CompactBuffer. A non-positive result
// is clamped to 0 (everything would be dropped down to the most recent turn).
func (b Budget) Threshold() int {
	t := b.ContextLimit - b.OutputReserve - b.CompactBuffer
	if t < 0 {
		return 0
	}
	return t
}

// charsPerToken is the divisor used to convert an estimated character count to
// a token count. ~3.5 chars/token is a conservative English-leaning ratio; we
// then pad the result by 4:3 (see EstimateTokens) to over-estimate rather than
// under-estimate, mirroring CC's tokenCountWithEstimation which deliberately
// errs high so windowing triggers before a real prompt_too_long.
const charsPerToken = 3.5

// EstimateTokens returns a padded token estimate for a slice of content blocks.
//
// It sums an estimate for every block — text, tool_use (name + JSON input), and
// tool_result (referenced id + content) — then applies a 4:3 padding factor so
// the estimate runs high (CC tokenCountWithEstimation parity). Estimating high
// is safe: it makes WindowToBudget drop a turn slightly earlier than strictly
// necessary, never later, so we never overshoot the model's real window.
func EstimateTokens(blocks []agent.ContentBlock) int {
	chars := 0
	for i := range blocks {
		b := blocks[i]
		switch b.Type {
		case "text":
			chars += len(b.Text)
		case "tool_use":
			chars += len(b.ToolName)
			chars += len(b.Input)
		case "tool_result":
			chars += len(b.ToolUseIDRef)
			chars += len(b.Content)
		default:
			// Unknown block kind — count whatever text-ish fields it carries so
			// the estimate degrades gracefully rather than dropping to zero.
			chars += len(b.Text) + len(b.Content) + len(b.Input)
		}
		// Small per-block structural overhead (block framing / role markers).
		chars += 8
	}

	base := float64(chars) / charsPerToken
	// 4:3 padding — over-estimate by a third (CC-style).
	padded := base * 4.0 / 3.0
	return int(padded) + 1
}

// estimateMessageTokens estimates the tokens for one whole message (its blocks
// plus a small per-message envelope for the role).
func estimateMessageTokens(m agent.Message) int {
	return EstimateTokens(m.Content) + 4
}

// WindowToBudget trims a conversation history (oldest → newest) down to fit the
// budget threshold, dropping the OLDEST messages first while preserving the
// most recent ones.
//
// Hard invariant (ADR 0016 §二): the truncation granularity is a COMPLETE TURN
// GROUP, never an individual message. A turn group is:
//
//	user → assistant(may contain tool_use) → tool_result(role=user/tool) → …
//	up to (but not including) the next user-initiated turn.
//
// A tool_use block and its corresponding tool_result therefore always live in
// the same group, so we can never strand a tool_result without its tool_use (or
// vice versa): a group is either kept whole or dropped whole.
//
// Policy: keep as many of the most-recent whole groups as fit under
// b.Threshold(). If even the single most-recent group exceeds the threshold we
// still keep that one group (dropping it would leave an empty history and lose
// the current turn); Phase 2 compaction will shrink an over-large group.
func WindowToBudget(history []agent.Message, b Budget) []agent.Message {
	if len(history) == 0 {
		return history
	}

	groups := groupTurns(history)
	threshold := b.Threshold()

	// Per-group token totals.
	groupTokens := make([]int, len(groups))
	for i, g := range groups {
		sum := 0
		for _, m := range g {
			sum += estimateMessageTokens(m)
		}
		groupTokens[i] = sum
	}

	// Walk from the newest group backwards, accumulating until adding the next
	// (older) group would exceed the threshold.
	total := 0
	startGroup := len(groups) // index of first KEPT group
	for i := len(groups) - 1; i >= 0; i-- {
		if total+groupTokens[i] > threshold && startGroup != len(groups) {
			// Adding this older group would overflow, and we already kept at
			// least one newer group — stop here.
			break
		}
		total += groupTokens[i]
		startGroup = i
		if total > threshold {
			// The kept set (which now includes at least this group) is already
			// over budget; keeping older groups can only make it worse, so stop.
			// This handles the "single most-recent group alone exceeds budget"
			// case — we keep exactly that group rather than returning empty.
			break
		}
	}

	// Flatten the kept groups back into a flat message slice.
	var out []agent.Message
	for i := startGroup; i < len(groups); i++ {
		out = append(out, groups[i]...)
	}
	return out
}

// groupTurns partitions a flat oldest→newest message slice into complete turn
// groups. A new group begins at each user-role message that is NOT purely a
// tool_result carrier.
//
// In the Anthropic message shape a tool_result is delivered as a user(or tool)-
// role message whose blocks are all tool_result. Such a message continues the
// current assistant turn (it answers a tool_use) and must NOT start a new group
// — otherwise the assistant(tool_use) and its tool_result would land in
// different groups and could be split by windowing. We therefore only start a
// new group on a "fresh" user message (one that contains a non-tool_result
// block, or has no blocks at all, i.e. a genuine user prompt).
func groupTurns(history []agent.Message) [][]agent.Message {
	var groups [][]agent.Message
	var cur []agent.Message

	for _, m := range history {
		if startsNewTurn(m) && len(cur) > 0 {
			groups = append(groups, cur)
			cur = nil
		}
		cur = append(cur, m)
	}
	if len(cur) > 0 {
		groups = append(groups, cur)
	}
	return groups
}

// startsNewTurn reports whether message m begins a new user turn. A message
// starts a new turn when it is a user-role message that is a genuine prompt
// rather than a tool_result carrier (a tool_result carrier continues the
// preceding assistant turn and must stay grouped with the tool_use it answers).
func startsNewTurn(m agent.Message) bool {
	if m.Role != agent.RoleUser {
		return false
	}
	// A user message carrying ONLY tool_result blocks is a tool-result carrier:
	// it continues the current turn, so it does not start a new group.
	if len(m.Content) > 0 && allToolResults(m.Content) {
		return false
	}
	return true
}

// allToolResults reports whether every block in the slice is a tool_result
// (and the slice is non-empty).
func allToolResults(blocks []agent.ContentBlock) bool {
	if len(blocks) == 0 {
		return false
	}
	for i := range blocks {
		b := blocks[i]
		if b.Type != "tool_result" {
			return false
		}
	}
	return true
}

// ToLLMMessages converts stored models.Message rows (Content = JSON string of a
// []agent.ContentBlock, ordered oldest → newest) into the loop's agent.Message
// type, preserving role and the full content-block trajectory (text / tool_use
// / tool_result). Rows whose Content fails to unmarshal are skipped rather than
// aborting the whole history — a single corrupt row should not blind the loop
// to the rest of the conversation.
func ToLLMMessages(rows []models.Message) []agent.Message {
	out := make([]agent.Message, 0, len(rows))
	for i := range rows {
		r := rows[i]
		var blocks []agent.ContentBlock
		if len(r.Content) > 0 {
			if err := json.Unmarshal([]byte(r.Content), &blocks); err != nil {
				continue
			}
		}
		out = append(out, agent.Message{
			Role:    agent.Role(r.Role),
			Content: blocks,
		})
	}
	return out
}
