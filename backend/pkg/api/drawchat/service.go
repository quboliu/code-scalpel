package drawchat

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	"github.com/quboliu/code-scalpel/backend/pkg/agent/tools/drawtools"
	"github.com/quboliu/code-scalpel/backend/pkg/api/diagramset"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

type drawChatEngine interface {
	RunDrawChat(ctx context.Context, p agent.DrawChatParams, options map[string]string) (uuid.UUID, error)
	SubscribeSession(sessionID uuid.UUID) chan agent.Event
	UnsubscribeSession(sessionID uuid.UUID, ch chan agent.Event)
}

type paradigmReferenceResolver interface {
	Resolve(context.Context, uuid.UUID, []paradigmreference.Reference) (paradigmreference.Result, error)
}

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
	diagramService *diagramset.Service
	// db 用于 @ 引用解析（composerctx.NewResolver），与 repo 共享同一句柄但用途不同。
	// 可为 nil（nil 时 project/file/symbol 引用解析维持 stub）。
	db *gorm.DB
	// repo 用于按引擎查询引擎 skill（target_type=draw），是 db 的窄接口封装。
	// 可为 nil（nil 时自动 fallback 到 drawtools.EngineCheatsheet 硬编码）。
	repo Repository
	// engine 是统一 Agent Harness 引擎（ADR 0016）。Run 一律走 runUnified 统一循环：
	// 带真 UUID conversation_id 时为 store-backed 跨轮会话（工具化 ReAct + 跨轮记忆）；
	// conversation_id 缺失/非 UUID 时以 nil convID 跑单轮（同一循环，工具可用）。
	// 旧 provider.Complete 单发路径已于 ADR 0016 Step 5 删除（M0 清尾确认）。
	engine drawChatEngine
	// runtimeConfig resolves generation vs vision-aux capability for optional
	// canvas annotation grounding before the unified DrawAgent loop starts.
	runtimeConfig *runtimeconfig.Store
	// visionProviderFactory is overridden in tests so grounding never calls the
	// network. Production uses runtimeconfig.NewVisionCompletionProvider.
	visionProviderFactory func(provider, model, baseURL, apiKey string) generationruntime.FunctionCallingProvider
	paradigmResolver      paradigmReferenceResolver
}

// NewService builds a Service. The unified Agent Harness engine (the sole DrawChat
// execution path since ADR 0016 Step 5) is injected separately via WithAgentEngine;
// diagramService backs @ diagram_set reference resolution and may be nil.
func NewService(diagramService *diagramset.Service) *Service {
	return &Service{diagramService: diagramService}
}

// WithDB attaches a database handle so the service can load engine skills from
// the skills table (target_type=draw) via Repository, and resolve @ mention
// context (project/file/symbol) via composerctx.NewResolver. Without a DB,
// engine skill lookups fall back to the hardcoded EngineCheatsheet from
// drawtools/prompts.go.
func (s *Service) WithDB(db *gorm.DB) *Service {
	s.db = db
	if db != nil {
		s.repo = NewGormRepository(db)
		s.paradigmResolver = paradigmreference.NewResolver(db)
	}
	return s
}

// WithParadigmReferenceResolver is a narrow injection seam for tests and
// alternative storage wiring. Production normally receives the default via WithDB.
func (s *Service) WithParadigmReferenceResolver(resolver paradigmReferenceResolver) *Service {
	s.paradigmResolver = resolver
	return s
}

// PrepareParadigmReferences resolves and authorizes references before the
// handler commits the HTTP response to SSE.
func (s *Service) PrepareParadigmReferences(ctx context.Context, userID uuid.UUID, req Request) (Request, error) {
	refs := append([]paradigmreference.Reference(nil), req.ParadigmReferences...)
	if ref, ok := s.implicitDiagramReference(ctx, userID, req); ok {
		refs = append(refs, ref)
	}
	if len(refs) == 0 {
		req.paradigmReferenceResult = paradigmreference.Result{ResolvedReferences: []paradigmreference.ResolvedReference{}}
		req.paradigmReferencesReady = true
		return req, nil
	}
	if s.paradigmResolver == nil {
		return Request{}, fmt.Errorf("paradigm reference resolver is not configured")
	}
	result, err := s.paradigmResolver.Resolve(ctx, userID, refs)
	if err != nil {
		return Request{}, err
	}
	req.paradigmReferenceResult = result
	req.paradigmReferencesReady = true
	return req, nil
}

