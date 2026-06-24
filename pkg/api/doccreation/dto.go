package doccreation

import (
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}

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

type DocumentResponse struct {
	Document        DocumentItemResponse      `json:"document"`
	CurrentRevision *DocumentRevisionResponse `json:"current_revision,omitempty"`
}

type DocumentItemResponse struct {
	ID                    string          `json:"id"`
	CollectionID          string          `json:"collection_id"`
	OwnerID               string          `json:"owner_id"`
	Visibility            string          `json:"visibility"`
	ParentID              *string         `json:"parent_id,omitempty"`
	Title                 string          `json:"title"`
	Icon                  string          `json:"icon,omitempty"`
	Tags                  json.RawMessage `json:"tags"`
	Content               json.RawMessage `json:"content"`
	Markdown              string          `json:"markdown,omitempty"`
	Framework             string          `json:"framework,omitempty"`
	Attachments           json.RawMessage `json:"attachments"`
	SortOrder             int             `json:"sort_order"`
	WordCount             int             `json:"word_count"`
	IsArchived            bool            `json:"is_archived"`
	IsPinned              bool            `json:"is_pinned"`
	PublishedRevisionID   *string         `json:"published_revision_id"`
	HasUnpublishedChanges bool            `json:"has_unpublished_changes"`
	CreatedBy             string          `json:"created_by"`
	CreatedAt             string          `json:"created_at"`
	UpdatedAt             string          `json:"updated_at"`
	SourceSpaceItemID     *string         `json:"source_space_item_id,omitempty"`
}

type SourceDocumentResponse struct {
	ID        string   `json:"id"`
	Title     string   `json:"title"`
	Tags      []string `json:"tags"`
	WordCount int      `json:"word_count"`
	Summary   string   `json:"summary"`
	UpdatedAt string   `json:"updated_at"`
}

type ListSourceDocumentsResponse struct {
	Documents []SourceDocumentResponse `json:"documents"`
	Total     int64                    `json:"total"`
}

type DocumentRevisionResponse struct {
	ID                        string          `json:"id"`
	DocumentID                string          `json:"document_id"`
	ParentRevisionID          *string         `json:"parent_revision_id,omitempty"`
	MarkdownSnapshot          string          `json:"markdown_snapshot"`
	ContentSnapshot           json.RawMessage `json:"content_snapshot"`
	PatchJSON                 json.RawMessage `json:"patch_json"`
	SessionID                 *string         `json:"session_id,omitempty"`
	ProposalID                *string         `json:"proposal_id,omitempty"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id,omitempty"`
	SourceProjectIDs          json.RawMessage `json:"source_project_ids"`
	DiagramUsages             json.RawMessage `json:"diagram_usages"`
	ChangeKind                string          `json:"change_kind"`
	ApplyMode                 string          `json:"apply_mode"`
	Summary                   string          `json:"summary,omitempty"`
	CreatedBy                 string          `json:"created_by"`
	CreatedAt                 string          `json:"created_at"`
}

type ListRevisionsResponse struct {
	Revisions []DocumentRevisionResponse `json:"revisions"`
	Total     int64                      `json:"total"`
}

type DocumentChangeProposalResponse struct {
	ID                string          `json:"id"`
	DocumentID        string          `json:"document_id"`
	BaseRevisionID    *string         `json:"base_revision_id,omitempty"`
	SessionID         *string         `json:"session_id,omitempty"`
	PlanID            *string         `json:"plan_id,omitempty"`
	Status            string          `json:"status"`
	OperationType     string          `json:"operation_type"`
	PatchJSON         json.RawMessage `json:"patch_json"`
	PreviewMarkdown   string          `json:"preview_markdown"`
	Summary           string          `json:"summary,omitempty"`
	EvidenceRefs      json.RawMessage `json:"evidence_refs"`
	CreatedBy         string          `json:"created_by"`
	AppliedRevisionID *string         `json:"applied_revision_id,omitempty"`
	CreatedAt         string          `json:"created_at"`
	UpdatedAt         string          `json:"updated_at"`
}

type DocCreationPresetResponse struct {
	ID                        string          `json:"id"`
	UserID                    string          `json:"user_id"`
	Name                      string          `json:"name"`
	Description               string          `json:"description,omitempty"`
	Goal                      string          `json:"goal"`
	OutputLanguage            string          `json:"output_language"`
	SourceProjectIDs          json.RawMessage `json:"source_project_ids"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id,omitempty"`
	ApplyMode                 string          `json:"apply_mode"`
	WebPolicy                 string          `json:"web_policy"`
	OperationIntent           string          `json:"operation_intent"`
	PlanJSON                  json.RawMessage `json:"plan_json"`
	Tags                      json.RawMessage `json:"tags"`
	LastUsedAt                *string         `json:"last_used_at,omitempty"`
	CreatedAt                 string          `json:"created_at"`
	UpdatedAt                 string          `json:"updated_at"`
}

type ListPresetsResponse struct {
	Presets []DocCreationPresetResponse `json:"presets"`
	Total   int64                       `json:"total"`
}

type UsePresetResponse struct {
	Preset DocCreationPresetResponse `json:"preset"`
	Plan   DocCreationPlanResponse   `json:"plan"`
}

type DocumentCollaboratorResponse struct {
	ID         string `json:"id"`
	DocumentID string `json:"document_id"`
	UserID     string `json:"user_id"`
	Role       string `json:"role"`
	CreatedAt  string `json:"created_at"`
	UpdatedAt  string `json:"updated_at"`
}

type ListCollaboratorsResponse struct {
	Collaborators []DocumentCollaboratorResponse `json:"collaborators"`
	Total         int                            `json:"total"`
}

type DocumentCommentResponse struct {
	ID              string  `json:"id"`
	ThreadID        string  `json:"thread_id"`
	DocumentID      string  `json:"document_id"`
	ParentCommentID *string `json:"parent_comment_id,omitempty"`
	Body            string  `json:"body"`
	CreatedBy       string  `json:"created_by"`
	CreatedAt       string  `json:"created_at"`
	UpdatedAt       string  `json:"updated_at"`
}

type DocumentCommentThreadResponse struct {
	ID         string                    `json:"id"`
	DocumentID string                    `json:"document_id"`
	RevisionID *string                   `json:"revision_id,omitempty"`
	AnchorType string                    `json:"anchor_type"`
	AnchorJSON json.RawMessage           `json:"anchor_json"`
	Status     string                    `json:"status"`
	CreatedBy  string                    `json:"created_by"`
	ResolvedBy *string                   `json:"resolved_by,omitempty"`
	ResolvedAt *string                   `json:"resolved_at,omitempty"`
	CreatedAt  string                    `json:"created_at"`
	UpdatedAt  string                    `json:"updated_at"`
	Comments   []DocumentCommentResponse `json:"comments"`
}

