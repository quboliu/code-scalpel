package agent

import (
	"context"
	"math"
)

// CompactableTools lists tools whose results can be safely compressed over time.
// These are read-only query tools whose output can be re-fetched if needed.
var CompactableTools = map[string]bool{
	"list_packages":          true,
	"list_package_contents":  true,
	"search_entities":        true,
	"get_entity_detail":      true,
	"get_file_declarations":  true,
	"get_callers":            true,
	"get_callees":            true,
	"get_call_path":          true,
	"get_call_hotspots":      true,
	"get_complexity_report":  true,
	"get_coupling_report":    true,
	"get_goroutine_launches": true,
	"detect_circular_deps":   true,
	"detect_dead_code":       true,
	"detect_write_conflicts": true,
	"get_field_access":       true,
	"get_implementations":    true,
	"get_interfaces_of":      true,
	"analyze_impact":         true,
	"execute_cypher":         true,
	"get_source_code":        true,
}

// MicroCompactStrategy compresses old tool results using time-decay rules.
// No LLM call is needed — this is a pure rule-based strategy.
//
// Decay tiers:
//   - Last N rounds: full output preserved
//   - Medium-age rounds: truncated to MediumMaxChars
//   - Old rounds: truncated to OldMaxChars
//   - Error results: always preserved in full
type MicroCompactStrategy struct {
	FullKeepRounds   int // rounds to keep in full (default 3)
	MediumKeepRounds int // boundary for medium truncation (default 8)
	MediumMaxChars   int // max chars for medium-age results (default 2000)
	OldMaxChars      int // max chars for old results (default 500)
}

func (s *MicroCompactStrategy) Name() string { return "micro" }

func (s *MicroCompactStrategy) defaults() (fullKeep, medKeep, medMax, oldMax int) {
	fullKeep = s.FullKeepRounds
	if fullKeep <= 0 {
		fullKeep = 3
	}
	medKeep = s.MediumKeepRounds
	if medKeep <= 0 {
		medKeep = 8
	}
	medMax = s.MediumMaxChars
	if medMax <= 0 {
		medMax = 2000
	}
	oldMax = s.OldMaxChars
	if oldMax <= 0 {
		oldMax = 500
	}
	return
}

func (s *MicroCompactStrategy) Compact(_ context.Context, messages []Message) ([]Message, error) {
	fullKeep, medKeep, medMax, oldMax := s.defaults()

	// Identify round boundaries: each assistant→tool pair is one round
	rounds := identifyRounds(messages)
	totalRounds := len(rounds)

	result := make([]Message, len(messages))
	for i, msg := range messages {
		if msg.Role != RoleTool {
			result[i] = msg
			continue
		}

		roundIdx := findRoundForMessage(rounds, i)
		age := totalRounds - roundIdx // 1 = most recent round

		compacted := make([]ContentBlock, len(msg.Content))
		for j := range msg.Content {
			block := msg.Content[j]
			if block.Type != "tool_result" || block.IsError {
				compacted[j] = block
				continue
			}

			// Determine max chars based on age
			maxChars := s.maxCharsForAge(age, fullKeep, medKeep, medMax, oldMax)
			if maxChars == math.MaxInt || len(block.Content) <= maxChars {
				compacted[j] = block
			} else {
				compacted[j] = ContentBlock{
					Type:         block.Type,
					ToolUseIDRef: block.ToolUseIDRef,
					Content:      block.Content[:maxChars] + "\n...[历史数据已压缩，如需完整数据请重新查询]",
					IsError:      false,
				}
			}
		}
		result[i] = Message{Role: msg.Role, Content: compacted}
	}

	return result, nil
}

func (s *MicroCompactStrategy) maxCharsForAge(age, fullKeep, medKeep, medMax, oldMax int) int {
	switch {
	case age <= fullKeep:
		return math.MaxInt // no limit
	case age <= medKeep:
		return medMax
	default:
		return oldMax
	}
}

// round tracks a logical round boundary in the message list.
type round struct {
	startIdx int // index of the assistant message
	endIdx   int // index of the tool result message (inclusive)
}

// identifyRounds finds assistant→tool pairs in the message list.
func identifyRounds(messages []Message) []round {
	var rounds []round
	for i := 0; i < len(messages); i++ {
		if messages[i].Role == RoleAssistant {
			// Look for the next tool message
			if i+1 < len(messages) && messages[i+1].Role == RoleTool {
				rounds = append(rounds, round{startIdx: i, endIdx: i + 1})
				i++ // skip the tool message
			} else {
				// Assistant without a following tool message (e.g. final response)
				rounds = append(rounds, round{startIdx: i, endIdx: i})
			}
		}
	}
	return rounds
}

// findRoundForMessage returns the 1-based round index for a message at idx.
// Returns 0 if not found in any round.
func findRoundForMessage(rounds []round, idx int) int {
	for i, r := range rounds {
		if idx >= r.startIdx && idx <= r.endIdx {
			return i + 1
		}
	}
	return 0
}
