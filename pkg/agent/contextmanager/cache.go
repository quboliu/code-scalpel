package contextmanager

import "github.com/quboliu/code-scalpel/backend/pkg/agent"

// Phase 3 — prompt cache breakpoints (ADR 0016 §六, cc-context-port-spec §6).
//
// Goal: make each turn re-play a long history cheaply by reusing the model-side
// prompt cache for the STABLE prefix (system prompt + tools + history prefix),
// while the most-recent turn stays fresh. Compaction resets the cache lineage:
// the boundary marker changes the prefix, so the old cache key no longer matches.
//
// Provider reality (this is the load-bearing decision — do NOT stuff fields a
// provider does not support):
//
//   - DeepSeek / OpenAI-compatible (the provider this product ships): prompt
//     caching is AUTOMATIC, server-side prefix caching ("Context Caching on Disk").
//     There is NO cache_control / ephemeral request field — the API matches the
//     longest common prefix of consecutive requests on its own and reports it via
//     usage.prompt_cache_hit_tokens. Our agentLLMAdapter (pkg/api/agent_llm_adapter.go) joins
//     SystemPromptBlocks into a single system string and sends OpenAI-shaped
//     requests, so any ContentBlock-level cache_control would be dropped at that
//     boundary anyway. For DeepSeek, Phase 3 therefore reduces to ONE rule:
//     KEEP THE PREFIX STABLE so the server's automatic prefix match keeps hitting,
//     and let a compaction boundary naturally break the prefix (= lineage reset
//     happens for free, no explicit reset code needed).
//
//   - Anthropic (claude): supports explicit cache_control:{type:"ephemeral"}
//     breakpoints. The existing SystemPromptBlock.CacheControl="ephemeral" field
//     (pkg/agent/system_prompt.go) already marks the stable system prefix for that
//     path. Wiring an Anthropic provider into the harness is out of scope here; the
//     PrefixStable signal below is the hook a future Anthropic adapter would read to
//     decide whether to place a cache_control breakpoint on the history prefix this
//     turn (skip it the turn right after a compaction, since the prefix changed).
//
// So this file deliberately adds NO new request fields. It provides a small, pure
// lineage signal (PrefixStable) that is true exactly when the replay prefix is the
// same shape as last turn — usable by a cache-control-capable provider, and harmless
// for DeepSeek (whose automatic caching already keys on the literal prefix).

// PrefixStable reports whether the prompt prefix is stable enough this turn for the
// model-side cache to hit — i.e. whether a compaction just reset the lineage.
//
// Lineage is considered BROKEN (returns false) when the most-recent compact boundary
// is the very first message of the replayed history, which is exactly the turn
// immediately after a compaction: the boundary + summary replaced the old prefix, so
// the cached prefix from prior turns no longer matches and the next request will
// (re)create cache rather than read it. On every other turn the prefix is the stable
// continuation of the prior turn and the cache can be reused.
//
// For DeepSeek this is informational (the server matches the literal prefix
// regardless); for an Anthropic adapter it gates whether to emit a cache_control
// breakpoint on the history prefix this turn.
func PrefixStable(replayHistory []agent.Message) bool {
	if len(replayHistory) == 0 {
		return true
	}
	// A boundary sitting at index 0 means this is the post-compaction turn: the
	// prefix was just rewritten, so the cache lineage is broken for this turn.
	return !IsBoundaryMessage(replayHistory[0])
}
