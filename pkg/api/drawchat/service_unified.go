package drawchat

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools"
)

// drawAllowedTools mirrors skills/draw_agent/SKILL.md allowed_tools. It is the
// tool whitelist injected into the unified loop so the LLM only sees the
// drawtools primitives + the read-only graph tools the DrawAgent depends on.
// Kept in code (not loaded from the skills table) so the unified path has a
// deterministic floor even before the engine skill is seeded; the DrawAgent
// skill's own allowed_tools governs the legacy skill-driven path.
var drawAllowedTools = []string{
	"retrieve_diagram_template",
	"borrow_diagram_style",
	"explain_diagram",
	"generate_diagram_source",
	"modify_diagram_source",
	"save_diagram",
	"search_entities",
	"get_entity_detail",
	"get_callers",
	"get_callees",
	"get_call_path",
	"get_source_code",
	"search_in_files",
	"list_files",
	"get_file_declarations",
}

// sourceProducingTools are the tools whose result carries a renderable diagram
// `source`. Their tool_result is intercepted in the translation layer and
// re-emitted as source.delta + source.final (after ValidateSource), instead of
// the legacy path where source came from a fenced block in the LLM's reply.
var sourceProducingTools = map[string]bool{
	"generate_diagram_source": true,
	"modify_diagram_source":   true,
}

// WithAgentEngine attaches the unified agent engine so Run can route Draw chat
// through the store-backed loop (ADR 0016 Step 1). When nil, Run falls back to
// the legacy single-shot Complete path — the strangler guarantee that live
// Draw never breaks.
func (s *Service) WithAgentEngine(engine *agent.Engine) *Service {
	s.engine = engine
	return s
}

// unifiedEnabled reports whether this turn should route through the unified
// loop. Gated on (a) an engine being wired AND (b) a real-UUID conversation_id
// from the frontend — the same identity the loop needs for cross-turn memory.
// Any miss → legacy path (no regression). This is the cutover switch: once
// validated live, the frontend always sends a UUID conversation_id and every
// turn flows through the unified loop.
func (s *Service) unifiedEnabled(req Request) bool {
	if s.engine == nil {
		return false
	}
	if _, err := uuid.Parse(strings.TrimSpace(req.ConversationID)); err != nil {
		return false
	}
	return true
}

// runUnified executes one Draw turn through the unified store-backed loop and
// translates the loop's event vocabulary into the Draw SSE vocabulary the
// frontend already consumes (chat.delta / source.delta+final / agent.* /
// error / done). The legacy Run path is untouched.
func (s *Service) runUnified(ctx context.Context, userID uuid.UUID, req Request, out chan<- ChatEvent) {
	// 1. Resolve @ mentions + structured references inline (same as legacy),
	//    emitting synthetic tool_use events so the inspector shows resolution.
	resolved := s.resolveMentions(ctx, userID, req.Message, out)
	refContext := s.resolveReferences(ctx, userID, req.References, out)

	// 2. Build the draw domain system prompt (reuse the exact legacy assembly:
	//    common + engine cheatsheet + command skill + excalidraw spec + paradigm).
	systemPrompt := drawtools.PromptCommon + s.engineCheatsheetForRun(req.Engine)
	if req.Command != nil {
		if cmdPrompt := s.loadCommandSkillPrompt(userID, req.Command.SkillSlug); cmdPrompt != "" {
			systemPrompt += "\n\n---\n本轮命令（/）指令：\n" + cmdPrompt + "\n---\n"
		}
	}
	if strings.EqualFold(strings.TrimSpace(req.Engine), "excalidraw") && req.ChartType != "" {
		if spec := drawtools.ExcalidrawChartSpec(req.ChartType); spec != "" {
			systemPrompt += "\n" + spec + "\n"
		}
	}
	if paradigmBody := s.loadParadigmBody(req.Engine, req.ParadigmVersionID, req.DiagramSetID); paradigmBody != "" {
		systemPrompt += "\n\n---\n按以下图范式作画（画什么/风格/边界）：\n" + paradigmBody +
			"\n\n**防漂移约束**：以上图范式的④「绑定引擎 + 能力边界/防漂移声明」节所列能力边界为硬约束——" +
			"如请求超出本引擎能力，请在回复中说明限制而非强行生成错误语法。\n---\n"
	}

	// 3. Compose the user-visible query: message + chart_type + current source +
	//    resolved references. The loop sees this as the turn's user message; prior
	//    turns are prepended from the conversation store by the loop itself.
	var q strings.Builder
	if req.ChartType != "" {
		fmt.Fprintf(&q, "目标图表类型：%s\n", req.ChartType)
	}
	fmt.Fprintf(&q, "用户消息：\n%s\n", resolved)
	if refContext != "" {
		fmt.Fprintf(&q, "\n[已引用资源]\n%s\n", refContext)
	}
	if strings.TrimSpace(req.Source) != "" {
		fmt.Fprintf(&q, "\n当前编辑器源码：\n```%s\n%s\n```\n", req.Engine, req.Source)
	}
	q.WriteString("\n你可以调用绘图工具生成/修改源码（generate_diagram_source / modify_diagram_source），" +
		"或调用图谱工具补齐事实后再生成。生成的源码会自动注入画布；你只需用一句简短的话向用户解释。")

	// 4. Resolve scope ids. entity = diagram; conversation = frontend thread id.
	var diagramID *uuid.UUID
	if did := strings.TrimSpace(req.DiagramSetID); did != "" {
		if parsed, err := uuid.Parse(did); err == nil {
			diagramID = &parsed
		}
	}
	var convID *uuid.UUID
	if cid := strings.TrimSpace(req.ConversationID); cid != "" {
		if parsed, err := uuid.Parse(cid); err == nil {
			convID = &parsed
		}
	}

	// 5. Surface a thought so the inspector shows work starting (parity w/ legacy).
	out <- ChatEvent{Type: "agent.thought", Data: map[string]string{
		"text": fmt.Sprintf("正在以 %s 引擎处理…", req.Engine),
	}}

	// 6. Start the unified session and translate its events.
	sessionID, err := s.engine.RunDrawChat(ctx, agent.DrawChatParams{
		UserID:         userID,
		DiagramID:      diagramID,
		ConversationID: convID,
		Engine:         req.Engine,
		Query:          q.String(),
		SystemPrompt:   systemPrompt,
		AllowedTools:   drawAllowedTools,
	}, nil)
	if err != nil {
		out <- ChatEvent{Type: "error", Data: map[string]string{"message": err.Error()}}
		out <- ChatEvent{Type: "done", Data: nil}
		return
	}

	s.translateLoopEvents(ctx, sessionID, req.Engine, out)
}

