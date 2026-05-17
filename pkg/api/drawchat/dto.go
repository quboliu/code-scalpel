// Package drawchat owns the V3 chat HTTP surface for DrawAgent.
//
// P6 scope is intentionally narrow: a single POST endpoint that streams SSE
// events back to the frontend. It does NOT yet wire pkg/agent.Engine (which
// has no public RunSkill yet) — instead it calls the configured LLM provider
// directly with the DrawAgent system prompt + per-engine cheatsheet from
// pkg/agent/tools/drawtools, and resolves @ mentions before the call.
//
// Tool-using ReAct loops are deferred to a follow-up (tracked in commands.md
// as "P6.5 Engine integration").
package drawchat

// Request is the V3 protocol body. Mirrors what useDrawAgentChat sends.
//
// The shape is forward-compatible with the eventual Engine-based path: when
// that lands, the handler reads the same fields and routes through Engine
// rather than calling Complete directly.
type Request struct {
	V          int      `json:"v"`                   // protocol version; must be 3
	Engine     string   `json:"engine" binding:"required"`
	ChartType  string   `json:"chart_type,omitempty"`
	Source     string   `json:"source,omitempty"`    // current editor contents (for modify-style asks)
	Message    string   `json:"message" binding:"required"`
	ProjectID  string   `json:"project_id,omitempty"`
	History    []Turn   `json:"history,omitempty"`   // prior turns; ignored in P6
}

// Turn is one historical message; reserved for multi-turn in a future commit.
type Turn struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}
