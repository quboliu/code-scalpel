package drawchat

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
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

// runUnified executes one Draw turn through the unified store-backed loop and
// translates the loop's event vocabulary into the Draw SSE vocabulary the
// frontend already consumes (chat.delta / source.delta+final / agent.* /
// error / done). The legacy Run path is untouched.
// buildDrawSystemPrompt assembles the Draw domain system prompt: common preamble +
// per-engine cheatsheet (skills-table-first, hardcoded fallback) + arm-the-turn
// command skill (ADR 0015 §八) + excalidraw chart spec + bound/selected diagram
// paradigm (ADR 0014 §三, engine-matched only, anti-drift). Extracted as a pure
// method so it is unit-testable directly (the source of truth since the bespoke
// provider.Complete path was retired in ADR 0016 Step 5).
func (s *Service) buildDrawSystemPrompt(userID uuid.UUID, req Request) string {
	// Use PromptDrawAgentLoop (not PromptCommon): the loop must route source
	// through the generate/modify tools, never dump it as a fenced block in the
	// chat reply. PromptCommon stays the inner generator-tool prompt only.
	// PromptEngineLock 与 dispatcher 的服务端引擎锁（engine_override.go）讲同一
	// 套规则：画布引擎是本会话唯一合法引擎，提示词层与执行层不许互相矛盾。
	systemPrompt := drawtools.PromptDrawAgentLoop +
		drawtools.PromptEngineLock(req.Engine) +
		s.engineCheatsheetForRun(req.Engine)
	if command := s.resolveComposerCommand(userID, req.Command); command != nil {
		systemPrompt += "\n\n---\n本轮命令（/）指令：\n" + command.Prompt + "\n---\n"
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
	if section := strings.TrimSpace(req.paradigmReferenceResult.PromptSection); section != "" {
		systemPrompt += "\n\n---\n" + section + "\n---\n"
	}
	return systemPrompt
}

func (s *Service) runUnified(ctx context.Context, userID uuid.UUID, req Request, out chan<- ChatEvent) {
	if len(req.paradigmReferenceResult.ResolvedReferences) > 0 {
		out <- ChatEvent{Type: "references.resolved", Data: req.paradigmReferenceResult.ResolvedReferences}
	}
	// 1. Resolve @ mentions + structured references inline (same as legacy),
	//    emitting synthetic tool_use events so the inspector shows resolution.
	resolved := s.resolveMentions(ctx, userID, req.Message, out)
	refContext := s.resolveReferences(ctx, userID, req.References, out)

	// 2. Build the draw domain system prompt.
	systemPrompt := s.buildDrawSystemPrompt(userID, req)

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
	if strings.TrimSpace(req.DiagramSetID) != "" {
		fmt.Fprintf(&q, "\n当前图 ID（diagram_set_id）：%s\n", strings.TrimSpace(req.DiagramSetID))
	}
	omitDrawioSourceForUnresolvedAnnotation := drawioHasAnnotations(req) && !drawioHasAnnotationTargets(req)
	if strings.TrimSpace(req.Source) != "" && !omitDrawioSourceForUnresolvedAnnotation {
		if strings.EqualFold(strings.TrimSpace(req.Engine), "drawio") {
			q.WriteString("\n源码约束：以下源码仅供按 cell id 定位修改，不得用 mxGeometry 坐标反推用户框选目标。\n")
		}
		fmt.Fprintf(&q, "\n当前编辑器源码：\n```%s\n%s\n```\n", req.Engine, req.Source)
	} else if strings.TrimSpace(req.Source) != "" && omitDrawioSourceForUnresolvedAnnotation {
		q.WriteString("\n当前编辑器源码：已省略，避免模型根据 mxGeometry 坐标或节点清单猜测用户框选目标。\n")
	}
	fmt.Fprintf(&q, "\n请调用绘图工具生成/修改源码（generate_diagram_source / modify_diagram_source），"+
		"engine 参数必须是 %q（画布引擎，已锁定）。生成的源码会自动注入画布；你只需用一句简短的话向用户解释。", strings.ToLower(strings.TrimSpace(req.Engine)))

	annotationGrounding := buildAnnotationGrounding(req)
	visionObservation, drawImages, err := s.resolveVisionGrounding(ctx, req)
	if err != nil {
		out <- ChatEvent{Type: "error", Data: map[string]string{"message": err.Error()}}
		out <- ChatEvent{Type: "done", Data: nil}
		return
	}
	query := composeGroundedQuery(annotationGrounding, visionObservation, q.String())
	query = appendResolvedReferenceMarker(query, req.paradigmReferenceResult.ResolvedReferences)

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
		UserID:             userID,
		DiagramID:          diagramID,
		ConversationID:     convID,
		Engine:             req.Engine,
		Query:              query,
		TitleHint:          req.Message,
		Images:             drawImages,
		SystemPrompt:       systemPrompt,
		AllowedTools:       drawAllowedTools,
		ResolvedReferences: req.paradigmReferenceResult.ResolvedReferences,
	}, nil)
	if err != nil {
		out <- ChatEvent{Type: "error", Data: map[string]string{"message": err.Error()}}
		out <- ChatEvent{Type: "done", Data: nil}
		return
	}

	s.translateLoopEvents(ctx, sessionID, req.Engine, out)
}

