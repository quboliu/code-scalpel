package agent

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"strings"
	"time"
)

// HookEvent identifies when a hook fires.
type HookEvent string

const (
	HookPreToolUse  HookEvent = "pre_tool_use"
	HookPostToolUse HookEvent = "post_tool_use"
	HookPreCompact  HookEvent = "pre_compact"
	HookPostCompact HookEvent = "post_compact"
	HookPostSession HookEvent = "post_session"
)

// HookAction defines what a hook does.
type HookAction string

const (
	HookActionLog   HookAction = "log"   // log a message
	HookActionShell HookAction = "shell" // run a shell command
	HookActionDeny  HookAction = "deny"  // block the tool execution
)

// HookConfig defines a single hook rule.
type HookConfig struct {
	ToolName string     `json:"tool_name,omitempty"` // "*" or specific tool; empty = all
	Action   HookAction `json:"action"`
	Command  string     `json:"command,omitempty"` // shell command (for HookActionShell)
	Message  string     `json:"message,omitempty"` // message (for HookActionLog/Deny)
	Timeout  string     `json:"timeout,omitempty"` // e.g. "5s" (for shell)
}

// HooksConfig is the top-level configuration loaded from a hooks file.
type HooksConfig struct {
	PreToolUse  []HookConfig `json:"pre_tool_use,omitempty"`
	PostToolUse []HookConfig `json:"post_tool_use,omitempty"`
	PreCompact  []HookConfig `json:"pre_compact,omitempty"`
	PostCompact []HookConfig `json:"post_compact,omitempty"`
	PostSession []HookConfig `json:"post_session,omitempty"`
}

// HookContext carries information about the current tool execution.
type HookContext struct {
	ToolName   string
	Input      map[string]any
	Output     string
	ResultSize int
	Duration   time.Duration
	IsError    bool
	SessionID  string
}

// HookManager loads and executes hooks.
type HookManager struct {
	hooks map[HookEvent][]HookConfig
}

// NewHookManager creates an empty hook manager.
func NewHookManager() *HookManager {
	return &HookManager{hooks: make(map[HookEvent][]HookConfig)}
}

// LoadFromFile loads hook configuration from a JSON file.
// Returns nil error if the file doesn't exist (hooks are optional).
func (m *HookManager) LoadFromFile(path string) error {
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil // hooks are optional
		}
		return fmt.Errorf("read hooks file: %w", err)
	}

	var cfg HooksConfig
	if err := json.Unmarshal(data, &cfg); err != nil {
		return fmt.Errorf("parse hooks file: %w", err)
	}

	m.hooks[HookPreToolUse] = cfg.PreToolUse
	m.hooks[HookPostToolUse] = cfg.PostToolUse
	m.hooks[HookPreCompact] = cfg.PreCompact
	m.hooks[HookPostCompact] = cfg.PostCompact
	m.hooks[HookPostSession] = cfg.PostSession
	return nil
}

// HasHooks returns true if any hooks are configured.
func (m *HookManager) HasHooks() bool {
	for _, hooks := range m.hooks {
		if len(hooks) > 0 {
			return true
		}
	}
	return false
}

// RunHooks executes all hooks for the given event.
// Returns a non-nil error only if a "deny" hook matched.
func (m *HookManager) RunHooks(event HookEvent, hctx HookContext) error {
	hooks := m.hooks[event]
	for _, hook := range hooks {
		if !hookMatchesTool(hook, hctx.ToolName) {
			continue
		}
		if err := m.executeHook(hook, hctx); err != nil {
			return err
		}
	}
	return nil
}

func hookMatchesTool(hook HookConfig, toolName string) bool {
	if hook.ToolName == "" || hook.ToolName == "*" {
		return true
	}
	return hook.ToolName == toolName
}

func (m *HookManager) executeHook(hook HookConfig, hctx HookContext) error {
	switch hook.Action {
	case HookActionLog:
		msg := expandHookTemplate(hook.Message, hctx)
		slog.Info("agent: hook", "event", "log", "tool", hctx.ToolName, "message", msg)
		return nil

	case HookActionShell:
		return m.executeShellHook(hook, hctx)

	case HookActionDeny:
		msg := expandHookTemplate(hook.Message, hctx)
		if msg == "" {
			msg = "blocked by hook configuration"
		}
		return fmt.Errorf("hook denied: %s", msg)

	default:
		slog.Warn("agent: unknown hook action", "action", hook.Action)
		return nil
	}
}

func (m *HookManager) executeShellHook(hook HookConfig, hctx HookContext) error {
	if hook.Command == "" {
		return nil
	}

	timeout := 5 * time.Second
	if hook.Timeout != "" {
		if d, err := time.ParseDuration(hook.Timeout); err == nil {
			timeout = d
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()

	cmd := expandHookTemplate(hook.Command, hctx)
	c := exec.CommandContext(ctx, "sh", "-c", cmd)

	output, err := c.CombinedOutput()
	if err != nil {
		slog.Warn("agent: shell hook failed", "command", cmd, "error", err, "output", string(output))
		return nil // shell hook failures are non-blocking by default
	}
	return nil
}

// expandHookTemplate does simple template expansion on a hook string.
func expandHookTemplate(template string, hctx HookContext) string {
	r := strings.NewReplacer(
		"{{.ToolName}}", hctx.ToolName,
		"{{.SessionID}}", hctx.SessionID,
		"{{.ResultSize}}", fmt.Sprintf("%d", hctx.ResultSize),
		"{{.Duration}}", hctx.Duration.String(),
	)
	return r.Replace(template)
}

// --- HookMiddleware bridges HookManager into the ToolDispatcher middleware chain ---

// HookMiddleware runs configured hooks before/after tool execution.
type HookMiddleware struct {
	Manager   *HookManager
	SessionID string
}

func (m *HookMiddleware) Before(_ context.Context, toolName string, args map[string]any) error {
	if m.Manager == nil {
		return nil
	}
	return m.Manager.RunHooks(HookPreToolUse, HookContext{
		ToolName:  toolName,
		Input:     args,
		SessionID: m.SessionID,
	})
}

func (m *HookMiddleware) After(_ context.Context, toolName string, args map[string]any, result any, err error) (any, error) {
	if m.Manager == nil {
		return result, err
	}
	output := fmt.Sprintf("%v", result)
	_ = m.Manager.RunHooks(HookPostToolUse, HookContext{
		ToolName:   toolName,
		Input:      args,
		Output:     output,
		ResultSize: len(output),
		IsError:    err != nil,
		SessionID:  m.SessionID,
	})
	return result, err
}