type ListCommentThreadsResponse struct {
	Threads []DocumentCommentThreadResponse `json:"threads"`
	Total   int                             `json:"total"`
}

type ListProposalsResponse struct {
	Proposals []DocumentChangeProposalResponse `json:"proposals"`
	Total     int64                            `json:"total"`
}

type DocCreationPlanResponse struct {
	ID                        string          `json:"id"`
	UserID                    string          `json:"user_id"`
	TargetDocumentID          *string         `json:"target_document_id,omitempty"`
	Status                    string          `json:"status"`
	Goal                      string          `json:"goal"`
	OutputLanguage            string          `json:"output_language"`
	SourceProjectIDs          json.RawMessage `json:"source_project_ids"`
	DocumentTemplateVersionID *string         `json:"document_template_version_id,omitempty"`
	ApplyMode                 string          `json:"apply_mode"`
	WebPolicy                 string          `json:"web_policy"`
	OperationIntent           string          `json:"operation_intent"`
	PlanJSON                  json.RawMessage `json:"plan_json"`
	CreatedAt                 string          `json:"created_at"`
	UpdatedAt                 string          `json:"updated_at"`
}

type GeneratePlanResponse struct {
	Plan     DocCreationPlanResponse        `json:"plan"`
	Document DocumentResponse               `json:"document"`
	Proposal DocumentChangeProposalResponse `json:"proposal"`
}

type ApplyProposalResponse struct {
	Proposal DocumentChangeProposalResponse `json:"proposal"`
	Revision DocumentRevisionResponse       `json:"revision"`
	Document DocumentResponse               `json:"document"`
}

type PublishDraftResponse struct {
	Document      DocumentResponse               `json:"document"`
	Revision      DocumentRevisionResponse       `json:"revision"`
	SpaceItem     PublishedSpaceItemResponse     `json:"space_item"`
	SpaceRevision PublishedSpaceRevisionResponse `json:"space_revision"`
}

type PublishedSpaceItemResponse struct {
	ID                string          `json:"id"`
	ProjectID         string          `json:"project_id"`
	ParentID          *string         `json:"parent_id,omitempty"`
	Path              string          `json:"path"`
	Name              string          `json:"name"`
	ItemType          string          `json:"item_type"`
	FileKind          string          `json:"file_kind"`
	MimeType          string          `json:"mime_type,omitempty"`
	Extension         string          `json:"extension,omitempty"`
	StorageBackend    string          `json:"storage_backend"`
	CurrentRevisionID *string         `json:"current_revision_id,omitempty"`
	SourceKind        string          `json:"source_kind"`
	SourceSessionID   *string         `json:"source_session_id,omitempty"`
	SourceJobID       *string         `json:"source_job_id,omitempty"`
	SourceCommitHash  string          `json:"source_commit_hash,omitempty"`
	ProfileRole       string          `json:"profile_role,omitempty"`
	ProfileGroupID    *string         `json:"profile_group_id,omitempty"`
	Locale            string          `json:"locale,omitempty"`
	Visibility        string          `json:"visibility"`
	Metadata          json.RawMessage `json:"metadata"`
	CreatedAt         string          `json:"created_at"`
	UpdatedAt         string          `json:"updated_at"`
}

type PublishedSpaceRevisionResponse struct {
	ID             string          `json:"id"`
	ItemID         string          `json:"item_id"`
	ProjectID      string          `json:"project_id"`
	VersionNo      int             `json:"version_no"`
	ContentMeta    json.RawMessage `json:"content_meta"`
	SizeBytes      int64           `json:"size_bytes"`
	ChecksumSHA256 string          `json:"checksum_sha256"`
	Encoding       string          `json:"encoding"`
	ChangeSummary  string          `json:"change_summary,omitempty"`
	CreatedBy      string          `json:"created_by"`
	CreatedAt      string          `json:"created_at"`
}

type ProposalDiagramBlockResponse struct {
	Index        int    `json:"index"`
	Title        string `json:"title"`
	Engine       string `json:"engine"`
	Source       string `json:"source"`
	DiagramSetID string `json:"diagram_set_id,omitempty"`
}

type DiagramAssetResponse struct {
	ID                    string                    `json:"id"`
	Name                  string                    `json:"name"`
	Engine                string                    `json:"engine"`
	Source                string                    `json:"source"`
	Description           string                    `json:"description,omitempty"`
	Thumbnail             string                    `json:"thumbnail,omitempty"`
	ThumbnailStatus       string                    `json:"thumbnail_status,omitempty"`
	Author                string                    `json:"author,omitempty"`
	SourceKind            string                    `json:"source_kind"`
	Visibility            string                    `json:"visibility"`
	LatestVersionNo       int                       `json:"latest_version_no"`
	PublishedVersionID    *string                   `json:"published_version_id"`
	HasUnpublishedChanges bool                      `json:"has_unpublished_changes"`
	CanEdit               bool                      `json:"can_edit"`
	ForkedFromID          *string                   `json:"forked_from_id,omitempty"`
	Tags                  []DiagramAssetTagResponse `json:"tags"`
	CreatedAt             string                    `json:"created_at"`
	UpdatedAt             string                    `json:"updated_at"`
}

type DiagramAssetTagResponse struct {
	Namespace string  `json:"namespace"`
	Tag       string  `json:"tag"`
	Weight    float32 `json:"weight"`
	Locked    bool    `json:"locked"`
}

type DiagramAssetVersionResponse struct {
	ID                string          `json:"id"`
	DiagramSetID      string          `json:"diagram_set_id"`
	VersionNo         int             `json:"version_no"`
	Title             string          `json:"title,omitempty"`
	SystemPrompt      string          `json:"system_prompt"`
	InstructionPrompt string          `json:"instruction_prompt"`
	ContentSchema     json.RawMessage `json:"content_schema"`
	TemplateBody      string          `json:"template_body"`
	ContentJSON       json.RawMessage `json:"content_json,omitempty"`
	ThemeConfig       json.RawMessage `json:"theme_config"`
	ValidationRules   json.RawMessage `json:"validation_rules"`
	IsDefault         bool            `json:"is_default"`
	CreatedBy         *string         `json:"created_by,omitempty"`
	CreatedAt         string          `json:"created_at"`
}