func (s *Service) resolveVisionGrounding(ctx context.Context, req Request) (string, []generationruntime.ImagePart, error) {
	images := imageInputsToParts(req.Images)
	if len(images) == 0 || s.runtimeConfig == nil {
		return "", nil, nil
	}

	snap, err := s.runtimeConfig.Effective(ctx)
	if err != nil {
		return "", nil, err
	}
	_, _, _, _, available, source := snap.ResolveVision()
	if !available {
		return "", nil, nil
	}

	switch source {
	case "generation":
		return "", images, nil
	case "vision_aux":
		grounding, err := s.applyVisionGrounding(ctx, req)
		return grounding, nil, err
	default:
		return "", nil, nil
	}
}

// translateLoopEvents subscribes to the unified loop's events for sessionID and
// maps each to the Draw SSE vocabulary. The mapping table is documented in
// 03-design-step1-draw.md §三. It owns the source-extraction logic: results of
// generate_diagram_source / modify_diagram_source carry the renderable source,
// which is validated then emitted as source.delta + source.final.
func (s *Service) translateLoopEvents(ctx context.Context, sessionID uuid.UUID, engine string, out chan<- ChatEvent) {
	ch := s.engine.SubscribeSession(sessionID)
	defer s.engine.UnsubscribeSession(sessionID, ch)

	ts := &turnState{
		sourceToolUses: map[string]bool{},
		filter:         &chatStreamFilter{},
	}

	for {
		select {
		case <-ctx.Done():
			return
		case ev, ok := <-ch:
			if !ok {
				out <- ChatEvent{Type: "done", Data: nil}
				return
			}
			if s.translateOne(ctx, ev, engine, ts, out) {
				return // terminal event reached
			}
		}
	}
}

// turnState carries the per-turn mutable state threaded through translateOne:
// which tool_use_ids produce source, whether a source.final was already emitted
// (so the fenced-block safety net never double-emits), and the chat fence filter
// that holds back fenced source from the live chat.delta stream.
type turnState struct {
	// sourceToolUses tracks tool_use ids belonging to source-producing tools so
	// their tool_result is routed to source.* instead of agent.tool_result.
	sourceToolUses map[string]bool
	// sourceFinalEmitted is set once any source.final has been emitted (by a
	// tool result or by the safety net) — gates the fenced-dump fallback.
	sourceFinalEmitted bool
	// filter holds back ```fenced``` diagram source from the live chat stream.
	filter *chatStreamFilter
}

