package doccreation

import (
	"encoding/json"
	"errors"
	"log/slog"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
	"github.com/quboliu/code-scalpel/backend/pkg/composerctx"
)

// Reference 是 Doc Workbench 接收的结构化 @ 引用负载；JSON 键与 drawchat / agent 保持一致。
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

type resolvedDocCommand struct {
	SkillSlug string
	Prompt    string
}

type diagramReference struct {
	ID              string
	Name            string
	Engine          string
	Source          string
	SourceKind      string
	LatestVersionNo int
}

// Reference kind 枚举（03 §A.1，与 drawchat 同字符串）。doc 表面只用前三种
// （codeset / diagram_set / writing_paradigm），不含 diagram_paradigm / document。
//
// writing_paradigm 的 canonical id 是 document_template_versions.id；旧
// document_templates.id 只作为兼容输入，由共享 Module 解析成实际版本 id。
const (
	RefKindCodeset         = composerctx.RefKindCodeset
	RefKindDiagramSet      = composerctx.RefKindDiagramSet
	RefKindWritingParadigm = composerctx.RefKindWritingParadigm
)

// applyComposerContextToPlanReq 是 Doc Workbench 的 Adapter：共享 Module 负责解析
// @ / command，Doc 只把 PlanEffects 接回既有 CreatePlanRequest 字段。
func (s *Service) applyComposerContextToPlanReq(userID uuid.UUID, req *CreatePlanRequest) (*resolvedDocCommand, error) {
	if req == nil {
		return nil, nil
	}

	refs := supportedDocComposerReferences(req.References)
	if len(refs) == 0 && !hasDocSkillCommand(req.Command) {
		return nil, nil
	}

	result := composerctx.NewResolver(s.db).Resolve(userID, refs, toComposerCommandInvocation(req.Command))
	if err := docComposerDroppedError(result.DroppedReferences); err != nil {
		return nil, err
	}
	mergePlanEffectsIntoPlanReq(req, result.PlanEffects)
	return toResolvedDocCommand(result.Command), nil
}

func supportedDocComposerReferences(refs []Reference) []composerctx.Reference {
	out := make([]composerctx.Reference, 0, len(refs))
	for _, ref := range refs {
		kind := strings.TrimSpace(ref.Kind)
		id := strings.TrimSpace(ref.ID)
		if kind == "" || id == "" {
			continue
		}
		switch kind {
		case RefKindCodeset, RefKindDiagramSet, RefKindWritingParadigm:
			out = append(out, toComposerReference(Reference{Kind: kind, ID: id, Label: ref.Label}))
		default:
			slog.Warn("doccreation: drop unsupported reference kind",
				"kind", kind, "id", id)
		}
	}
	return out
}

func hasDocSkillCommand(command *CommandInvocation) bool {
	return command != nil && strings.TrimSpace(command.SkillSlug) != ""
}

func toComposerReference(ref Reference) composerctx.Reference {
	return composerctx.Reference{
		Kind:  ref.Kind,
		ID:    ref.ID,
		Label: ref.Label,
	}
}

func toComposerCommandInvocation(command *CommandInvocation) *composerctx.CommandInvocation {
	if command == nil {
		return nil
	}
	return &composerctx.CommandInvocation{
		SkillSlug: command.SkillSlug,
		Builtin:   command.Builtin,
	}
}

func toResolvedDocCommand(command *composerctx.CommandResult) *resolvedDocCommand {
	if command == nil {
		return nil
	}
	return &resolvedDocCommand{
		SkillSlug: command.SkillSlug,
		Prompt:    command.Prompt,
	}
}

func docComposerDroppedError(drops []composerctx.DroppedReference) error {
	for _, drop := range drops {
		if drop.Reason == composerctx.DropReasonInvalidID || drop.Reason == composerctx.DropReasonDBUnavailable {
			return ErrInvalidRequest
		}
		switch drop.Kind {
		case RefKindCodeset:
			return ErrProjectNotFound
		case RefKindDiagramSet:
			return ErrDiagramSetNotFound
		case RefKindWritingParadigm:
			return ErrTemplateNotFound
		}
	}
	return nil
}

func (s *Service) validateSourceProjectIDs(userID uuid.UUID, raw []string) ([]string, error) {
	return s.validateSourceProjectIDsWithDB(s.db, userID, raw)
}

func (s *Service) validateSourceProjectIDsWithDB(db *gorm.DB, userID uuid.UUID, raw []string) ([]string, error) {
	if len(raw) == 0 {
		return []string{}, nil
	}
	out := make([]string, 0, len(raw))
	seen := make(map[string]struct{}, len(raw))
	for _, value := range raw {
		projectID, err := uuid.Parse(strings.TrimSpace(value))
		if err != nil {
			return nil, ErrInvalidRequest
		}
		key := projectID.String()
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}

		var count int64
		if err := db.Model(&models.Project{}).
			Where("id = ?", projectID).
			Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
			Count(&count).Error; err != nil {
			return nil, err
		}
		if count == 0 {
			return nil, ErrProjectNotFound
		}
		out = append(out, key)
	}
	return out, nil
}

