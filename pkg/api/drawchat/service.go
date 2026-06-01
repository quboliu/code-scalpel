package drawchat

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	"github.com/quboliu/code-scalpel/backend/pkg/generation"
)

// Service orchestrates one V3 chat turn end-to-end.
//
//	┌─ resolve @ mentions ─┐
//	│   (diagramset.Get +  │   ← context_resolver in pkg/agent/tools/drawtools
//	│    project / file /  │
//	│    symbol stubs)     │
//	└──────────────────────┘
//	            │ appended as "[已解析引用]" block to user message
//	            ▼
//	┌─ build prompts ──────┐
//	│ system = common +    │   ← from pkg/agent/tools/drawtools/prompts.go
//	│   engine cheatsheet  │
//	│ user   = message +   │
//	│   chart_type +       │
//	│   current source     │
//	└──────────────────────┘
//	            │
//	            ▼
//	┌─ provider.Complete ──┐
//	└──────────────────────┘
//	            │  full reply
//	            ▼
//	  yield as ChatEvent stream:
//	    chat.delta (prose chunks)
//	    source.delta + source.final (fenced engine source)
//	    done
type Service struct {
	provider       generation.CompletionProvider
	model          string
	diagramService *diagramset.Service
}

// NewService builds a Service. provider may be nil; in that case Run emits a
// single chat.delta explaining the misconfiguration so the frontend can show
// a friendly message rather than a generic stream error.
func NewService(provider generation.CompletionProvider, model string, diagramService *diagramset.Service) *Service {
	if model == "" {
		model = "auto"
	}
	return &Service{provider: provider, model: model, diagramService: diagramService}
}

// ChatEvent is one item yielded over SSE.
type ChatEvent struct {
	Type string `json:"type"` // "agent.thought" | "agent.tool_use" | "agent.tool_result" | "source.delta" | "source.final" | "chat.delta" | "error" | "done"
	Data any    `json:"data"`
}

// Run executes one turn, pushing events into out. The channel is closed by
// the caller when Run returns; in-flight provider calls are bound to ctx.
func (s *Service) Run(ctx context.Context, userID uuid.UUID, req Request, out chan<- ChatEvent) {
	if s.provider == nil || !s.provider.Available() {
		out <- ChatEvent{Type: "chat.delta", Data: map[string]string{
			"text": "DrawAgent 后端没有配置 LLM provider —— 检查 EMBEDDING_* / DEEPSEEK_* / DRAW_AI_* 环境变量。",
		}}
		out <- ChatEvent{Type: "done", Data: nil}
		return
	}

	// 1. Resolve @ mentions inline (synthetic tool_result events for visibility).
	resolved := s.resolveMentions(ctx, userID, req.Message, out)

	// 2. Build prompts.
	systemPrompt := drawtools.PromptCommon + drawtools.EngineCheatsheet(req.Engine)
	// excalidraw 引擎且带 chart_type 时，追加该图表类型的视觉规范，引导布局/配色。
	// 仅 excalidraw 分支生效；其它引擎完全不受影响。ExcalidrawChartSpec 对未知
	// 类型返回空串，此时不追加。
	if strings.EqualFold(strings.TrimSpace(req.Engine), "excalidraw") && req.ChartType != "" {
		if spec := drawtools.ExcalidrawChartSpec(req.ChartType); spec != "" {
			systemPrompt += "\n" + spec + "\n"
		}
	}
	var userPrompt strings.Builder
	if req.ChartType != "" {
		fmt.Fprintf(&userPrompt, "目标图表类型：%s\n", req.ChartType)
	}
	fmt.Fprintf(&userPrompt, "用户消息：\n%s\n", resolved)
	if strings.TrimSpace(req.Source) != "" {
		fmt.Fprintf(&userPrompt, "\n当前编辑器源码：\n```%s\n%s\n```\n", req.Engine, req.Source)
	}
	userPrompt.WriteString("\n如果需要输出新源码，请以 ```")
	userPrompt.WriteString(req.Engine)
	userPrompt.WriteString(" 围栏包住，前后不要多余解释；如果只是解释或问答，则直接回答。")

	// 3. Surface a thought event so the inspector shows the agent is "working".
	out <- ChatEvent{Type: "agent.thought", Data: map[string]string{
		"text": fmt.Sprintf("正在以 %s 引擎生成…", req.Engine),
	}}

	// 4. Single non-streaming Complete (provider.Complete is the only interface
	//    available today; a streaming variant would replace the for-loop below
	//    with reader-based emission).
	res, err := s.provider.Complete(ctx, generation.CompletionRequest{
		Model:        s.model,
		SystemPrompt: systemPrompt,
		UserPrompt:   userPrompt.String(),
	})
	if err != nil {
		out <- ChatEvent{Type: "error", Data: map[string]string{"message": err.Error()}}
		out <- ChatEvent{Type: "done", Data: nil}
		return
	}

	// 5. Split fenced engine source from prose, validate, emit source events.
	//
	// 校验是 task 202605240059-draw-agent-codegen-discipline 的核心关口：
	// 触发场景是用户让 mermaid 引擎画 mysql 架构，LLM 返回 SQL DDL（CREATE TABLE）
	// 而非 erDiagram 语法，导致 mermaid parse error。我们在这里 reject 不合法
	// source，发结构化 error event 让前端「重新生成」按钮带 hint 重试。
	//
	// error event data 形状向后兼容：除了新加的 code/reason/hint/snippet/engine
	// 字段，仍保留 message 字段（拼接 reason + hint），让老前端逻辑能继续解析。
	source, prose := splitSourceAndProse(res.Content, req.Engine)
	if source != "" {
		if v := ValidateSource(req.Engine, source); v != nil {
			out <- ChatEvent{Type: "error", Data: map[string]any{
				"code":    v.Code,
				"reason":  v.Reason,
				"hint":    v.Hint,
				"message": v.Reason + "：" + v.Hint,
				"engine":  req.Engine,
				"snippet": firstNLines(source, 5),
			}}
		} else {
			out <- ChatEvent{Type: "source.delta", Data: map[string]string{"chunk": source}}
			out <- ChatEvent{Type: "source.final", Data: map[string]string{"source": source}}
		}
	}
	for _, chunk := range chunkText(prose, 64) {
		out <- ChatEvent{Type: "chat.delta", Data: map[string]string{"text": chunk}}
		// Yield to ctx.Done so the client can cancel during emit.
		if ctx.Err() != nil {
			break
		}
	}

	out <- ChatEvent{Type: "done", Data: nil}
}

