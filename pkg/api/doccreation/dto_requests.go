package doccreation

import "encoding/json"

type CreateDocumentRequest struct {
	Title    string          `json:"title"`
	Markdown string          `json:"markdown"`
	Content  json.RawMessage `json:"content"`
	Tags     []string        `json:"tags"`
}

type UpdateDocumentRequest struct {
	Title    *string          `json:"title"`
	Markdown *string          `json:"markdown"`
	Content  *json.RawMessage `json:"content"`
	Summary  *string          `json:"summary"`
}

type RecoverDraftRevisionRequest struct {
	RevisionID string `json:"revision_id" binding:"required,uuid"`
}

type ForkDraftFromRevisionRequest struct {
	RevisionID string `json:"revision_id" binding:"required,uuid"`
	Title      string `json:"title"`
}

type PublishDraftRequest struct {
	ProjectID  string  `json:"project_id" binding:"required,uuid"`
	Path       string  `json:"path"`
	RevisionID *string `json:"revision_id" binding:"omitempty,uuid"`
	ProposalID *string `json:"proposal_id" binding:"omitempty,uuid"`
	Visibility string  `json:"visibility"`
	Overwrite  bool    `json:"overwrite"`
}

type SaveProposalDiagramAssetRequest struct {
	DiagramIndex int      `json:"diagram_index"`
	Name         string   `json:"name"`
	Description  string   `json:"description"`
	Tags         []string `json:"tags"`
}

type CreateTemplateFromDraftRequest struct {
	RevisionID  *string  `json:"revision_id" binding:"omitempty,uuid"`
	Name        string   `json:"name" binding:"required,min=1,max=255"`
	Slug        string   `json:"slug"`
	Description string   `json:"description"`
	Sanitize    bool     `json:"sanitize"`
	Tags        []string `json:"tags"`
}

type DistillParadigmRequest struct {
	SourceDocumentIDs []string `json:"source_document_ids"`
	TargetTemplateID  *string  `json:"target_template_id" binding:"omitempty,uuid"`
	Goal              string   `json:"goal"`
	Tuning            string   `json:"tuning"`
	Name              string   `json:"name"`
}

type ParadigmTurnRequest struct {
	CurrentMarkdown   string   `json:"current_markdown"`
	Message           string   `json:"message" binding:"required"`
	SourceDocumentIDs []string `json:"source_document_ids"`
	Mode              string   `json:"mode"`
}

type CreateParadigmRequest struct {
	Name          string          `json:"name" binding:"required"`
	Slug          string          `json:"slug"`
	Description   string          `json:"description"`
	BodyMarkdown  string          `json:"body_markdown"`
	SchemaVersion int             `json:"schema_version"`
	Paradigm      json.RawMessage `json:"paradigm"`
}

type CreateParadigmVersionRequest struct {
	BodyMarkdown  string          `json:"body_markdown"`
	SchemaVersion int             `json:"schema_version"`
	Paradigm      json.RawMessage `json:"paradigm"`
	SetDefault    bool            `json:"set_default"`
}

type SetParadigmDefaultVersionRequest struct {
	VersionID string `json:"version_id" binding:"required,uuid"`
}

type DLPScanDraftRequest struct {
	RevisionID *string `json:"revision_id" binding:"omitempty,uuid"`
	Mode       string  `json:"mode"`
}

type DLPRedactDraftRequest struct {
	RevisionID *string `json:"revision_id" binding:"omitempty,uuid"`
	Mode       string  `json:"mode"`
	Apply      bool    `json:"apply"`
	Summary    string  `json:"summary"`
}

type WebSearchPlanRequest struct {
	Query      string   `json:"query"`
	URLs       []string `json:"urls"`
	MaxResults int      `json:"max_results"`
	Snapshot   *bool    `json:"snapshot"`
}

type DiscoverProjectsRequest struct {
	Limit         int  `json:"limit"`
	IncludePublic bool `json:"include_public"`
}

type CreatePlanRequest struct {
	Goal                      string          `json:"goal" binding:"required"`
	TargetDocumentID          *string         `json:"target_document_id" binding:"omitempty,uuid"`
	OutputLanguage            string          `json:"output_language"`
	SourceProjectIDs          []string        `json:"source_project_ids"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id" binding:"omitempty,uuid"`
	ApplyMode                 string          `json:"apply_mode"`
	WebPolicy                 string          `json:"web_policy"`
	OperationIntent           string          `json:"operation_intent"`
	PlanJSON                  json.RawMessage `json:"plan_json"`

	// References 是共享 Composer 发出的结构化 @ 引用（ADR 0015 §四 + 03 §A.2 冻结契约）。
	// doc 表面只用 codeset / diagram_set / writing_paradigm 三种；CreatePlan 会把它们
	// 折叠进上面的 SourceProjectIDs / DocumentTemplateVersionID / PlanJSON.diagram_set_ids
	// （applyComposerContextToPlanReq），再走既有 owner 校验链。加法式向后兼容：老客户端
	// 不传则行为不变。
	References []Reference `json:"references,omitempty"`

	// Command 是本轮 / 命令调用（arm-the-turn，ADR 0015 §八）。skill_slug 非空时
	// CreatePlan 载入该 skill 的 prompt 拌进 goal（freeform 引擎只认 goal）。
	Command *CommandInvocation `json:"command,omitempty"`
}

type UpdatePlanRequest struct {
	Goal                      *string          `json:"goal"`
	TargetDocumentID          *string          `json:"target_document_id"`
	OutputLanguage            *string          `json:"output_language"`
	SourceProjectIDs          *[]string        `json:"source_project_ids"`
	DocumentTemplateVersionID *string          `json:"document_template_version_id"`
	ApplyMode                 *string          `json:"apply_mode"`
	WebPolicy                 *string          `json:"web_policy"`
	OperationIntent           *string          `json:"operation_intent"`
	PlanJSON                  *json.RawMessage `json:"plan_json"`
}

type CreatePresetRequest struct {
	FromPlanID                *string         `json:"from_plan_id" binding:"omitempty,uuid"`
	Name                      string          `json:"name" binding:"required,min=1,max=255"`
	Description               string          `json:"description"`
	Goal                      string          `json:"goal"`
	OutputLanguage            string          `json:"output_language"`
	SourceProjectIDs          []string        `json:"source_project_ids"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id" binding:"omitempty,uuid"`
	ApplyMode                 string          `json:"apply_mode"`
	WebPolicy                 string          `json:"web_policy"`
	OperationIntent           string          `json:"operation_intent"`
	PlanJSON                  json.RawMessage `json:"plan_json"`
	Tags                      []string        `json:"tags"`
}

type UsePresetRequest struct {
	TargetDocumentID *string `json:"target_document_id" binding:"omitempty,uuid"`
}

type UpsertCollaboratorRequest struct {
	UserID string `json:"user_id" binding:"required,uuid"`
	Role   string `json:"role" binding:"omitempty,oneof=viewer commenter editor owner"`
}

type CreateCommentThreadRequest struct {
	RevisionID *string         `json:"revision_id" binding:"omitempty,uuid"`
	AnchorType string          `json:"anchor_type"`
	AnchorJSON json.RawMessage `json:"anchor_json"`
	Body       string          `json:"body" binding:"required"`
}

type ReplyCommentRequest struct {
	Body string `json:"body" binding:"required"`
}