func (s *Service) validateTemplateVersion(userID, templateVersionID uuid.UUID) error {
	_, err := s.findTemplateVersionWithDB(s.db, userID, templateVersionID)
	return err
}

func (s *Service) findTemplateVersionWithDB(db *gorm.DB, userID, templateVersionID uuid.UUID) (*templateVersionRecord, error) {
	var record templateVersionRecord
	err := db.Table("document_template_versions v").
		Select(`v.id, v.template_id, t.slug AS template_slug, t.name AS template_name,
			v.version_no, v.body_markdown, v.schema_version, v.paradigm_json,
			v.variables_schema, v.diagram_slots,
			v.sample_context, v.status, v.created_at, v.updated_at`).
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.id = ? AND v.status = ? AND t.status = ?", templateVersionID, models.DocumentTemplateStatusActive, models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "t", PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedPointerEquals("v.id").Gorm()).
		Scan(&record).Error
	if err != nil {
		return nil, err
	}
	if record.ID == uuid.Nil {
		return nil, ErrTemplateNotFound
	}
	return &record, nil
}

func (s *Service) validateDiagramSetIDsWithDB(db *gorm.DB, userID uuid.UUID, raw []string) ([]string, error) {
	if len(raw) == 0 {
		return []string{}, nil
	}
	out := make([]string, 0, len(raw))
	seen := make(map[string]struct{}, len(raw))
	for _, value := range raw {
		diagramSetID, err := uuid.Parse(strings.TrimSpace(value))
		if err != nil {
			return nil, ErrInvalidRequest
		}
		key := diagramSetID.String()
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}

		var count int64
		err = db.Model(&models.DiagramSet{}).
			Where("id = ?", diagramSetID).
			Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
			Count(&count).Error
		if err != nil {
			return nil, err
		}
		if count == 0 {
			return nil, ErrDiagramSetNotFound
		}
		out = append(out, key)
	}
	return out, nil
}

func (s *Service) findDiagramReferencesWithDB(db *gorm.DB, userID uuid.UUID, raw []string) ([]diagramReference, error) {
	ids, err := s.validateDiagramSetIDsWithDB(db, userID, raw)
	if err != nil {
		return nil, err
	}
	refs := make([]diagramReference, 0, len(ids))
	for _, id := range ids {
		diagramSetID, err := uuid.Parse(id)
		if err != nil {
			return nil, ErrInvalidRequest
		}
		var row models.DiagramSet
		err = db.Select("id", "name", "engine", "source", "source_kind", "latest_version_no").
			Where("id = ?", diagramSetID).
			Scopes(assets.ScopeFor(assets.ScopeColumns{PublicValue: models.VisibilityPublic}).Visible(userID).Gorm()).
			First(&row).Error
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, ErrDiagramSetNotFound
			}
			return nil, err
		}
		refs = append(refs, diagramReference{
			ID:              row.ID.String(),
			Name:            row.Name,
			Engine:          row.Engine,
			Source:          row.Source,
			SourceKind:      string(row.SourceKind),
			LatestVersionNo: row.LatestVersionNo,
		})
	}
	return refs, nil
}

func mergePlanEffectsIntoPlanReq(req *CreatePlanRequest, effects composerctx.PlanEffects) {
	if len(effects.SourceProjectIDs) > 0 {
		projectSet := newOrderedStringSet(req.SourceProjectIDs)
		for _, id := range effects.SourceProjectIDs {
			projectSet.add(id)
		}
		req.SourceProjectIDs = projectSet.slice()
	}

	if effects.DocumentTemplateVersionID != "" {
		templateVersionID := effects.DocumentTemplateVersionID
		req.DocumentTemplateVersionID = &templateVersionID
	}

	if len(effects.DiagramSetIDs) > 0 {
		diagramSet := newOrderedStringSet(diagramSetIDsFromPlanJSON(string(plansafeRaw(req.PlanJSON))))
		for _, id := range effects.DiagramSetIDs {
			diagramSet.add(id)
		}
		req.PlanJSON = mergeDiagramSetIDsIntoPlanJSON(req.PlanJSON, diagramSet.slice())
	}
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

// plansafeRaw 把可能为 nil 的 json.RawMessage 归一为非 nil（空时返回 "{}"）。
func plansafeRaw(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 {
		return json.RawMessage("{}")
	}
	return raw
}