// translateOne maps a single loop event to zero or more Draw ChatEvents pushed
// to out. It returns true when the event is terminal (done/error) so the caller
// stops the loop. ts is mutated across calls to remember source-producing
// tool_use ids, whether a source.final was already emitted, and the chat fence
// filter state.
func (s *Service) translateOne(ctx context.Context, ev agent.Event, engine string, ts *turnState, out chan<- ChatEvent) bool {
	switch ev.Type {
	case "text_delta":
		// Stream the reply, but hold back any ```fenced``` block: a model that
		// wrongly dumps diagram source as a fence must never show that raw dump.
		// Prose streams live exactly as before; the held fence is resolved at
		// session_done (the safety net).
		if m, ok := ev.Data.(map[string]string); ok && m["text"] != "" {
			if emit := ts.filter.push(m["text"]); emit != "" {
				out <- ChatEvent{Type: "chat.delta", Data: map[string]string{"text": emit}}
			}
		}

	case "thinking_delta":
		// Thinking is reasoning, not the final reply — pass through untouched so
		// it is never mistaken for canvas source.
		if m, ok := ev.Data.(map[string]string); ok && m["text"] != "" {
			out <- ChatEvent{Type: "chat.delta", Data: map[string]string{"text": m["text"]}}
		}

	case "tool_use":
		m, _ := ev.Data.(map[string]any)
		id, _ := m["tool_use_id"].(string)
		name, _ := m["tool_name"].(string)
		if sourceProducingTools[name] {
			ts.sourceToolUses[id] = true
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
		if ts.sourceToolUses[id] && !isErr {
			if s.emitSourceFromToolResult(ctx, engine, result, out) {
				ts.sourceFinalEmitted = true
			}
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
		// Finalization hook. The loop's prose was streamed via text_delta; flush
		// what the fence filter held back. Safety net: if the turn produced no
		// source.final but the model dumped a valid ```fenced``` diagram source
		// in its reply, rescue it to the canvas as source.final and keep it out
		// of the chat. Anything that isn't rescued is restored verbatim so no
		// legitimate text is swallowed.
		s.finalizeChatFilter(ctx, engine, ts, out)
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
// structured error (rejected) or source.delta + source.final (accepted). It
// returns true only when a source.final was emitted, so the caller can mark the
// turn as having delivered source (gating the fenced-dump safety net).
func (s *Service) emitSourceFromToolResult(ctx context.Context, engine, result string, out chan<- ChatEvent) bool {
	var parsed struct {
		Engine string `json:"engine"`
		Source string `json:"source"`
	}
	if err := json.Unmarshal([]byte(result), &parsed); err != nil || strings.TrimSpace(parsed.Source) == "" {
		return false
	}
	src := parsed.Source
	if v := ValidateSource(ctx, engine, src); v != nil {
		out <- ChatEvent{Type: "error", Data: map[string]any{
			"code":    v.Code,
			"reason":  v.Reason,
			"hint":    v.Hint,
			"message": v.Reason + "：" + v.Hint,
			"engine":  engine,
			"snippet": firstNLines(src, 5),
		}}
		return false
	}
	out <- ChatEvent{Type: "source.delta", Data: map[string]string{"chunk": src}}
	out <- ChatEvent{Type: "source.final", Data: map[string]string{"source": src}}
	return true
}

// finalizeChatFilter runs at session_done. It flushes whatever the chat fence
// filter held back and applies the fenced-block safety net:
//
//   - rescue: no source.final was emitted this turn AND a complete fenced block
//     was held whose body is valid engine source → emit it as source.delta +
//     source.final (canvas updates) and keep it out of the chat.
//   - drop-dup: a tool already delivered source but the model ALSO dumped a
//     fence → drop the redundant dump, keep only trailing prose.
//   - restore: a fence was held but its body is not valid engine source (e.g. a
//     ```bash explanation) → restore it verbatim so nothing is swallowed.
//   - default: no fence — flush the held prose tail.
//
// This is purely additive: when the tool was used correctly and the reply is
// plain prose, the filter held nothing and this is a no-op.
func (s *Service) finalizeChatFilter(ctx context.Context, engine string, ts *turnState, out chan<- ChatEvent) {
	held, body, after, hasFence := ts.filter.finalize()
	switch {
	case hasFence && !ts.sourceFinalEmitted && ValidateSource(ctx, engine, body) == nil:
		out <- ChatEvent{Type: "source.delta", Data: map[string]string{"chunk": body}}
		out <- ChatEvent{Type: "source.final", Data: map[string]string{"source": body}}
		ts.sourceFinalEmitted = true
		if strings.TrimSpace(after) != "" {
			out <- ChatEvent{Type: "chat.delta", Data: map[string]string{"text": after}}
		}
	case hasFence && ts.sourceFinalEmitted:
		if strings.TrimSpace(after) != "" {
			out <- ChatEvent{Type: "chat.delta", Data: map[string]string{"text": after}}
		}
	case hasFence:
		out <- ChatEvent{Type: "chat.delta", Data: map[string]string{"text": held}}
	default:
		if held != "" {
			out <- ChatEvent{Type: "chat.delta", Data: map[string]string{"text": held}}
		}
	}
}

// chatStreamFilter holds back ```fenced``` code blocks from the live chat.delta
// stream so a model that wrongly dumps diagram source as a fence never shows the
// raw source to the user. Prose outside fences streams live exactly as before
// (no behavior change when the reply is plain prose, e.g. the one-sentence
// explanation the prompt now mandates). Once a fence opener is seen, everything
// from it onward is held until finalize, where the safety net decides whether to
// rescue it to the canvas or restore it to the chat.
type chatStreamFilter struct {
	acc     strings.Builder // everything received so far
	emitted int             // bytes of acc already emitted as chat.delta
	held    bool            // true once a ``` fence opener was seen (holding tail)
}

// push appends a text_delta and returns the prose safe to emit as chat.delta
// now. Before any fence is seen it emits everything except a trailing partial
// backtick run (1-2 backticks could still grow into a ``` opener). Once a fence
// opener appears, the prose before it is emitted and everything from the fence
// onward is held (returns "").
func (f *chatStreamFilter) push(text string) string {
	if text == "" {
		return ""
	}
	f.acc.WriteString(text)
	if f.held {
		return ""
	}
	rest := f.acc.String()[f.emitted:]
	if i := strings.Index(rest, "```"); i >= 0 {
		f.held = true
		f.emitted += i
		return rest[:i]
	}
	// Hold back up to 2 trailing backticks — they may be a partial fence opener
	// that completes on the next chunk.
	n := len(rest)
	b := 0
	for b < 2 && n-1-b >= 0 && rest[n-1-b] == '`' {
		b++
	}
	f.emitted += n - b
	return rest[:n-b]
}

// finalize is called at session_done. It consumes whatever is still held and
// returns: held (the raw held tail, for restore), body (the extracted fenced
// block body when a complete fence was held), after (text following the closing
// fence), and hasFence (a complete fenced block was held). When no fence was
// held, held carries the leftover prose tail and hasFence is false.
func (f *chatStreamFilter) finalize() (held, body, after string, hasFence bool) {
	full := f.acc.String()
	held = full[f.emitted:]
	f.emitted = len(full)
	if !f.held {
		return held, "", "", false
	}
	b, a, ok := extractFirstFencedBlock(held)
	if !ok {
		// Opener with no close (garbled / unterminated) — treat as prose so it
		// is restored, never silently swallowed.
		return held, "", "", false
	}
	return held, b, a, true
}

// extractFirstFencedBlock parses the first ```...``` fenced block in s. It
// returns the block's inner body (the opening fence + language tag line and the
// closing fence stripped), any text following the closing fence, and ok=false
// when no complete (opened and closed) fence is present.
func extractFirstFencedBlock(s string) (body, after string, ok bool) {
	open := strings.Index(s, "```")
	if open < 0 {
		return "", "", false
	}
	rest := s[open+3:] // skip the opening ```
	nl := strings.IndexByte(rest, '\n')
	if nl < 0 {
		return "", "", false // opener with no newline → no complete body
	}
	rest = rest[nl+1:] // skip the language-tag line
	close := strings.Index(rest, "```")
	if close < 0 {
		return "", "", false // unterminated
	}
	body = strings.TrimRight(rest[:close], "\n")
	after = strings.TrimPrefix(rest[close+3:], "\n")
	return body, after, true
}

func truncateSummary(s string, n int) string {
	s = strings.TrimSpace(s)
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}