type SaveProposalDiagramAssetResponse struct {
	Proposal          DocumentChangeProposalResponse `json:"proposal"`
	DiagramSet        DiagramAssetResponse           `json:"diagram_set"`
	DiagramSetVersion DiagramAssetVersionResponse    `json:"diagram_set_version"`
	DiagramBlock      ProposalDiagramBlockResponse   `json:"diagram_block"`
}

type DocCreationTraceSessionResponse struct {
	ID             string  `json:"id"`
	Status         string  `json:"status"`
	Strategy       string  `json:"strategy,omitempty"`
	SkillID        *string `json:"skill_id,omitempty"`
	OutputLanguage string  `json:"output_language,omitempty"`
	StepCount      int     `json:"step_count"`
	Result         string  `json:"result,omitempty"`
	ErrorMessage   string  `json:"error_message,omitempty"`
	CreatedAt      string  `json:"created_at"`
	CompletedAt    *string `json:"completed_at,omitempty"`
}

type DocCreationTraceStepResponse struct {
	StepNumber       int    `json:"step_number"`
	StepType         string `json:"step_type"`
	ToolName         string `json:"tool_name,omitempty"`
	ToolInput        string `json:"tool_input,omitempty"`
	ToolOutput       string `json:"tool_output,omitempty"`
	Reasoning        string `json:"reasoning,omitempty"`
	DurationMs       int    `json:"duration_ms"`
	Status           string `json:"status"`
	PromptTokens     int    `json:"prompt_tokens"`
	CompletionTokens int    `json:"completion_tokens"`
	CreatedAt        string `json:"created_at"`
}

type DocCreationTraceEventResponse struct {
	ID           string          `json:"id"`
	SessionID    *string         `json:"session_id,omitempty"`
	ProposalID   *string         `json:"proposal_id,omitempty"`
	DocumentID   *string         `json:"document_id,omitempty"`
	PlanID       *string         `json:"plan_id,omitempty"`
	SequenceNo   int             `json:"sequence_no"`
	EventType    string          `json:"event_type"`
	Namespace    string          `json:"namespace"`
	Name         string          `json:"name"`
	Status       string          `json:"status"`
	ToolName     string          `json:"tool_name,omitempty"`
	InputJSON    json.RawMessage `json:"input_json"`
	OutputJSON   json.RawMessage `json:"output_json"`
	EvidenceRefs json.RawMessage `json:"evidence_refs"`
	MetadataJSON json.RawMessage `json:"metadata_json"`
	StartedAt    *string         `json:"started_at,omitempty"`
	CompletedAt  *string         `json:"completed_at,omitempty"`
	DurationMs   int             `json:"duration_ms"`
	CreatedAt    string          `json:"created_at"`
}

type DocCreationTraceEdgeResponse struct {
	ID            string          `json:"id"`
	SessionID     *string         `json:"session_id,omitempty"`
	ProposalID    *string         `json:"proposal_id,omitempty"`
	SourceEventID string          `json:"source_event_id"`
	TargetEventID string          `json:"target_event_id"`
	EdgeType      string          `json:"edge_type"`
	MetadataJSON  json.RawMessage `json:"metadata_json"`
	CreatedAt     string          `json:"created_at"`
}

type ProposalTraceResponse struct {
	Proposal     DocumentChangeProposalResponse   `json:"proposal"`
	Session      *DocCreationTraceSessionResponse `json:"session,omitempty"`
	Steps        []DocCreationTraceStepResponse   `json:"steps"`
	Events       []DocCreationTraceEventResponse  `json:"events"`
	Edges        []DocCreationTraceEdgeResponse   `json:"edges"`
	EvidenceRefs json.RawMessage                  `json:"evidence_refs"`
}

type DocumentTemplateResponse struct {
	ID                 string  `json:"id"`
	Slug               string  `json:"slug"`
	Name               string  `json:"name"`
	Description        string  `json:"description,omitempty"`
	Category           string  `json:"category,omitempty"`
	Visibility         string  `json:"visibility"`
	OwnerID            *string `json:"owner_id,omitempty"`
	DefaultVersionID   *string `json:"default_version_id,omitempty"`
	PublishedVersionID *string `json:"published_version_id,omitempty"`
	Status             string  `json:"status"`
	CreatedAt          string  `json:"created_at"`
	UpdatedAt          string  `json:"updated_at"`
}

type TemplateVersionResponse struct {
	ID              string          `json:"id"`
	TemplateID      string          `json:"template_id"`
	TemplateSlug    string          `json:"template_slug"`
	TemplateName    string          `json:"template_name"`
	VersionNo       int             `json:"version_no"`
	BodyMarkdown    string          `json:"body_markdown"`
	VariablesSchema json.RawMessage `json:"variables_schema"`
	DiagramSlots    json.RawMessage `json:"diagram_slots"`
	SampleContext   json.RawMessage `json:"sample_context"`
	Status          string          `json:"status"`
	CreatedAt       string          `json:"created_at"`
	UpdatedAt       string          `json:"updated_at"`
}

type ListTemplatesResponse struct {
	Templates []TemplateVersionResponse `json:"templates"`
	Total     int64                     `json:"total"`
}

type CreateTemplateFromDraftResponse struct {
	Template        DocumentTemplateResponse `json:"template"`
	TemplateVersion TemplateVersionResponse  `json:"template_version"`
	Sanitized       bool                     `json:"sanitized"`
	RemovedMarkers  []string                 `json:"removed_markers"`
	DLPScanRun      *DLPScanRunResponse      `json:"dlp_scan_run,omitempty"`
	DLPFindings     []DLPFindingResponse     `json:"dlp_findings,omitempty"`
}

type DistillParadigmVersionResponse struct {
	ID              string          `json:"id"`
	TemplateID      string          `json:"template_id"`
	VersionNo       int             `json:"version_no"`
	BodyMarkdown    string          `json:"body_markdown"`
	SchemaVersion   int             `json:"schema_version"`
	ParadigmJSON    json.RawMessage `json:"paradigm_json"`
	VariablesSchema json.RawMessage `json:"variables_schema"`
	DiagramSlots    json.RawMessage `json:"diagram_slots"`
	SampleContext   json.RawMessage `json:"sample_context"`
	Status          string          `json:"status"`
	CreatedAt       string          `json:"created_at"`
	UpdatedAt       string          `json:"updated_at"`
}

