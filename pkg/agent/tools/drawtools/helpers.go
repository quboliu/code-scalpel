package drawtools

import (
	"regexp"
	"strings"
)

// Local arg helpers — kept private so the package is self-contained without
// reaching into the parent tools package's unexported helpers.

func stringArg(args map[string]any, key string) string {
	v, _ := args[key].(string)
	return strings.TrimSpace(v)
}

func intArg(args map[string]any, key string, def int) int {
	switch v := args[key].(type) {
	case float64:
		return int(v)
	case int:
		return v
	case int32:
		return int(v)
	case int64:
		return int(v)
	default:
		return def
	}
}

func stringSliceArg(args map[string]any, key string) []string {
	raw, ok := args[key].([]any)
	if !ok {
		return nil
	}
	out := make([]string, 0, len(raw))
	for _, v := range raw {
		if s, ok := v.(string); ok {
			t := strings.TrimSpace(s)
			if t != "" {
				out = append(out, t)
			}
		}
	}
	return out
}

// codeFenceRe matches ``` fences at the start / end of an LLM completion
// (with optional language tag).
var codeFenceRe = regexp.MustCompile("(?s)\\A\\s*```[a-zA-Z0-9_+-]*\\n(.*?)\\n?```\\s*\\z")

// stripCodeFence removes a single wrapping ``` ... ``` block if present,
// returning the inner content. LLMs frequently re-add the fence despite
// instructions to the contrary; this is a cheap safety net.
func stripCodeFence(s string) string {
	s = strings.TrimSpace(s)
	if m := codeFenceRe.FindStringSubmatch(s); m != nil {
		return m[1]
	}
	return s
}
