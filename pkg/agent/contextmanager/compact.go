package contextmanager

import (
	"context"
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// Phase 2 — full compaction (ADR 0016 §六, cc-context-port-spec §4).
//
// When a loaded conversation history exceeds the budget threshold, Phase 1 alone
// would drop the OLDEST turn groups outright (history is lost). Phase 2 instead
// summarizes the older groups into a single "compact summary" via a cheap model
// (Haiku-class), keeps the most recent N groups verbatim, and records a compact
// boundary marker so resume/replay can start AFTER the boundary (CC
// getMessagesAfterCompactBoundary). The summary preserves the gist of the dropped
// history rather than losing it.
//
// Hard invariant (ADR 0016 §二, carried over from Phase 1): compaction operates
// strictly at COMPLETE TURN-GROUP granularity. The summarized "older" slice and
// the kept "recent" slice are each a whole number of turn groups, so a tool_use
// and its tool_result are never split across the boundary — the summary reads the
// older groups as plain text (it never replays a lone tool_result), and the recent
// groups are kept intact. Therefore compaction can NEVER produce an orphan
// tool_result or a tool_use without its result.

// BoundaryBlockType is the ContentBlock.Type discriminator for a compact boundary
// marker. A boundary message is a single Role=system message carrying exactly one
// block of this type: its Text is the human/LLM-readable summary of the
// summarized older history, and its Content is the JSON-encoded CompactMetadata.
// It is a regular Message row in the unified store (jsonb content + text role), so
// it survives restart with no schema migration (ADR 0016 §六 boundary 落库).
const BoundaryBlockType = "compact_boundary"

// CompactMetadata mirrors CC's compactMetadata (cc-context-port-spec §5.1). It is
// JSON-encoded into the boundary block's Content field for audit / resume.
type CompactMetadata struct {
	// Type is "auto" (threshold-triggered) or "manual" (explicit /compact). Phase 2
	// only fires the auto path; the field is kept for parity + future manual compact.
	Type string `json:"type"`
	// PreCompactTokens is the estimated token count of the history that was
	// summarized away (the older groups), for observability.
	PreCompactTokens int `json:"pre_compact_tokens"`
	// SummarizedGroups is how many turn groups were folded into the summary.
	SummarizedGroups int `json:"summarized_groups"`
}

// Summarizer summarizes the older portion of a conversation into a single compact
// summary string. It is injected (not implemented here) so the contextmanager
// package stays dependency-light and the LLM call lives in the loop wiring — the
// same injection pattern Phase 1 uses for windowFn/toLLMFn to avoid an import
// cycle. The summary text should follow CompactSummaryInstructions (9 sections).
type Summarizer func(ctx context.Context, history []agent.Message) (string, error)

// Compactor orchestrates Phase 2 full compaction. It is configured with the same
// Budget Phase 1 uses (so the trigger threshold is consistent), the number of most
// recent turn groups to keep verbatim, and a Summarizer closure.
type Compactor struct {
	Budget Budget
	// KeepRecentGroups is how many of the most recent turn groups are kept verbatim
	// after compaction (the rest are summarized). Clamped to >= 1 so the live turn
	// always survives. A small value (e.g. 4) keeps recent context sharp.
	KeepRecentGroups int
	// Summarize turns the older turn groups into a compact summary string. When nil
	// the Compactor is inert (ShouldCompact stays false, Compact is a no-op), which
	// degrades cleanly to pure Phase 1 windowing — zero regression when no cheap
	// model is wired.
	Summarize Summarizer
}

// CompactResult is the outcome of a Compact call.
type CompactResult struct {
	// Compacted reports whether summarization actually happened. False means the
	// caller should fall back to plain Phase 1 windowing (e.g. nothing older to
	// summarize, summarizer not wired, or summarizer failed).
	Compacted bool
	// Boundary is the boundary marker message to persist + prepend (Role=system,
	// one compact_boundary block). Only set when Compacted is true.
	Boundary agent.Message
	// Recent is the kept-verbatim most-recent turn groups (flattened, oldest→newest).
	// Only set when Compacted is true. The post-compact replay history is
	// [Boundary] ++ Recent.
	Recent []agent.Message
}

// keepRecentGroupsOrDefault clamps KeepRecentGroups to a sane minimum of 1.
func (c *Compactor) keepRecentGroupsOrDefault() int {
	if c.KeepRecentGroups < 1 {
		return 1
	}
	return c.KeepRecentGroups
}

// ShouldCompact reports whether the loaded history is over budget AND there is
// something to compact (a configured summarizer + at least one older group beyond
// the keep-recent window). It uses the SAME estimate + threshold as Phase 1's
// WindowToBudget, so the two stay consistent.
func (c *Compactor) ShouldCompact(history []agent.Message) bool {
	if c == nil || c.Summarize == nil || len(history) == 0 {
		return false
	}
	// Must have more groups than we keep verbatim — otherwise there is nothing older
	// to summarize and compaction would be a no-op (Phase 1 windowing handles it).
	groups := groupTurns(history)
	if len(groups) <= c.keepRecentGroupsOrDefault() {
		return false
	}
	// Over-budget trigger: total estimate exceeds the threshold (CC fires auto-compact
	// at the same proactive threshold Phase 1 windows at).
	total := 0
	for _, m := range history {
		total += estimateMessageTokens(m)
	}
	return total > c.Budget.Threshold()
}

// Compact summarizes the older turn groups of history into a single boundary
// summary, keeping the most recent KeepRecentGroups verbatim.
//
// On success it returns Compacted=true with the boundary marker + the kept recent
// groups; the caller persists the boundary to the store and replays
// [boundary] ++ recent. On any soft failure (nothing to compact, summarizer error)
// it returns Compacted=false and the caller falls back to Phase 1 windowing — the
// circuit-breaker accounting lives in the caller (loop.go) so a failed summary
// never strands the turn.
//
// Group-boundary safety: older/recent are split on whole turn groups (groupTurns),
// so no tool_use↔tool_result pair is ever split across the summary boundary.
func (c *Compactor) Compact(ctx context.Context, history []agent.Message) (CompactResult, error) {
	if c == nil || c.Summarize == nil || len(history) == 0 {
		return CompactResult{}, nil
	}

	groups := groupTurns(history)
	keep := c.keepRecentGroupsOrDefault()
	if len(groups) <= keep {
		// Nothing older to summarize — let the caller window instead.
		return CompactResult{}, nil
	}

	olderGroups := groups[:len(groups)-keep]
	recentGroups := groups[len(groups)-keep:]

	var older []agent.Message
	for _, g := range olderGroups {
		older = append(older, g...)
	}
	var recent []agent.Message
	for _, g := range recentGroups {
		recent = append(recent, g...)
	}

	preCompactTokens := 0
	for _, m := range older {
		preCompactTokens += estimateMessageTokens(m)
	}

	summary, err := c.Summarize(ctx, older)
	if err != nil {
		// Soft failure — caller falls back to windowing + bumps the circuit breaker.
		return CompactResult{}, err
	}
	if summary == "" {
		// Empty summary is useless; treat as not-compacted so we don't replace real
		// history with nothing.
		return CompactResult{}, nil
	}

	boundary := NewBoundaryMessage(summary, CompactMetadata{
		Type:             "auto",
		PreCompactTokens: preCompactTokens,
		SummarizedGroups: len(olderGroups),
	})

	return CompactResult{
		Compacted: true,
		Boundary:  boundary,
		Recent:    recent,
	}, nil
}

// NewBoundaryMessage builds the compact boundary marker message: a single
// Role=system message carrying one compact_boundary block (Text=summary,
// Content=metadata JSON). It is the unit persisted to the store and prepended on
// replay (ADR 0016 §六).
func NewBoundaryMessage(summary string, meta CompactMetadata) agent.Message {
	metaJSON, _ := json.Marshal(meta)
	return agent.Message{
		Role: agent.RoleSystem,
		Content: []agent.ContentBlock{
			{
				Type:    BoundaryBlockType,
				Text:    summary,
				Content: string(metaJSON),
			},
		},
	}
}

// IsBoundaryMessage reports whether a message is a compact boundary marker (a
// Role=system message whose first block is a compact_boundary block).
func IsBoundaryMessage(m agent.Message) bool {
	if m.Role != agent.RoleSystem {
		return false
	}
	for i := range m.Content {
		b := m.Content[i]
		if b.Type == BoundaryBlockType {
			return true
		}
	}
	return false
}

// MessagesAfterCompactBoundary returns the suffix of history starting at the LAST
// compact boundary marker (inclusive), mirroring CC getMessagesAfterCompactBoundary
// (cc-context-port-spec §5.3). If there is no boundary it returns history
// unchanged. Resume/replay uses this so a reloaded conversation starts from the
// summary rather than re-reading the entire (already-summarized) prefix.
func MessagesAfterCompactBoundary(history []agent.Message) []agent.Message {
	idx := -1
	for i := len(history) - 1; i >= 0; i-- {
		if IsBoundaryMessage(history[i]) {
			idx = i
			break
		}
	}
	if idx < 0 {
		return history
	}
	return history[idx:]
}

// BoundarySummaryPrefix labels the replayed summary so the model knows the text is
// a compaction of earlier turns rather than a fresh user message.
const BoundarySummaryPrefix = "[历史摘要] 以下是更早对话的压缩摘要，请据此延续上下文：\n\n"

// BoundaryToReplayMessages rewrites any compact_boundary marker in a replay history
// into a plain Role=user text message carrying the summary, leaving all other
// messages untouched. The provider's text extractor only reads "text" blocks, so a
// raw compact_boundary block would be silently dropped at the API boundary and the
// summary lost — this rewrite makes the summary actually reach the model. It is
// applied at send time only; the persisted store row stays a typed boundary marker
// (so future loads still find it via MessagesAfterCompactBoundary).
func BoundaryToReplayMessages(history []agent.Message) []agent.Message {
	out := make([]agent.Message, 0, len(history))
	for _, m := range history {
		if !IsBoundaryMessage(m) {
			out = append(out, m)
			continue
		}
		summary := ""
		for i := range m.Content {
			b := m.Content[i]
			if b.Type == BoundaryBlockType {
				summary = b.Text
				break
			}
		}
		out = append(out, agent.TextMessage(agent.RoleUser, BoundarySummaryPrefix+summary))
	}
	return out
}

// CompactSummaryInstructions is the 9-section summary prompt (cc-context-port-spec
// §4.1, trimmed to this project's conversational surfaces and rendered in
// Singapore Chinese). It is the system prompt the injected Summarizer should use
// when calling the cheap model. The NO-TOOLS preamble matters: the summary turn
// must be plain text, never a tool call (a tool call would waste the summary turn).
const CompactSummaryInstructions = `你是对话历史压缩器。你的任务是把上面的对话历史压缩成一份详尽的摘要，重点保留用户的明确诉求、你已执行的动作、关键技术细节与结论，使得后续轮次在不重读全部历史的情况下也能无缝继续。

严格要求（务必遵守）：
- 只输出纯文本，绝不调用任何工具（工具调用会被拒绝并浪费这唯一的一轮）。
- 你已经拥有继续所需的全部上下文，无需再读取任何东西。
- 按下面 9 个小节组织摘要，缺项可写"无"，但小节标题必须保留。

摘要必须包含以下 9 个小节：
1. 主要诉求与意图：完整记录用户的全部明确请求与意图。
2. 关键技术概念：列出讨论到的重要技术概念、技术栈、框架。
3. 文件与代码片段：列出查看/修改/创建过的具体文件与代码段，关键处给出代码片段。
4. 错误与修复：列出遇到的错误以及如何修复的。
5. 问题解决：记录已解决的问题与仍在进行的排查。
6. 全部用户消息：逐条列出所有用户消息（不含工具结果）。
7. 待办事项：列出用户明确要求但尚未完成的任务。
8. 当前工作：详细描述在本次压缩前正在做的事情。
9. 下一步：列出最该接着做的下一步（如有）。`