type DistillParadigmResponse struct {
	TemplateID        string                         `json:"template_id"`
	VersionID         string                         `json:"version_id"`
	VersionNo         int                            `json:"version_no"`
	CreatedTemplate   bool                           `json:"created_template"`
	Template          DocumentTemplateResponse       `json:"template"`
	TemplateVersion   DistillParadigmVersionResponse `json:"template_version"`
	Paradigm          paradigm.ParadigmDoc           `json:"paradigm"`
	CandidateMarkdown string                         `json:"candidate_markdown"`
	Notice            string                         `json:"notice"`
}

type ParadigmTurnSelectedSourceResponse struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Reason string `json:"reason"`
}

type ParadigmTurnResponse struct {
	AssistantText     string                               `json:"assistant_text"`
	CandidateMarkdown string                               `json:"candidate_markdown"`
	CandidateParadigm *paradigm.ParadigmDoc                `json:"candidate_paradigm,omitempty"`
	SelectedSources   []ParadigmTurnSelectedSourceResponse `json:"selected_sources,omitempty"`
}

type ParadigmVersionResponse struct {
	ID            string               `json:"id"`
	TemplateID    string               `json:"template_id"`
	VersionNo     int                  `json:"version_no"`
	BodyMarkdown  string               `json:"body_markdown"`
	SchemaVersion int                  `json:"schema_version"`
	Paradigm      paradigm.ParadigmDoc `json:"paradigm"`
	Status        string               `json:"status"`
	CreatedBy     *string              `json:"created_by,omitempty"`
	CreatedAt     string               `json:"created_at"`
	UpdatedAt     string               `json:"updated_at"`
}

type ParadigmListItemResponse struct {
	ID                  string                   `json:"id"`
	Slug                string                   `json:"slug"`
	Name                string                   `json:"name"`
	Description         string                   `json:"description,omitempty"`
	Category            string                   `json:"category,omitempty"`
	Visibility          string                   `json:"visibility"`
	OwnerID             *string                  `json:"owner_id,omitempty"`
	DefaultVersionID    *string                  `json:"default_version_id,omitempty"`
	PublishedVersionID  *string                  `json:"published_version_id,omitempty"`
	Status              string                   `json:"status"`
	DefaultVersion      *ParadigmVersionResponse `json:"default_version,omitempty"`
	VersionsCount       int64                    `json:"versions_count"`
	BoundDocumentsCount int64                    `json:"bound_documents_count"`
	CreatedAt           string                   `json:"created_at"`
	UpdatedAt           string                   `json:"updated_at"`
}

type ListParadigmsResponse struct {
	Paradigms []ParadigmListItemResponse `json:"paradigms"`
	Total     int64                      `json:"total"`
}

type ParadigmDetailResponse struct {
	Template DocumentTemplateResponse  `json:"template"`
	Versions []ParadigmVersionResponse `json:"versions"`
}

type BoundParadigmDocumentResponse struct {
	ID                     string `json:"id"`
	Title                  string `json:"title"`
	BoundTemplateVersionID string `json:"bound_template_version_id"`
	VersionNo              int    `json:"version_no"`
	IsOutdated             bool   `json:"is_outdated"`
}

type BoundParadigmDocumentsResponse struct {
	Documents []BoundParadigmDocumentResponse `json:"documents"`
	Total     int64                           `json:"total"`
}

type DLPScanRunResponse struct {
	ID            string          `json:"id"`
	DocumentID    *string         `json:"document_id,omitempty"`
	RevisionID    *string         `json:"revision_id,omitempty"`
	ProposalID    *string         `json:"proposal_id,omitempty"`
	PlanID        *string         `json:"plan_id,omitempty"`
	Scope         string          `json:"scope"`
	Mode          string          `json:"mode"`
	Status        string          `json:"status"`
	InputHash     string          `json:"input_hash"`
	RedactedHash  string          `json:"redacted_hash,omitempty"`
	FindingsCount int             `json:"findings_count"`
	HighCount     int             `json:"high_count"`
	MediumCount   int             `json:"medium_count"`
	LowCount      int             `json:"low_count"`
	PolicyJSON    json.RawMessage `json:"policy_json"`
	MetadataJSON  json.RawMessage `json:"metadata_json"`
	CreatedAt     string          `json:"created_at"`
}

type DLPFindingResponse struct {
	ID              string          `json:"id"`
	ScanRunID       string          `json:"scan_run_id"`
	FindingType     string          `json:"finding_type"`
	Detector        string          `json:"detector"`
	Severity        string          `json:"severity"`
	Label           string          `json:"label"`
	StartOffset     int             `json:"start_offset"`
	EndOffset       int             `json:"end_offset"`
	LineNumber      int             `json:"line_number"`
	Replacement     string          `json:"replacement"`
	RedactedPreview string          `json:"redacted_preview"`
	EvidenceHash    string          `json:"evidence_hash"`
	MetadataJSON    json.RawMessage `json:"metadata_json"`
	CreatedAt       string          `json:"created_at"`
}

type DLPDraftResponse struct {
	ScanRun          DLPScanRunResponse        `json:"scan_run"`
	Findings         []DLPFindingResponse      `json:"findings"`
	RedactedMarkdown string                    `json:"redacted_markdown"`
	Revision         *DocumentRevisionResponse `json:"revision,omitempty"`
}

type DocWebSearchRunResponse struct {
	ID             string          `json:"id"`
	PlanID         string          `json:"plan_id"`
	DLPScanRunID   *string         `json:"dlp_scan_run_id,omitempty"`
	Provider       string          `json:"provider"`
	Query          string          `json:"query"`
	RedactedQuery  string          `json:"redacted_query"`
	Status         string          `json:"status"`
	ResultsCount   int             `json:"results_count"`
	SnapshotsCount int             `json:"snapshots_count"`
	ErrorMessage   string          `json:"error_message,omitempty"`
	MetadataJSON   json.RawMessage `json:"metadata_json"`
	CreatedAt      string          `json:"created_at"`
	UpdatedAt      string          `json:"updated_at"`
}

type DocWebSnapshotResponse struct {
	ID            string          `json:"id"`
	PlanID        string          `json:"plan_id"`
	SearchRunID   *string         `json:"search_run_id,omitempty"`
	URL           string          `json:"url"`
	FinalURL      string          `json:"final_url,omitempty"`
	Title         string          `json:"title,omitempty"`
	Snippet       string          `json:"snippet,omitempty"`
	Status        string          `json:"status"`
	HTTPStatus    int             `json:"http_status"`
	ContentType   string          `json:"content_type,omitempty"`
	ContentSHA256 string          `json:"content_sha256,omitempty"`
	Excerpt       string          `json:"excerpt,omitempty"`
	SnapshotText  string          `json:"snapshot_text,omitempty"`
	ErrorMessage  string          `json:"error_message,omitempty"`
	FetchedAt     *string         `json:"fetched_at,omitempty"`
	MetadataJSON  json.RawMessage `json:"metadata_json"`
	CreatedAt     string          `json:"created_at"`
	UpdatedAt     string          `json:"updated_at"`
}

