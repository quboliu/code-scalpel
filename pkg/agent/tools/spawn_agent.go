package tools

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// ChildSpawner is the interface for spawning child agents.
// This avoids an import cycle between tools and agent packages.
type ChildSpawner interface {
	SpawnChild(ctx context.Context, parentSessionID uuid.UUID, projectID string, opts agent.SpawnOptions) (*agent.SubAgent, error)
}

// SpawnAgentTool allows the LLM to spawn a child agent for complex sub-tasks.
// The child agent runs synchronously with its own independent message history.
type SpawnAgentTool struct {
	Spawner   ChildSpawner
	SessionID uuid.UUID // Current session ID (set per-session)
	ProjectID string    // Current project ID (set per-session)
}

func (t *SpawnAgentTool) Name() string { return "spawn_agent" }
func (t *SpawnAgentTool) Description() string {
	return "启动一个子 Agent 来处理复杂的独立子任务。子 Agent 拥有独立的对话历史和工具集，" +
		"适合需要多步推理的子问题。返回子 Agent 的分析结果。"
}
func (t *SpawnAgentTool) IsReadOnly() bool          { return true }
func (t *SpawnAgentTool) IsConcurrencySafe() bool   { return true }
func (t *SpawnAgentTool) Category() agent.ToolCategory { return agent.ToolCategoryMeta }

func (t *SpawnAgentTool) Parameters() []agent.ToolParam {
	return []agent.ToolParam{
		{Name: "prompt", Type: "string", Required: true, Description: "子 Agent 的任务描述"},
		{Name: "allowed_tools", Type: "array", Required: false, Description: "允许子 Agent 使用的工具名列表（不指定则允许全部）"},
		{Name: "max_steps", Type: "integer", Required: false, Description: "子 Agent 最大步数（默认 10）"},
	}
}

func (t *SpawnAgentTool) Validate(args map[string]any) error {
	return requireString(args, "prompt")
}

func (t *SpawnAgentTool) Execute(ctx context.Context, args map[string]any) (any, error) {
	if t.Spawner == nil {
		return nil, fmt.Errorf("child spawner not configured")
	}

	prompt := getString(args, "prompt")
	allowedTools := getStringSlice(args, "allowed_tools")
	maxSteps := getInt(args, "max_steps", 10)

	child, err := t.Spawner.SpawnChild(ctx, t.SessionID, t.ProjectID, agent.SpawnOptions{
		Prompt:       prompt,
		AllowedTools: allowedTools,
		MaxSteps:     maxSteps,
	})
	if err != nil {
		return nil, fmt.Errorf("spawn child agent: %w", err)
	}

	if child.Status == agent.SubAgentStatusFailed {
		return map[string]any{
			"status": "failed",
			"error":  child.Error,
		}, nil
	}

	return map[string]any{
		"status": string(child.Status),
		"result": child.Result,
	}, nil
}
