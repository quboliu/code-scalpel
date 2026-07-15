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

import "github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"

// Request is the chat protocol body. Mirrors what useDrawAgentChat sends.
//
// The shape is forward-compatible with the eventual Engine-based path: when
// that lands, the handler reads the same fields and routes through Engine
// rather than calling Complete directly.
type Request struct {
	Engine    string `json:"engine" binding:"required"`
	ChartType string `json:"chart_type,omitempty"`
	Source    string `json:"source,omitempty"` // current editor contents (for modify-style asks)
	Message   string `json:"message" binding:"required"`
	ProjectID string `json:"project_id,omitempty"`
	History   []Turn `json:"history,omitempty"` // prior turns; ignored (legacy path) — memory now lives server-side

	// ConversationID 是前端 activeConversationId（ADR 0016 Step 1）。须为真 UUID：
	// 统一循环以它为会话身份键，加载/回放/持久化全轨迹历史（跨轮记忆，修失忆）。
	// 非 UUID / 空 → 不启用统一路径，回落旧单发 Complete（向后兼容老客户端）。
	ConversationID string `json:"conversation_id,omitempty"`

	// ParadigmVersionID 可选：前端 @图范式 选中后传入的图范式版本 ID（ADR 0014 §三）。
	// 若非空且引擎一致，则把该版本 BodyMarkdown 注入 systemPrompt（防漂移：引擎不一致则忽略）。
	// 优先级：显式传入 > DiagramSetID 绑定版本。
	ParadigmVersionID string `json:"paradigm_version_id,omitempty"`

	// DiagramSetID 可选：当前编辑的图 ID，用于自动读取其绑定的图范式。
	// 若 ParadigmVersionID 非空则本字段被覆盖（ParadigmVersionID 优先）。
	DiagramSetID string `json:"diagram_set_id,omitempty"`

	// References 是结构化 @ 引用负载（ADR 0015 §四 / 03 §A.2，冻结契约）。
	// 共享 Composer 发出 [{kind,id,label}]，与人读正文解耦：用户看到 chip，
	// agent 收到结构化引用。后端按 kind 分类水合（resolveReferences，03 §A.5）：
	// 小资源（图集/范式正文/单篇文档）限额 inline，大资源（codeset）只注句柄。
	// 加法、向后兼容：老客户端不传则行为不变，仍走 message 内嵌 token 正则兜底。
	References []Reference `json:"references,omitempty"`

	// ParadigmReferences 是 S4a 合参契约，与既有 Composer 资源
	// References 分离。asset 引用必须显式带 asset_kind，服务端不探测表。
	ParadigmReferences []paradigmreference.Reference `json:"paradigm_references,omitempty"`

	// paradigmReferenceResult 由 Handler 在写 SSE headers 前解析，
	// 保证本轮的 prompt/session/SSE/会话投影共用同一快照。
	paradigmReferenceResult paradigmreference.Result
	paradigmReferencesReady bool

	// Command 是本轮的 / 命令调用（arm-the-turn，ADR 0015 §八 / 03 §A.2）。
	// skill_slug 非空时载入该 skill 的 prompt 拌进本轮 system prompt；
	// builtin 一般前端自处理（/clear、/web 等），此处留扩展位。
	Command *CommandInvocation `json:"command,omitempty"`

	// Images 是当前画布截图/批注图。主模型原生支持 vision 时直连 DrawAgent
	// 主循环；只有 text-only 主模型才走辅助视觉模型转述。
	Images []ImageInput `json:"images,omitempty"`

	// Annotations 是画布批注的结构化语义（ADR 0031）。无论是否有图片都会被后端
	// 解析成 【画布批注理解】 块 prepend 到 query；这是无视觉地板，主通道。
	Annotations []AnnotationInput `json:"annotations,omitempty"`
}

type ImageInput struct {
	MimeType   string `json:"mime_type"`
	DataBase64 string `json:"data_base64"`
}

type AnnotationInput struct {
	Kind         string             `json:"kind"` // marquee | pen | point
	Region       *AnnotationRect    `json:"region,omitempty"`
	Comment      string             `json:"comment,omitempty"`
	SelectedText string             `json:"selected_text,omitempty"`
	Targets      []AnnotationTarget `json:"targets,omitempty"`
}

type AnnotationTarget struct {
	CellID     string  `json:"cell_id"`
	CellKind   string  `json:"cell_kind"`
	Confidence float64 `json:"confidence"`
}

type AnnotationRect struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
	W float64 `json:"w"`
	H float64 `json:"h"`
}

// Reference 是一条结构化 @ 引用（03 §A.2 冻结契约，JSON 键不得擅改）。
// Kind 取值见 03 §A.1 枚举：codeset / diagram_set / document /
// writing_paradigm / diagram_paradigm。ID 是对应实体的主键。Label 仅供
// 日志与回显，后端不信任（owner 校验 + 真实查询以 ID 为准）。
type Reference struct {
	Kind  string `json:"kind"`
	ID    string `json:"id"`
	Label string `json:"label,omitempty"`
}

// CommandInvocation 是 / 命令的结构化负载（03 §A.2 冻结契约）。
// SkillSlug 指向 skills 表中的领域命令（arm-the-turn：把其 prompt 拌进本轮）；
// Builtin 指向纯 UI/转控内置命令（一般前端自处理，后端留扩展）。
type CommandInvocation struct {
	SkillSlug string `json:"skill_slug,omitempty"`
	Builtin   string `json:"builtin,omitempty"`
}

// Reference kind 枚举（03 §A.1，前后端必须一致）。
const (
	RefKindCodeset         = "codeset"          // Project（codeset），不 inline，只注 project id 句柄
	RefKindDiagramSet      = "diagram_set"      // DiagramSet（图集），inline 图源码
	RefKindDocument        = "document"         // Document（文档），inline markdown
	RefKindWritingParadigm = "writing_paradigm" // DocumentTemplate（写作范式），inline 默认版本 body_markdown
	RefKindDiagramParadigm = "diagram_paradigm" // DiagramTemplate（图范式），inline 默认版本 body_markdown
)

// Turn is one historical message; reserved for multi-turn in a future commit.
type Turn struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}