type WebSearchPlanResponse struct {
	Run       DocWebSearchRunResponse  `json:"run"`
	Snapshots []DocWebSnapshotResponse `json:"snapshots"`
}

type ProjectDiscoveryCandidateResponse struct {
	ProjectID   string   `json:"project_id"`
	Name        string   `json:"name"`
	Description string   `json:"description,omitempty"`
	Language    string   `json:"language,omitempty"`
	Visibility  string   `json:"visibility"`
	Confidence  float64  `json:"confidence"`
	Score       int      `json:"score"`
	Reason      string   `json:"reason"`
	Evidence    []string `json:"evidence"`
}

type DiscoverProjectsResponse struct {
	Plan       DocCreationPlanResponse             `json:"plan"`
	Candidates []ProjectDiscoveryCandidateResponse `json:"candidates"`
}

type templateVersionRecord struct {
	ID              uuid.UUID
	TemplateID      uuid.UUID
	TemplateSlug    string
	TemplateName    string
	VersionNo       int
	BodyMarkdown    string
	SchemaVersion   int
	ParadigmJSON    string
	VariablesSchema string
	DiagramSlots    string
	SampleContext   string
	Status          string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

func toDocumentResponse(doc *models.Document, revision *models.DocumentRevision) DocumentResponse {
	res := DocumentResponse{
		Document: toDocumentItemResponse(doc),
	}
	if revision != nil {
		rev := toRevisionResponse(revision)
		res.CurrentRevision = &rev
	}
	return res
}

func toDocumentItemResponse(doc *models.Document) DocumentItemResponse {
	hasUnpublishedChanges := doc.HasUnpublishedChanges
	if doc.PublishedRevisionID == nil {
		hasUnpublishedChanges = true
	}

	return DocumentItemResponse{
		ID:                    doc.ID.String(),
		CollectionID:          doc.CollectionID.String(),
		OwnerID:               doc.OwnerID.String(),
		Visibility:            doc.Visibility,
		ParentID:              uuidString(doc.ParentID),
		Title:                 doc.Title,
		Icon:                  doc.Icon,
		Tags:                  rawOrDefault(doc.Tags, "[]"),
		Content:               rawOrDefault(doc.Content, "{}"),
		Markdown:              doc.Markdown,
		Framework:             doc.Framework,
		Attachments:           rawOrDefault(doc.Attachments, "{}"),
		SortOrder:             doc.SortOrder,
		WordCount:             doc.WordCount,
		IsArchived:            doc.IsArchived,
		IsPinned:              doc.IsPinned,
		PublishedRevisionID:   uuidString(doc.PublishedRevisionID),
		HasUnpublishedChanges: hasUnpublishedChanges,
		CreatedBy:             doc.CreatedBy.String(),
		CreatedAt:             formatTime(doc.CreatedAt),
		UpdatedAt:             formatTime(doc.UpdatedAt),
		SourceSpaceItemID:     uuidString(doc.SourceSpaceItemID),
	}
}

func toRevisionResponse(r *models.DocumentRevision) DocumentRevisionResponse {
	if r == nil {
		return DocumentRevisionResponse{}
	}
	return DocumentRevisionResponse{
		ID:                        r.ID.String(),
		DocumentID:                r.DocumentID.String(),
		ParentRevisionID:          uuidString(r.ParentRevisionID),
		MarkdownSnapshot:          r.MarkdownSnapshot,
		ContentSnapshot:           rawOrDefault(r.ContentSnapshot, "{}"),
		PatchJSON:                 rawOrDefault(r.PatchJSON, "{}"),
		SessionID:                 uuidString(r.SessionID),
		ProposalID:                uuidString(r.ProposalID),
		DocumentTemplateVersionID: uuidString(r.DocumentTemplateVersionID),
		SourceProjectIDs:          rawOrDefault(r.SourceProjectIDs, "[]"),
		DiagramUsages:             rawOrDefault(r.DiagramUsages, "[]"),
		ChangeKind:                r.ChangeKind,
		ApplyMode:                 r.ApplyMode,
		Summary:                   r.Summary,
		CreatedBy:                 r.CreatedBy.String(),
		CreatedAt:                 formatTime(r.CreatedAt),
	}
}

func toPublishedSpaceItemResponse(item *models.ProjectSpaceItem) PublishedSpaceItemResponse {
	metadata := json.RawMessage(item.Metadata)
	if len(metadata) == 0 {
		metadata = json.RawMessage("{}")
	}

	return PublishedSpaceItemResponse{
		ID:                item.ID.String(),
		ProjectID:         item.ProjectID.String(),
		ParentID:          uuidString(item.ParentID),
		Path:              item.Path,
		Name:              item.Name,
		ItemType:          item.ItemType,
		FileKind:          item.FileKind,
		MimeType:          item.MimeType,
		Extension:         item.Extension,
		StorageBackend:    item.StorageBackend,
		CurrentRevisionID: uuidString(item.CurrentRevisionID),
		SourceKind:        item.SourceKind,
		SourceSessionID:   uuidString(item.SourceSessionID),
		SourceJobID:       uuidString(item.SourceJobID),
		SourceCommitHash:  item.SourceCommitHash,
		ProfileRole:       item.ProfileRole,
		ProfileGroupID:    uuidString(item.ProfileGroupID),
		Locale:            item.Locale,
		Visibility:        item.Visibility,
		Metadata:          metadata,
		CreatedAt:         formatTime(item.CreatedAt),
		UpdatedAt:         formatTime(item.UpdatedAt),
	}
}

func toPublishedSpaceRevisionResponse(rev *models.ProjectSpaceRevision) PublishedSpaceRevisionResponse {
	contentMeta := json.RawMessage(rev.ContentMeta)
	if len(contentMeta) == 0 {
		contentMeta = json.RawMessage("{}")
	}

	return PublishedSpaceRevisionResponse{
		ID:             rev.ID.String(),
		ItemID:         rev.ItemID.String(),
		ProjectID:      rev.ProjectID.String(),
		VersionNo:      rev.VersionNo,
		ContentMeta:    contentMeta,
		SizeBytes:      rev.SizeBytes,
		ChecksumSHA256: rev.ChecksumSHA256,
		Encoding:       rev.Encoding,
		ChangeSummary:  rev.ChangeSummary,
		CreatedBy:      rev.CreatedBy.String(),
		CreatedAt:      formatTime(rev.CreatedAt),
	}
}

func toDiagramAssetResponse(d *models.DiagramSet) DiagramAssetResponse {
	tags := make([]DiagramAssetTagResponse, 0, len(d.Tags))
	for _, tag := range d.Tags {
		tags = append(tags, DiagramAssetTagResponse{
			Namespace: string(tag.Namespace),
			Tag:       tag.Tag,
			Weight:    tag.Weight,
			Locked:    tag.Locked,
		})
	}

	thumbnailURL := ""
	if d.ThumbnailStatus == models.ThumbnailReady && d.Thumbnail != "" {
		thumbnailURL = fmt.Sprintf("/diagrams/%s/thumbnail?v=%d", d.ID.String(), d.UpdatedAt.Unix())
	}

	var publishedVersionID *string
	if d.PublishedVersionID != nil {
		value := d.PublishedVersionID.String()
		publishedVersionID = &value
	}
	var forkedFromID *string
	if d.ForkedFromID != nil {
		value := d.ForkedFromID.String()
		forkedFromID = &value
	}

	return DiagramAssetResponse{
		ID:                    d.ID.String(),
		Name:                  d.Name,
		Engine:                d.Engine,
		Source:                d.Source,
		Description:           d.Description,
		Thumbnail:             thumbnailURL,
		ThumbnailStatus:       string(d.ThumbnailStatus),
		Author:                d.Author,
		SourceKind:            string(d.SourceKind),
		Visibility:            string(d.Visibility),
		LatestVersionNo:       d.LatestVersionNo,
		PublishedVersionID:    publishedVersionID,
		HasUnpublishedChanges: d.HasUnpublishedChanges,
		ForkedFromID:          forkedFromID,
		Tags:                  tags,
		CreatedAt:             formatTime(d.CreatedAt),
		UpdatedAt:             formatTime(d.UpdatedAt),
	}
}

func toDiagramAssetVersionResponse(v models.DiagramSetVersion) DiagramAssetVersionResponse {
	resp := DiagramAssetVersionResponse{
		ID:                v.ID.String(),
		DiagramSetID:      v.DiagramSetID.String(),
		VersionNo:         v.VersionNo,
		Title:             v.Title,
		SystemPrompt:      v.SystemPrompt,
		InstructionPrompt: v.InstructionPrompt,
		ContentSchema:     rawOrDefault(v.ContentSchema, "{}"),
		TemplateBody:      v.TemplateBody,
		ThemeConfig:       rawOrDefault(v.ThemeConfig, "{}"),
		ValidationRules:   rawOrDefault(v.ValidationRules, "{}"),
		IsDefault:         v.IsDefault,
		CreatedAt:         formatTime(v.CreatedAt),
	}
	if v.ContentJSON != nil {
		resp.ContentJSON = json.RawMessage(*v.ContentJSON)
	}
	if v.CreatedBy != nil {
		value := v.CreatedBy.String()
		resp.CreatedBy = &value
	}
	return resp
}

func toProposalResponse(p *models.DocumentChangeProposal) DocumentChangeProposalResponse {
	if p == nil {
		return DocumentChangeProposalResponse{}
	}
	return DocumentChangeProposalResponse{
		ID:                p.ID.String(),
		DocumentID:        p.DocumentID.String(),
		BaseRevisionID:    uuidString(p.BaseRevisionID),
		SessionID:         uuidString(p.SessionID),
		PlanID:            uuidString(p.PlanID),
		Status:            p.Status,
		OperationType:     p.OperationType,
		PatchJSON:         rawOrDefault(p.PatchJSON, "{}"),
		PreviewMarkdown:   p.PreviewMarkdown,
		Summary:           p.Summary,
		EvidenceRefs:      rawOrDefault(p.EvidenceRefs, "[]"),
		CreatedBy:         p.CreatedBy.String(),
		AppliedRevisionID: uuidString(p.AppliedRevisionID),
		CreatedAt:         formatTime(p.CreatedAt),
		UpdatedAt:         formatTime(p.UpdatedAt),
	}
}

func toPlanResponse(p *models.DocCreationPlan) DocCreationPlanResponse {
	if p == nil {
		return DocCreationPlanResponse{}
	}
	return DocCreationPlanResponse{
		ID:                        p.ID.String(),
		UserID:                    p.UserID.String(),
		TargetDocumentID:          uuidString(p.TargetDocumentID),
		Status:                    p.Status,
		Goal:                      p.Goal,
		OutputLanguage:            p.OutputLanguage,
		SourceProjectIDs:          rawOrDefault(p.SourceProjectIDs, "[]"),
		DocumentTemplateVersionID: uuidString(p.DocumentTemplateVersionID),
		ApplyMode:                 p.ApplyMode,
		WebPolicy:                 p.WebPolicy,
		OperationIntent:           p.OperationIntent,
		PlanJSON:                  rawOrDefault(p.PlanJSON, "{}"),
		CreatedAt:                 formatTime(p.CreatedAt),
		UpdatedAt:                 formatTime(p.UpdatedAt),
	}
}

func toPresetResponse(p *models.DocCreationPreset) DocCreationPresetResponse {
	if p == nil {
		return DocCreationPresetResponse{}
	}
	return DocCreationPresetResponse{
		ID:                        p.ID.String(),
		UserID:                    p.UserID.String(),
		Name:                      p.Name,
		Description:               p.Description,
		Goal:                      p.Goal,
		OutputLanguage:            p.OutputLanguage,
		SourceProjectIDs:          rawOrDefault(p.SourceProjectIDs, "[]"),
		DocumentTemplateVersionID: uuidString(p.DocumentTemplateVersionID),
		ApplyMode:                 p.ApplyMode,
		WebPolicy:                 p.WebPolicy,
		OperationIntent:           p.OperationIntent,
		PlanJSON:                  rawOrDefault(p.PlanJSON, "{}"),
		Tags:                      rawOrDefault(p.Tags, "[]"),
		LastUsedAt:                timeString(p.LastUsedAt),
		CreatedAt:                 formatTime(p.CreatedAt),
		UpdatedAt:                 formatTime(p.UpdatedAt),
	}
}

func toCollaboratorResponse(c *models.DocumentCollaborator) DocumentCollaboratorResponse {
	if c == nil {
		return DocumentCollaboratorResponse{}
	}
	return DocumentCollaboratorResponse{
		ID:         c.ID.String(),
		DocumentID: c.DocumentID.String(),
		UserID:     c.UserID.String(),
		Role:       c.Role,
		CreatedAt:  formatTime(c.CreatedAt),
		UpdatedAt:  formatTime(c.UpdatedAt),
	}
}

func toCommentResponse(c *models.DocumentComment) DocumentCommentResponse {
	if c == nil {
		return DocumentCommentResponse{}
	}
	return DocumentCommentResponse{
		ID:              c.ID.String(),
		ThreadID:        c.ThreadID.String(),
		DocumentID:      c.DocumentID.String(),
		ParentCommentID: uuidString(c.ParentCommentID),
		Body:            c.Body,
		CreatedBy:       c.CreatedBy.String(),
		CreatedAt:       formatTime(c.CreatedAt),
		UpdatedAt:       formatTime(c.UpdatedAt),
	}
}

func toCommentThreadResponse(t *models.DocumentCommentThread, comments []models.DocumentComment) DocumentCommentThreadResponse {
	if t == nil {
		return DocumentCommentThreadResponse{}
	}
	commentResponses := make([]DocumentCommentResponse, len(comments))
	for i := range comments {
		commentResponses[i] = toCommentResponse(&comments[i])
	}
	return DocumentCommentThreadResponse{
		ID:         t.ID.String(),
		DocumentID: t.DocumentID.String(),
		RevisionID: uuidString(t.RevisionID),
		AnchorType: t.AnchorType,
		AnchorJSON: rawOrDefault(t.AnchorJSON, "{}"),
		Status:     t.Status,
		CreatedBy:  t.CreatedBy.String(),
		ResolvedBy: uuidString(t.ResolvedBy),
		ResolvedAt: timeString(t.ResolvedAt),
		CreatedAt:  formatTime(t.CreatedAt),
		UpdatedAt:  formatTime(t.UpdatedAt),
		Comments:   commentResponses,
	}
}

func toTraceSessionResponse(s *models.AgentSession) *DocCreationTraceSessionResponse {
	if s == nil {
		return nil
	}
	return &DocCreationTraceSessionResponse{
		ID:             s.ID.String(),
		Status:         string(s.Status),
		Strategy:       s.Strategy,
		SkillID:        uuidString(s.SkillID),
		OutputLanguage: s.OutputLanguage,
		StepCount:      s.StepCount,
		Result:         s.Result,
		ErrorMessage:   s.ErrorMsg,
		CreatedAt:      formatTime(s.CreatedAt),
		CompletedAt:    timeString(s.CompletedAt),
	}
}

func toTraceStepResponse(s *models.AgentStep) DocCreationTraceStepResponse {
	if s == nil {
		return DocCreationTraceStepResponse{}
	}
	return DocCreationTraceStepResponse{
		StepNumber:       s.StepNumber,
		StepType:         s.StepType,
		ToolName:         s.ToolName,
		ToolInput:        s.ToolInput,
		ToolOutput:       s.ToolOutput,
		Reasoning:        s.Reasoning,
		DurationMs:       s.DurationMs,
		Status:           s.Status,
		PromptTokens:     s.PromptTokens,
		CompletionTokens: s.CompletionTokens,
		CreatedAt:        formatTime(s.CreatedAt),
	}
}

func toTraceEventResponse(e *models.AgentTraceEvent) DocCreationTraceEventResponse {
	if e == nil {
		return DocCreationTraceEventResponse{}
	}
	return DocCreationTraceEventResponse{
		ID:           e.ID.String(),
		SessionID:    uuidString(e.SessionID),
		ProposalID:   uuidString(e.ProposalID),
		DocumentID:   uuidString(e.DocumentID),
		PlanID:       uuidString(e.PlanID),
		SequenceNo:   e.SequenceNo,
		EventType:    e.EventType,
		Namespace:    e.Namespace,
		Name:         e.Name,
		Status:       e.Status,
		ToolName:     e.ToolName,
		InputJSON:    rawOrDefault(e.InputJSON, "{}"),
		OutputJSON:   rawOrDefault(e.OutputJSON, "{}"),
		EvidenceRefs: rawOrDefault(e.EvidenceRefs, "[]"),
		MetadataJSON: rawOrDefault(e.MetadataJSON, "{}"),
		StartedAt:    timeString(e.StartedAt),
		CompletedAt:  timeString(e.CompletedAt),
		DurationMs:   e.DurationMs,
		CreatedAt:    formatTime(e.CreatedAt),
	}
}

func toTraceEdgeResponse(e *models.AgentTraceEdge) DocCreationTraceEdgeResponse {
	if e == nil {
		return DocCreationTraceEdgeResponse{}
	}
	return DocCreationTraceEdgeResponse{
		ID:            e.ID.String(),
		SessionID:     uuidString(e.SessionID),
		ProposalID:    uuidString(e.ProposalID),
		SourceEventID: e.SourceEventID.String(),
		TargetEventID: e.TargetEventID.String(),
		EdgeType:      e.EdgeType,
		MetadataJSON:  rawOrDefault(e.MetadataJSON, "{}"),
		CreatedAt:     formatTime(e.CreatedAt),
	}
}

func toDLPScanRunResponse(r *models.DLPScanRun) *DLPScanRunResponse {
	if r == nil {
		return nil
	}
	return &DLPScanRunResponse{
		ID:            r.ID.String(),
		DocumentID:    uuidString(r.DocumentID),
		RevisionID:    uuidString(r.RevisionID),
		ProposalID:    uuidString(r.ProposalID),
		PlanID:        uuidString(r.PlanID),
		Scope:         r.Scope,
		Mode:          r.Mode,
		Status:        r.Status,
		InputHash:     r.InputHash,
		RedactedHash:  r.RedactedHash,
		FindingsCount: r.FindingsCount,
		HighCount:     r.HighCount,
		MediumCount:   r.MediumCount,
		LowCount:      r.LowCount,
		PolicyJSON:    rawOrDefault(r.PolicyJSON, "{}"),
		MetadataJSON:  rawOrDefault(r.MetadataJSON, "{}"),
		CreatedAt:     formatTime(r.CreatedAt),
	}
}

func toDLPFindingResponse(f *models.DLPFinding) DLPFindingResponse {
	if f == nil {
		return DLPFindingResponse{}
	}
	return DLPFindingResponse{
		ID:              f.ID.String(),
		ScanRunID:       f.ScanRunID.String(),
		FindingType:     f.FindingType,
		Detector:        f.Detector,
		Severity:        f.Severity,
		Label:           f.Label,
		StartOffset:     f.StartOffset,
		EndOffset:       f.EndOffset,
		LineNumber:      f.LineNumber,
		Replacement:     f.Replacement,
		RedactedPreview: f.RedactedPreview,
		EvidenceHash:    f.EvidenceHash,
		MetadataJSON:    rawOrDefault(f.MetadataJSON, "{}"),
		CreatedAt:       formatTime(f.CreatedAt),
	}
}

func toDLPFindingResponses(findings []models.DLPFinding) []DLPFindingResponse {
	responses := make([]DLPFindingResponse, len(findings))
	for i := range findings {
		responses[i] = toDLPFindingResponse(&findings[i])
	}
	return responses
}

func toDocWebSearchRunResponse(r *models.DocWebSearchRun) DocWebSearchRunResponse {
	if r == nil {
		return DocWebSearchRunResponse{}
	}
	return DocWebSearchRunResponse{
		ID:             r.ID.String(),
		PlanID:         r.PlanID.String(),
		DLPScanRunID:   uuidString(r.DLPScanRunID),
		Provider:       r.Provider,
		Query:          r.Query,
		RedactedQuery:  r.RedactedQuery,
		Status:         r.Status,
		ResultsCount:   r.ResultsCount,
		SnapshotsCount: r.SnapshotsCount,
		ErrorMessage:   r.ErrorMessage,
		MetadataJSON:   rawOrDefault(r.MetadataJSON, "{}"),
		CreatedAt:      formatTime(r.CreatedAt),
		UpdatedAt:      formatTime(r.UpdatedAt),
	}
}

func toDocWebSnapshotResponse(s *models.DocWebSnapshot) DocWebSnapshotResponse {
	if s == nil {
		return DocWebSnapshotResponse{}
	}
	return DocWebSnapshotResponse{
		ID:            s.ID.String(),
		PlanID:        s.PlanID.String(),
		SearchRunID:   uuidString(s.SearchRunID),
		URL:           s.URL,
		FinalURL:      s.FinalURL,
		Title:         s.Title,
		Snippet:       s.Snippet,
		Status:        s.Status,
		HTTPStatus:    s.HTTPStatus,
		ContentType:   s.ContentType,
		ContentSHA256: s.ContentSHA256,
		Excerpt:       s.Excerpt,
		SnapshotText:  s.SnapshotText,
		ErrorMessage:  s.ErrorMessage,
		FetchedAt:     timeString(s.FetchedAt),
		MetadataJSON:  rawOrDefault(s.MetadataJSON, "{}"),
		CreatedAt:     formatTime(s.CreatedAt),
		UpdatedAt:     formatTime(s.UpdatedAt),
	}
}

func toDocWebSnapshotResponses(snapshots []models.DocWebSnapshot) []DocWebSnapshotResponse {
	responses := make([]DocWebSnapshotResponse, len(snapshots))
	for i := range snapshots {
		responses[i] = toDocWebSnapshotResponse(&snapshots[i])
	}
	return responses
}

func toDocumentTemplateResponse(t *models.DocumentTemplate) DocumentTemplateResponse {
	if t == nil {
		return DocumentTemplateResponse{}
	}
	return DocumentTemplateResponse{
		ID:                 t.ID.String(),
		Slug:               t.Slug,
		Name:               t.Name,
		Description:        t.Description,
		Category:           t.Category,
		Visibility:         t.Visibility,
		OwnerID:            uuidString(&t.OwnerID),
		DefaultVersionID:   uuidString(t.DefaultVersionID),
		PublishedVersionID: uuidString(t.PublishedVersionID),
		Status:             t.Status,
		CreatedAt:          formatTime(t.CreatedAt),
		UpdatedAt:          formatTime(t.UpdatedAt),
	}
}

func toTemplateVersionResponse(t templateVersionRecord) TemplateVersionResponse {
	return TemplateVersionResponse{
		ID:              t.ID.String(),
		TemplateID:      t.TemplateID.String(),
		TemplateSlug:    t.TemplateSlug,
		TemplateName:    t.TemplateName,
		VersionNo:       t.VersionNo,
		BodyMarkdown:    t.BodyMarkdown,
		VariablesSchema: rawOrDefault(t.VariablesSchema, "{}"),
		DiagramSlots:    rawOrDefault(t.DiagramSlots, "[]"),
		SampleContext:   rawOrDefault(t.SampleContext, "{}"),
		Status:          t.Status,
		CreatedAt:       formatTime(t.CreatedAt),
		UpdatedAt:       formatTime(t.UpdatedAt),
	}
}

func toDistillParadigmResponse(result *DistillParadigmResult) DistillParadigmResponse {
	return DistillParadigmResponse{
		TemplateID:      result.Template.ID.String(),
		VersionID:       result.Version.ID.String(),
		VersionNo:       result.Version.VersionNo,
		CreatedTemplate: result.CreatedTemplate,
		Template:        toDocumentTemplateResponse(&result.Template),
		TemplateVersion: DistillParadigmVersionResponse{
			ID:              result.Version.ID.String(),
			TemplateID:      result.Version.TemplateID.String(),
			VersionNo:       result.Version.VersionNo,
			BodyMarkdown:    result.Version.BodyMarkdown,
			SchemaVersion:   result.Version.SchemaVersion,
			ParadigmJSON:    rawOrDefault(result.Version.ParadigmJSON, "{}"),
			VariablesSchema: rawOrDefault(result.Version.VariablesSchema, "{}"),
			DiagramSlots:    rawOrDefault(result.Version.DiagramSlots, "[]"),
			SampleContext:   rawOrDefault(result.Version.SampleContext, "{}"),
			Status:          result.Version.Status,
			CreatedAt:       formatTime(result.Version.CreatedAt),
			UpdatedAt:       formatTime(result.Version.UpdatedAt),
		},
		Paradigm:          result.Paradigm,
		CandidateMarkdown: result.CandidateMarkdown,
		Notice:            result.Notice,
	}
}

func rawOrDefault(value, fallback string) json.RawMessage {
	if value == "" {
		value = fallback
	}
	return json.RawMessage(value)
}

func uuidString(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}

func formatTime(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format("2006-01-02T15:04:05Z")
}

func timeString(t *time.Time) *string {
	if t == nil || t.IsZero() {
		return nil
	}
	value := formatTime(*t)
	return &value
}
