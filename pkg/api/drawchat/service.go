package drawchat

import (
	"context"
	"fmt"
	"log/slog"
	"regexp"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramparadigm"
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
//	┌─ build prompts ──────────────────────┐
//	│ system = common +                    │   ← PromptCommon from drawtools/prompts.go
//	│   engine cheatsheet（表优先 + fallback）│
//	│     1. 从 skills 表 target_type=draw  │   ← ADR 0014 §三：引擎 skill 自动注入
//	│        + config->>'engine'=req.Engine │
//	│        加载 prompt 字段               │
//	│     2. 表缺失 → fallback EngineCheatsheet │   ← 保证不回归
//	│ user   = message + chart_type +      │
//	│   current source                     │
//	└──────────────────────────────────────┘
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
	// paradigmService 用于加载绑定/选中的图范式 BodyMarkdown（ADR 0014 §三）。
	// 可为 nil（nil 时不注入图范式，行为与 S2 相同）。
	paradigmService *diagramparadigm.Service
	// db 用于按引擎查询引擎 skill（target_type=draw）。
	// 可为 nil（nil 时自动 fallback 到 drawtools.EngineCheatsheet 硬编码）。
	db *gorm.DB
	// engine 是统一 Agent Harness 引擎（ADR 0016 Step 1）。非 nil 且本轮带真 UUID
	// conversation_id 时，Run 路由进 store-backed 循环（工具化 ReAct + 跨轮记忆）；
	// 否则回落旧单发 Complete 路径（strangler：live 现役 Draw 不破坏）。
	engine *agent.Engine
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

// WithDB attaches a database handle so the service can load engine skills from
// the skills table (target_type=draw). Without a DB, it falls back to the
// hardcoded EngineCheatsheet from drawtools/prompts.go.
func (s *Service) WithDB(db *gorm.DB) *Service {
	s.db = db
	return s
}

// WithParadigmService 注入图范式服务，以便 Run() 可按引擎加载图范式 BodyMarkdown
// 并注入 systemPrompt（ADR 0014 §三：图范式叠加在引擎 skill 之后）。
// 若不注入，则 Run() 不会注入任何图范式（行为与 S2 相同，不回归）。
func (s *Service) WithParadigmService(ps *diagramparadigm.Service) *Service {
	s.paradigmService = ps
	return s
}

// loadParadigmBody 尝试加载图范式 BodyMarkdown（优先 paradigm_version_id，次选 diagram_set_id 绑定）。
// 引擎不一致时返回空串（防漂移：不注入）。不抛错（错误只记日志，不影响生成主流程）。
func (s *Service) loadParadigmBody(engine, paradigmVersionID, diagramSetID string) string {
	if s.paradigmService == nil {
		return ""
	}
	engine = strings.TrimSpace(engine)
	if engine == "" {
		return ""
	}

	// 优先：显式传入的 paradigm_version_id
	if paradigmVersionID = strings.TrimSpace(paradigmVersionID); paradigmVersionID != "" {
		vid, err := uuid.Parse(paradigmVersionID)
		if err == nil {
			body, ok, err := s.paradigmService.LoadParadigmVersionBody(vid, engine)
			if err != nil {
				slog.Warn("drawchat: load paradigm version body error", "version_id", paradigmVersionID, "error", err)
			}
			if ok && body != "" {
				return body
			}
			if !ok && err == nil {
				// 引擎不一致，记日志警告
				slog.Warn("drawchat: paradigm_version_id engine mismatch, ignoring", "version_id", paradigmVersionID, "engine", engine)
			}
		}
		return "" // 显式传了但加载失败/不一致 → 不回退到绑定版本
	}

	// 次选：diagram_set_id 绑定的图范式
	if diagramSetID = strings.TrimSpace(diagramSetID); diagramSetID != "" {
		did, err := uuid.Parse(diagramSetID)
		if err == nil {
			body, ok, err := s.paradigmService.LoadBoundParadigmBody(did, engine)
			if err != nil {
				slog.Warn("drawchat: load bound paradigm body error", "diagram_set_id", diagramSetID, "error", err)
			}
			if ok && body != "" {
				return body
			}
		}
	}
	return ""
}

// loadEngineSkillPrompt 优先从 skills 表按引擎名加载引擎 skill 的 prompt 字段。
// 查询条件：target_type=draw AND config->>'engine'=engineName AND status=active AND visibility=system。
// 若 db 为 nil、查无结果或 prompt 为空，返回空串（调用方应 fallback 到硬编码）。
func (s *Service) loadEngineSkillPrompt(engineName string) string {
	if s.db == nil || engineName == "" {
		return ""
	}
	var sk models.Skill
	err := s.db.
		Where("target_type = ? AND config->>'engine' = ? AND status = ? AND visibility = ?",
			models.SkillTargetDraw,
			strings.ToLower(strings.TrimSpace(engineName)),
			models.SkillStatusActive,
			models.SkillVisibilitySystem).
		First(&sk).Error
	if err != nil {
		return ""
	}
	return strings.TrimSpace(sk.Prompt)
}

// engineCheatsheetForRun 返回引擎机械 how-to 文本：优先从 DB skills 表取，
// 不可用时 fallback 到 drawtools.EngineCheatsheet 硬编码（保证不回归）。
func (s *Service) engineCheatsheetForRun(engine string) string {
	if prompt := s.loadEngineSkillPrompt(engine); prompt != "" {
		return prompt
	}
	// fallback：DB 不可用 / 引擎 skill 未 seed / prompt 为空
	return drawtools.EngineCheatsheet(engine)
}

// ChatEvent is one item yielded over SSE.
type ChatEvent struct {
	Type string `json:"type"` // "agent.thought" | "agent.tool_use" | "agent.tool_result" | "source.delta" | "source.final" | "chat.delta" | "error" | "done"
	Data any    `json:"data"`
}

// Run executes one turn, pushing events into out. The channel is closed by
// the caller when Run returns; in-flight provider calls are bound to ctx.
func (s *Service) Run(ctx context.Context, userID uuid.UUID, req Request, out chan<- ChatEvent) {
	// ADR 0016 Step 1：统一循环路径。仅当引擎已注入且本轮带真 UUID conversation_id
	// 时启用（与失忆修复所需的会话身份一致）；否则回落旧单发路径，零回归。
	if s.unifiedEnabled(req) {
		s.runUnified(ctx, userID, req, out)
		return
	}
	if s.provider == nil || !s.provider.Available() {
		out <- ChatEvent{Type: "chat.delta", Data: map[string]string{
			"text": "DrawAgent 后端没有配置 LLM provider —— 检查 EMBEDDING_* / DEEPSEEK_* / DRAW_AI_* 环境变量。",
		}}
		out <- ChatEvent{Type: "done", Data: nil}
		return
	}

	// 1. Resolve @ mentions inline (synthetic tool_result events for visibility).
	//
	// 新结构化 references[] 为主路径（ADR 0015 §四 / 03 §A.5）；旧 message 内嵌
	// @kind:value token 走 resolveMentions 正则兜底（向后兼容老客户端/历史消息）。
	resolved := s.resolveMentions(ctx, userID, req.Message, out)
	refContext := s.resolveReferences(ctx, userID, req.References, out)

	// 2. Build prompts.
	// 引擎 cheatsheet 优先从 skills 表加载（ADR 0014 §三），不可用则 fallback 到硬编码。
	systemPrompt := drawtools.PromptCommon + s.engineCheatsheetForRun(req.Engine)

	// arm-the-turn（ADR 0015 §八）：command.skill_slug 非空时，把该领域命令 skill 的
	// prompt 拌进本轮 system prompt。复用 loadEngineSkillPrompt 的 skills 表载入模式，
	// 但按 slug + owner 可见性查询（loadCommandSkillPrompt）。
	if req.Command != nil {
		if cmdPrompt := s.loadCommandSkillPrompt(userID, req.Command.SkillSlug); cmdPrompt != "" {
			systemPrompt += "\n\n---\n本轮命令（/）指令：\n" + cmdPrompt + "\n---\n"
		}
	}
	// excalidraw 引擎且带 chart_type 时，追加该图表类型的视觉规范，引导布局/配色。
	// 仅 excalidraw 分支生效；其它引擎完全不受影响。ExcalidrawChartSpec 对未知
	// 类型返回空串，此时不追加。
	if strings.EqualFold(strings.TrimSpace(req.Engine), "excalidraw") && req.ChartType != "" {
		if spec := drawtools.ExcalidrawChartSpec(req.ChartType); spec != "" {
			systemPrompt += "\n" + spec + "\n"
		}
	}
	// ADR 0014 §三：图范式叠加注入（引擎 skill 之后，用户意图之前）。
	// 引擎一致才注入；不一致则静默忽略（防漂移）。无图范式时行为不变（不回归）。
	if paradigmBody := s.loadParadigmBody(req.Engine, req.ParadigmVersionID, req.DiagramSetID); paradigmBody != "" {
		systemPrompt += "\n\n---\n按以下图范式作画（画什么/风格/边界）：\n" + paradigmBody +
			"\n\n**防漂移约束**：以上图范式的④「绑定引擎 + 能力边界/防漂移声明」节所列能力边界为硬约束——" +
			"如请求超出本引擎能力，请在回复中说明限制而非强行生成错误语法。\n---\n"
	}
	var userPrompt strings.Builder
	if req.ChartType != "" {
		fmt.Fprintf(&userPrompt, "目标图表类型：%s\n", req.ChartType)
	}
	fmt.Fprintf(&userPrompt, "用户消息：\n%s\n", resolved)
	// 结构化 @ 引用水合后的上下文（ADR 0015 §四）：小资源已限额 inline，
	// codeset 以句柄注入。放在用户消息之后、当前源码之前。
	if refContext != "" {
		fmt.Fprintf(&userPrompt, "\n[已引用资源]\n%s\n", refContext)
	}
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
