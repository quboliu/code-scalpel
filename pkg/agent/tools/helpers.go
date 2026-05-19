// Package tools contains individual Tool implementations for the agent engine.
package tools

import (
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
)

// Common arg helpers used by multiple tools.

func getString(args map[string]any, key string) string {
	v, _ := args[key].(string)
	return v
}

func getInt(args map[string]any, key string, def int) int {
	switch v := args[key].(type) {
	case float64:
		return int(v)
	case int:
		return v
	default:
		return def
	}
}

func getStringSlice(args map[string]any, key string) []string {
	raw, ok := args[key].([]any)
	if !ok {
		return nil
	}
	out := make([]string, 0, len(raw))
	for _, v := range raw {
		if s, ok := v.(string); ok {
			out = append(out, s)
		}
	}
	return out
}

func requireString(args map[string]any, key string) error {
	v, _ := args[key].(string)
	if v == "" {
		return fmt.Errorf("%s is required", key)
	}
	return nil
}

func requireProjectID(args map[string]any) error {
	return requireString(args, "project_id")
}

func parseUUID(args map[string]any, key string) (uuid.UUID, error) {
	raw, ok := args[key]
	if !ok {
		return uuid.Nil, fmt.Errorf("missing required arg: %s", key)
	}
	str, ok := raw.(string)
	if !ok {
		return uuid.Nil, fmt.Errorf("arg %s must be a string", key)
	}
	id, err := uuid.Parse(str)
	if err != nil {
		return uuid.Nil, fmt.Errorf("invalid UUID for %s: %w", key, err)
	}
	return id, nil
}

func getStringArg(args map[string]any, key string) string {
	if v, ok := args[key]; ok {
		if s, ok := v.(string); ok {
			return strings.TrimSpace(s)
		}
	}
	return ""
}

// parseCommaSeparatedUUIDs splits a comma-separated UUID string into a slice,
// silently dropping invalid entries. Used for the reference_document_ids tool
// arg (task 202605191058 D3).
func parseCommaSeparatedUUIDs(raw string) []uuid.UUID {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]uuid.UUID, 0, len(parts))
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if trimmed == "" {
			continue
		}
		id, err := uuid.Parse(trimmed)
		if err != nil {
			continue
		}
		out = append(out, id)
	}
	return out
}

func getStringFromMap(m map[string]any, key string) string {
	if v, ok := m[key]; ok {
		if s, ok := v.(string); ok {
			return s
		}
	}
	return ""
}

func getBool(args map[string]any, key string, def bool) bool {
	v, ok := args[key].(bool)
	if !ok {
		return def
	}
	return v
}

func timeNow() time.Time {
	return time.Now().UTC()
}

func timeNowUnixMilli() int64 {
	return time.Now().UnixMilli()
}
