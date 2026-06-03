package doccreation

import (
	"encoding/json"
	"log/slog"
	"strings"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// 结构化 @ 引用 + / 命令负载（ADR 0015 §四/§八 + 03 §A.2 冻结契约）。
//
// JSON 键与 drawchat.Reference / drawchat.CommandInvocation 一致（前后端全站统一）。
// 这里是 **doc 表面专用** 的 dto + resolver（切片 2），刻意不复用 drawchat 的
// resolver：drawchat 走「取正文限额 inline 进 system prompt」；doc 是 freeform 引擎、
// 无独立 system prompt 入口，正确做法是把三类 ref 映射到既有 Plan 字段
// （codeset→source_project_ids、writing_paradigm→document_template_version_id、
// diagram_set→plan_json.diagram_set_ids），复用已 battle-tested 的 Plan 水合链。
// 两者水合语义根本不同，且本切片禁止改 drawchat —— 故 doc-local，convergence 留 follow-up。
type Reference struct {
	Kind  string `json:"kind"`
	ID    string `json:"id"`
	Label string `json:"label,omitempty"`
}

// CommandInvocation 是 / 命令的结构化负载（arm-the-turn）。SkillSlug 指向 skills
// 表中的领域命令，后端把其 prompt 拌进本轮 goal（freeform 引擎只认 goal）。
// Builtin 一般前端自处理（/clear 等），后端留扩展。
type CommandInvocation struct {
	SkillSlug string `json:"skill_slug,omitempty"`
	Builtin   string `json:"builtin,omitempty"`
}

// Reference kind 枚举（03 §A.1，与 drawchat 同字符串）。doc 表面只用前三种
// （codeset / diagram_set / writing_paradigm），不含 diagram_paradigm / document。
//
// 注意（契约偏差，见 slice2-doc.md §3.3）：writing_paradigm 在 doc 表面其候选来自
// /doc-creation/templates，返回的 id 即 **template version id**（与既有
// DocContextValue.template.id 语义一致），直接映射到 document_template_version_id，
// 不再走「template id → default version」二跳。
const (
	RefKindCodeset         = "codeset"
	RefKindDiagramSet      = "diagram_set"
	RefKindWritingParadigm = "writing_paradigm"
)

// applyReferencesToPlanReq 把本轮结构化 @ 引用按 kind 折叠进 CreatePlanRequest 的
// 既有字段（加法式，与显式字段取并集；去重）。owner 校验复用 CreatePlan 后续既有的
// validateSourceProjectIDs / validateTemplateVersion / validateDiagramSetIDsWithDB
// （它们本就 owner-scoped + Fork-first），故此处只做无副作用的字段归并，不查库。
//
// 返回归并后的 (sourceProjectIDs, templateVersionID, diagramSetIDs)。调用方据此覆盖
// req 对应字段后再走原有校验链。未知 kind 记日志后丢弃。
func mergeReferencesIntoPlanReq(req *CreatePlanRequest) {
	if len(req.References) == 0 {
		return
	}

	projectSet := newOrderedStringSet(req.SourceProjectIDs)
	diagramSet := newOrderedStringSet(diagramSetIDsFromPlanJSON(string(plansafeRaw(req.PlanJSON))))
	templateVersionID := strings.TrimSpace(deref(req.DocumentTemplateVersionID))

	for _, ref := range req.References {
		kind := strings.TrimSpace(ref.Kind)
		id := strings.TrimSpace(ref.ID)
		if kind == "" || id == "" {
			continue
		}
		switch kind {
		case RefKindCodeset:
			projectSet.add(id)
		case RefKindDiagramSet:
			diagramSet.add(id)
		case RefKindWritingParadigm:
			// 单选语义：最后一个 writing_paradigm 引用胜出（与 DocContextTray 单选一致）。
			templateVersionID = id
		default:
			slog.Warn("doccreation: drop unsupported reference kind",
				"kind", kind, "id", id)
		}
	}

	req.SourceProjectIDs = projectSet.slice()
	if templateVersionID != "" {
		req.DocumentTemplateVersionID = &templateVersionID
	}
	req.PlanJSON = mergeDiagramSetIDsIntoPlanJSON(req.PlanJSON, diagramSet.slice())
}

// mergeDiagramSetIDsIntoPlanJSON 把 diagram_set_ids 并回 plan_json（保留 plan_json
// 内其它键，如 selection_anchor）。ids 为空时不动 plan_json。
func mergeDiagramSetIDsIntoPlanJSON(raw json.RawMessage, ids []string) json.RawMessage {
	if len(ids) == 0 {
		return raw
	}
	payload := map[string]any{}
	if trimmed := strings.TrimSpace(string(raw)); trimmed != "" && trimmed != "null" {
		_ = json.Unmarshal([]byte(trimmed), &payload)
	}
	payload["diagram_set_ids"] = ids
	merged, err := json.Marshal(payload)
	if err != nil {
		return raw
	}
	return merged
}

// loadCommandSkillPrompt 按 command.skill_slug 载入领域命令 skill 的 prompt
// （arm-the-turn，ADR 0015 §八；镜像 drawchat.loadCommandSkillPrompt）。只接 active
// 且对 userID 可见（system 或自有）的 skill，避免越权拉别人的私有 skill。
// 查不到 / 无 prompt 返回空串。
func (s *Service) loadCommandSkillPrompt(userID uuid.UUID, slug string) string {
	if s.db == nil {
		return ""
	}
	slug = strings.TrimSpace(slug)
	if slug == "" {
		return ""
	}
	var sk models.Skill
	err := s.db.
		Where("slug = ? AND status = ?", slug, models.SkillStatusActive).
		Where("visibility = ? OR owner_id = ?", models.SkillVisibilitySystem, userID).
		First(&sk).Error
	if err != nil {
		slog.Warn("doccreation: command skill not found or not visible",
			"slug", slug, "user_id", userID, "error", err)
		return ""
	}
	return strings.TrimSpace(sk.Prompt)
}

// buildGoalWithCommandPrompt 把领域命令 skill 的 prompt 以「命令指令」段拌进 goal。
// freeform 引擎只把 input["goal"] 喂 LLM，故命令 prompt 必须经 goal 注入（arm-the-turn）。
// prompt 为空时原样返回 goal。
func buildGoalWithCommandPrompt(goal, prompt string) string {
	prompt = strings.TrimSpace(prompt)
	if prompt == "" {
		return goal
	}
	return "【命令指令】请按以下命令配方执行本轮创作（这是“怎么做”的指导，禁止把本指导文字本身写进文档正文）：\n" +
		prompt +
		"\n——————\n【创作目标】" + goal
}

// ── 小工具 ────────────────────────────────────────────────────────────────

type orderedStringSet struct {
	seen  map[string]struct{}
	order []string
}

func newOrderedStringSet(initial []string) *orderedStringSet {
	s := &orderedStringSet{seen: map[string]struct{}{}}
	for _, v := range initial {
		s.add(v)
	}
	return s
}

func (s *orderedStringSet) add(v string) {
	v = strings.TrimSpace(v)
	if v == "" {
		return
	}
	if _, ok := s.seen[v]; ok {
		return
	}
	s.seen[v] = struct{}{}
	s.order = append(s.order, v)
}

func (s *orderedStringSet) slice() []string {
	if len(s.order) == 0 {
		return nil
	}
	return s.order
}

func deref(p *string) string {
	if p == nil {
		return ""
	}
	return *p
}

// plansafeRaw 把可能为 nil 的 json.RawMessage 归一为非 nil（空时返回 "{}"）。
func plansafeRaw(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 {
		return json.RawMessage("{}")
	}
	return raw
}