// implicitDiagramReference 把「当前画布这张图自己被抽取的统一范式」自动带进合参
// （202607160307 收编：替代旧图范式绑定注入——图挂什么范式，就按什么章法画）。
// 仅当图属于当前用户时启用（Resolver 对非 owner 的 asset 引用会整体报错，
// 而自动合参必须 best-effort：预校验失败一律静默跳过，绝不阻断生成主流程）。
// 显式 refs 已含同一张图时不重复追加；「图没有范式链」在 Resolver 里是空结果非错误。
func (s *Service) implicitDiagramReference(ctx context.Context, userID uuid.UUID, req Request) (paradigmreference.Reference, bool) {
	id := strings.TrimSpace(req.DiagramSetID)
	if id == "" || s.db == nil {
		return paradigmreference.Reference{}, false
	}
	did, err := uuid.Parse(id)
	if err != nil {
		return paradigmreference.Reference{}, false
	}
	for _, ref := range req.ParadigmReferences {
		if strings.TrimSpace(ref.Kind) == paradigmreference.ReferenceKindAsset &&
			ref.AssetKind == models.ParadigmAssetKindDiagram &&
			strings.EqualFold(strings.TrimSpace(ref.ID), did.String()) {
			return paradigmreference.Reference{}, false
		}
	}
	var count int64
	if err := s.db.WithContext(ctx).Table("diagram_sets").
		Where("id = ? AND owner_id = ?", did, userID).
		Count(&count).Error; err != nil || count == 0 {
		if err != nil {
			slog.Warn("drawchat: implicit diagram paradigm reference ownership check failed", "diagram_set_id", id, "error", err)
		}
		return paradigmreference.Reference{}, false
	}
	return paradigmreference.Reference{
		Kind:      paradigmreference.ReferenceKindAsset,
		AssetKind: models.ParadigmAssetKindDiagram,
		ID:        did.String(),
	}, true
}

func (s *Service) WithRuntimeConfig(store *runtimeconfig.Store) *Service {
	s.runtimeConfig = store
	return s
}

// loadEngineSkillPrompt 优先从 skills 表按引擎名加载引擎 skill 的 prompt 字段。
// 查询条件：target_type=draw AND config->>'engine'=engineName AND status=active AND visibility=system。
// 若 repo 为 nil、查无结果或 prompt 为空，返回空串（调用方应 fallback 到硬编码）。
func (s *Service) loadEngineSkillPrompt(engineName string) string {
	if s.repo == nil || engineName == "" {
		return ""
	}
	sk, err := s.repo.FindEngineSkill(context.Background(), strings.ToLower(strings.TrimSpace(engineName)))
	if err != nil {
		return ""
	}
	return strings.TrimSpace(sk.Prompt)
}

// engineCheatsheetForRun 返回引擎机械 how-to 文本：优先从 DB skills 表取
// （seed 每次启动强制刷新，与硬编码 fallback 同源，见 seed_engine_skills.go），
// 不可用时 fallback 到 drawtools.EngineCheatsheet（保证不回归）。所有引擎同权，
// 不设特例——drawio 曾经绕过 DB 直用硬编码，导致 seed 与 fallback 语义分叉，禁止复辟。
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
	// ADR 0016 Step 5（退役旧 bespoke 路）：统一 tool-use 循环现为 DrawChat 的唯一
	// 路径。旧 provider.Complete 单发路（含 splitSourceAndProse 解析）已删——runUnified
	// 复用完全相同的 prompt 组装（engine cheatsheet / command skill / excalidraw spec /
	// 图范式）+ @ 引用水合，并额外提供工具循环与跨轮记忆，是旧路的严格超集，零降级。
	// conversation_id 缺失/非 UUID 时 runUnified 以 nil convID 跑单轮（仍可用，有工具）。
	if s.engine == nil {
		out <- ChatEvent{Type: "chat.delta", Data: map[string]string{
			"text": "DrawAgent 后端没有注入统一引擎 —— 检查 server wiring（agentEngine）。",
		}}
		out <- ChatEvent{Type: "done", Data: nil}
		return
	}
	if len(req.ParadigmReferences) > 0 && !req.paradigmReferencesReady {
		out <- ChatEvent{Type: "error", Data: map[string]string{
			"message": "paradigm references were not prepared before streaming",
		}}
		out <- ChatEvent{Type: "done", Data: nil}
		return
	}
	s.runUnified(ctx, userID, req, out)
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