// resolveMentions runs drawtools.ResolveAndAppend on the message, wiring in a
// real diagram resolver (other kinds remain stubbed; P6.5 wires symbol / file).
// Each successful resolution becomes a tool_result event so the inspector can
// surface what context the agent actually saw.
func (s *Service) resolveMentions(ctx context.Context, userID uuid.UUID, msg string, out chan<- ChatEvent) string {
	r := drawtools.Resolvers{}
	if s.diagramService != nil {
		r.Diagram = drawtools.NewDiagramResolver(s.diagramService, userID)
	}
	resolved := drawtools.ResolveAndAppend(ctx, msg, r)

	mentions := drawtools.ParseMentions(msg)
	for i, m := range mentions {
		out <- ChatEvent{Type: "agent.tool_use", Data: map[string]any{
			"id":   fmt.Sprintf("mention-%d", i),
			"name": "resolve_mention",
			"args": map[string]string{"raw": m.Raw, "kind": string(m.Kind), "value": m.Value},
		}}
	}
	return resolved
}

// splitSourceAndProse extracts the first ```<engine> ... ``` block from text.
// Returns ("", text) if no block is found.
//
// task 202605240059：fence 严化为「只接受目标引擎名 fence」（如 mermaid 引擎
// 只接 ```mermaid，不再接 ```sql / ```javascript）。这样 LLM 用错语言 fence
// 时 source 是空，后续直接走 prose 路径，前端在 chat.delta 看到 LLM 原始输出
// 自己判断（而不是把 ```sql 的内容当成 source 推给 mermaid 渲染器爆 parse error）。
func splitSourceAndProse(text, engine string) (string, string) {
	re := regexp.MustCompile("(?s)```" + regexp.QuoteMeta(strings.ToLower(engine)) + "\\n(.*?)```")
	loc := re.FindStringSubmatchIndex(text)
	if loc == nil {
		return "", text
	}
	source := text[loc[2]:loc[3]]
	prose := strings.TrimSpace(text[:loc[0]] + text[loc[1]:])
	return strings.TrimSpace(source), prose
}

// chunkText splits a string into roughly-sized chunks for SSE emission so the
// client sees a "streaming" feel even though the underlying provider call was
// non-streaming. Splits on whitespace boundaries when possible.
func chunkText(s string, size int) []string {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	if size <= 0 {
		size = 64
	}
	out := []string{}
	for len(s) > size {
		cut := size
		if idx := strings.LastIndexAny(s[:size], " \n\t"); idx > size/2 {
			cut = idx + 1
		}
		out = append(out, s[:cut])
		s = s[cut:]
	}
	if s != "" {
		out = append(out, s)
	}
	return out
}