// translateLoopEvents subscribes to the unified loop's events for sessionID and
// maps each to the Draw SSE vocabulary. The mapping table is documented in
// 03-design-step1-draw.md §三. It owns the source-extraction logic: results of
// generate_diagram_source / modify_diagram_source carry the renderable source,
// which is validated then emitted as source.delta + source.final.
func (s *Service) translateLoopEvents(ctx context.Context, sessionID uuid.UUID, engine string, out chan<- ChatEvent) {
	ch := s.engine.SubscribeSession(sessionID)
	defer s.engine.UnsubscribeSession(sessionID, ch)

	// Track which tool_use_ids belong to source-producing tools so we can route
	// their tool_result to source.* instead of agent.tool_result.
	sourceToolUses := map[string]bool{}

	for {
		select {
		case <-ctx.Done():
			return
		case ev, ok := <-ch:
			if !ok {
				out <- ChatEvent{Type: "done", Data: nil}
				return
			}
			if s.translateOne(ev, engine, sourceToolUses, out) {
				return // terminal event reached
			}
		}
	}
}

// translateOne maps a single loop event to zero or more Draw ChatEvents pushed
// to out. It returns true when the event is terminal (done/error) so the caller
// stops the loop. sourceToolUses is mutated to remember source-producing
// tool_use ids between the tool_use and tool_result events.
func (s *Service) translateOne(ev agent.Event, engine string, sourceToolUses map[string]bool, out chan<- ChatEvent) bool {
	switch ev.Type {
	case "text_delta", "thinking_delta":
		if m, ok := ev.Data.(map[string]string); ok && m["text"] != "" {
			out <- ChatEvent{Type: "chat.delta", Data: map[string]string{"text": m["text"]}}
		}

	case "tool_use":
		m, _ := ev.Data.(map[string]any)
		id, _ := m["tool_use_id"].(string)
		name, _ := m["tool_name"].(string)
		if sourceProducingTools[name] {
			sourceToolUses[id] = true
		}
		out <- ChatEvent{Type: "agent.tool_use", Data: map[string]any{
			"id":   id,
			"name": name,
			"args": m["args"],
		}}

	case "tool_result":
		m, _ := ev.Data.(map[string]any)
		id, _ := m["tool_use_id"].(string)
		result, _ := m["result"].(string)
		isErr, _ := m["is_error"].(bool)
		if sourceToolUses[id] && !isErr {
			s.emitSourceFromToolResult(engine, result, out)
		}
		out <- ChatEvent{Type: "agent.tool_result", Data: map[string]any{
			"id":      id,
			"summary": truncateSummary(result, 200),
		}}

	case "step_start":
		if d, ok := ev.Data.(agent.StepStartData); ok && d.ToolName != "" {
			out <- ChatEvent{Type: "agent.thought", Data: map[string]string{
				"text": fmt.Sprintf("调用工具 %s…", d.ToolName),
			}}
		}

	case "session_done":
		// The loop's final text is already streamed via text_delta; just close.
		out <- ChatEvent{Type: "done", Data: nil}
		return true

	case "error":
		msg := "生成失败"
		if d, ok := ev.Data.(agent.SessionDoneData); ok && d.ErrorMsg != "" {
			msg = d.ErrorMsg
		}
		out <- ChatEvent{Type: "error", Data: map[string]string{"message": msg}}
		out <- ChatEvent{Type: "done", Data: nil}
		return true
	}
	return false
}

// emitSourceFromToolResult extracts the `source` field from a
// generate/modify tool result ({"engine":...,"source":...}), runs the same
// ValidateSource codegen-discipline gate as the legacy path, and emits either a
// structured error (rejected) or source.delta + source.final (accepted).
func (s *Service) emitSourceFromToolResult(engine, result string, out chan<- ChatEvent) {
	var parsed struct {
		Engine string `json:"engine"`
		Source string `json:"source"`
	}
	if err := json.Unmarshal([]byte(result), &parsed); err != nil || strings.TrimSpace(parsed.Source) == "" {
		return
	}
	src := parsed.Source
	if v := ValidateSource(engine, src); v != nil {
		out <- ChatEvent{Type: "error", Data: map[string]any{
			"code":    v.Code,
			"reason":  v.Reason,
			"hint":    v.Hint,
			"message": v.Reason + "：" + v.Hint,
			"engine":  engine,
			"snippet": firstNLines(src, 5),
		}}
		return
	}
	out <- ChatEvent{Type: "source.delta", Data: map[string]string{"chunk": src}}
	out <- ChatEvent{Type: "source.final", Data: map[string]string{"source": src}}
}

func truncateSummary(s string, n int) string {
	s = strings.TrimSpace(s)
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}
