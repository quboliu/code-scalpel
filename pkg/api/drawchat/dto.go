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

// Request is the chat protocol body. Mirrors what useDrawAgentChat sends.
//
// The shape is forward-compatible with the eventual Engine-based path: when
// that lands, the handler reads the same fields and routes through Engine
// rather than calling Complete directly.
type Request struct {
	Engine     string   `json:"engine" binding:"required"`
	ChartType  string   `json:"chart_type,omitempty"`
	Source     string   `json:"source,omitempty"`    // current editor contents (for modify-style asks)
	Message    string   `json:"message" binding:"required"`
	ProjectID  string   `json:"project_id,omitempty"`
	History    []Turn   `json:"history,omitempty"`   // prior turns; ignored in P6

	// ParadigmVersionID 可选：前端 @图范式 选中后传入的图范式版本 ID（ADR 0014 §三）。
	// 若非空且引擎一致，则把该版本 BodyMarkdown 注入 systemPrompt（防漂移：引擎不一致则忽略）。
	// 优先级：显式传入 > DiagramSetID 绑定版本。
	ParadigmVersionID string `json:"paradigm_version_id,omitempty"`

	// DiagramSetID 可选：当前编辑的图 ID，用于自动读取其绑定的图范式。
	// 若 ParadigmVersionID 非空则本字段被覆盖（ParadigmVersionID 优先）。
	DiagramSetID string `json:"diagram_set_id,omitempty"`
}

// Turn is one historical message; reserved for multi-turn in a future commit.
type Turn struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}
