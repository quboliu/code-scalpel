package models

import (
	"time"

	"github.com/google/uuid"
)

const (
	// 可见性二元收敛：平台内置 = public + 平台账户持有，
	// 不再用 magic "system" 值；旧 "project" 档端到端零消费已废弃。
	DocumentTemplateVisibilityPublic  = "public"
	DocumentTemplateVisibilityPrivate = "private"

	DocumentTemplateStatusActive   = "active"
	DocumentTemplateStatusDraft    = "draft"
	DocumentTemplateStatusArchived = "archived"

	DocumentRevisionChangeInitial         = "initial"
	DocumentRevisionChangeManual          = "manual"
	DocumentRevisionChangeAgentSuggestion = "agent_suggestion"
	DocumentRevisionChangeAgentAutoApply  = "agent_auto_apply"
	DocumentRevisionChangeRestore         = "restore"

	DocumentApplyModeConfirm = "confirm"
	DocumentApplyModeAuto    = "auto"

	DocumentProposalStatusPending    = "pending"
	DocumentProposalStatusApplied    = "applied"
	DocumentProposalStatusRejected   = "rejected"
	DocumentProposalStatusConflicted = "conflicted"

	DocumentProposalOpReplaceDocument = "replace_document"
	DocumentProposalOpAppendSection   = "append_section"
	DocumentProposalOpReplaceSection  = "replace_section"
	DocumentProposalOpReplaceRange    = "replace_range"

	DocCreationPlanStatusDraft     = "draft"
	DocCreationPlanStatusConfirmed = "confirmed"
	DocCreationPlanStatusExecuted  = "executed"
	DocCreationPlanStatusCancelled = "canceled"

	DocCreationWebPolicyOff  = "off"
	DocCreationWebPolicyAsk  = "ask"
	DocCreationWebPolicyAuto = "auto"

	DocumentCollaboratorViewer    = "viewer"
	DocumentCollaboratorCommenter = "commenter"
	DocumentCollaboratorEditor    = "editor"
	DocumentCollaboratorOwner     = "owner"
)

// DocumentTemplate is a reusable, versioned Markdown template for Doc Creation.
type DocumentTemplate struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Slug        string    `gorm:"size:160;not null;uniqueIndex" json:"slug"`
	Name        string    `gorm:"size:255;not null" json:"name"`
	Description string    `gorm:"type:text" json:"description,omitempty"`
	Category    string    `gorm:"size:64;index" json:"category,omitempty"`
	Tags        string    `gorm:"type:jsonb;not null;default:'[]'" json:"tags"`
	Visibility  string    `gorm:"size:32;not null;default:'public';index" json:"visibility"`
	OwnerID     uuid.UUID `gorm:"type:uuid;index" json:"owner_id"` // ADR 0019 S1：NOT NULL 收敛，builtin=平台账户持有

	ScopeProjectID *uuid.UUID `gorm:"type:uuid;index" json:"scope_project_id,omitempty"`
	// DefaultVersionID points to the editable default draft frame.
	DefaultVersionID *uuid.UUID `gorm:"type:uuid" json:"default_version_id,omitempty"`
	// PublishedVersionID points to the frozen public frame. NULL means unpublished.
	PublishedVersionID *uuid.UUID `gorm:"type:uuid;index:idx_document_templates_published_version" json:"published_version_id,omitempty"`
	ForkedFromID       *uuid.UUID `gorm:"type:uuid;index" json:"forked_from_id,omitempty"`
	Status             string     `gorm:"size:32;not null;default:'active';index" json:"status"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`
}

func (DocumentTemplate) TableName() string { return "document_templates" }

// DocumentTemplateVersion stores immutable-ish version content for a template.
type DocumentTemplateVersion struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	TemplateID   uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_doc_template_versions_template_version,priority:1" json:"template_id"`
	VersionNo    int       `gorm:"not null;uniqueIndex:idx_doc_template_versions_template_version,priority:2" json:"version_no"`
	BodyMarkdown string    `gorm:"type:text;not null" json:"body_markdown"`
	// SchemaVersion 是 paradigm_json 的存储协议版本，不等于 VersionNo（内容版本）；
	// 0 是旧 markdown 模板的兼容哨兵，后续读取层会据此归一化。
	SchemaVersion int `gorm:"not null;default:0" json:"schema_version"`
	// ParadigmJSON 先存写作范式原始 JSON；typed struct 与校验留给后续切片。
	ParadigmJSON    string     `gorm:"type:jsonb;not null;default:'{}'" json:"paradigm_json"`
	VariablesSchema string     `gorm:"type:jsonb;not null;default:'{}'" json:"variables_schema"`
	DiagramSlots    string     `gorm:"type:jsonb;not null;default:'[]'" json:"diagram_slots"`
	SampleContext   string     `gorm:"type:jsonb;not null;default:'{}'" json:"sample_context"`
	Status          string     `gorm:"size:32;not null;default:'active';index" json:"status"`
	CreatedBy       *uuid.UUID `gorm:"type:uuid;index" json:"created_by,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

func (DocumentTemplateVersion) TableName() string { return "document_template_versions" }

// DocumentRevision stores a checkpoint/snapshot of a document body.
type DocumentRevision struct {
	ID                        uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	DocumentID                uuid.UUID  `gorm:"type:uuid;not null;index" json:"document_id"`
	ParentRevisionID          *uuid.UUID `gorm:"type:uuid;index" json:"parent_revision_id,omitempty"`
	MarkdownSnapshot          string     `gorm:"type:text" json:"markdown_snapshot"`
	ContentSnapshot           string     `gorm:"type:jsonb;not null;default:'{}'" json:"content_snapshot"`
	PatchJSON                 string     `gorm:"type:jsonb;not null;default:'{}'" json:"patch_json"`
	SessionID                 *uuid.UUID `gorm:"type:uuid;index" json:"session_id,omitempty"`
	ProposalID                *uuid.UUID `gorm:"type:uuid;index" json:"proposal_id,omitempty"`
	DocumentTemplateVersionID *uuid.UUID `gorm:"type:uuid;index" json:"document_template_version_id,omitempty"`
	SourceProjectIDs          string     `gorm:"type:jsonb;not null;default:'[]'" json:"source_project_ids"`
	DiagramUsages             string     `gorm:"type:jsonb;not null;default:'[]'" json:"diagram_usages"`
	ChangeKind                string     `gorm:"size:64;not null;default:'manual';index" json:"change_kind"`
	ApplyMode                 string     `gorm:"size:32;not null;default:'confirm';index" json:"apply_mode"`
	Summary                   string     `gorm:"type:text" json:"summary,omitempty"`
	CreatedBy                 uuid.UUID  `gorm:"type:uuid;not null;index" json:"created_by"`
	CreatedAt                 time.Time  `json:"created_at"`
}

func (DocumentRevision) TableName() string { return "document_revisions" }

// DocumentChangeProposal is an agent/edit suggestion that can be accepted or rejected.
type DocumentChangeProposal struct {
	ID                uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	DocumentID        uuid.UUID  `gorm:"type:uuid;not null;index" json:"document_id"`
	BaseRevisionID    *uuid.UUID `gorm:"type:uuid;index" json:"base_revision_id,omitempty"`
	SessionID         *uuid.UUID `gorm:"type:uuid;index" json:"session_id,omitempty"`
	PlanID            *uuid.UUID `gorm:"type:uuid;index" json:"plan_id,omitempty"`
	Status            string     `gorm:"size:32;not null;default:'pending';index" json:"status"`
	OperationType     string     `gorm:"size:64;not null;index" json:"operation_type"`
	PatchJSON         string     `gorm:"type:jsonb;not null;default:'{}'" json:"patch_json"`
	PreviewMarkdown   string     `gorm:"type:text" json:"preview_markdown"`
	Summary           string     `gorm:"type:text" json:"summary,omitempty"`
	EvidenceRefs      string     `gorm:"type:jsonb;not null;default:'[]'" json:"evidence_refs"`
	CreatedBy         uuid.UUID  `gorm:"type:uuid;not null;index" json:"created_by"`
	AppliedRevisionID *uuid.UUID `gorm:"type:uuid" json:"applied_revision_id,omitempty"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

func (DocumentChangeProposal) TableName() string { return "document_change_proposals" }

// DocumentCollaborator is reserved for document-level sharing.
type DocumentCollaborator struct {
	ID         uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	DocumentID uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_document_collaborators_doc_user,priority:1" json:"document_id"`
	UserID     uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_document_collaborators_doc_user,priority:2;index" json:"user_id"`
	Role       string    `gorm:"size:32;not null;default:'viewer';index" json:"role"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

func (DocumentCollaborator) TableName() string { return "document_collaborators" }

// DocCreationPlan stores the confirmed/editable plan used to generate proposals.
type DocCreationPlan struct {
	ID                        uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID                    uuid.UUID  `gorm:"type:uuid;not null;index" json:"user_id"`
	TargetDocumentID          *uuid.UUID `gorm:"type:uuid;index" json:"target_document_id,omitempty"`
	Status                    string     `gorm:"size:32;not null;default:'draft';index" json:"status"`
	Goal                      string     `gorm:"type:text;not null" json:"goal"`
	OutputLanguage            string     `gorm:"size:16;not null;default:'zh'" json:"output_language"`
	SourceProjectIDs          string     `gorm:"type:jsonb;not null;default:'[]'" json:"source_project_ids"`
	DocumentTemplateVersionID *uuid.UUID `gorm:"type:uuid;index" json:"document_template_version_id,omitempty"`
	ApplyMode                 string     `gorm:"size:32;not null;default:'confirm';index" json:"apply_mode"`
	WebPolicy                 string     `gorm:"size:32;not null;default:'off';index" json:"web_policy"`
	OperationIntent           string     `gorm:"size:64;not null;default:'create';index" json:"operation_intent"`
	PlanJSON                  string     `gorm:"type:jsonb;not null;default:'{}'" json:"plan_json"`
	CreatedAt                 time.Time  `json:"created_at"`
	UpdatedAt                 time.Time  `json:"updated_at"`
}

func (DocCreationPlan) TableName() string { return "doc_creation_plans" }

// DocCreationPreset stores a reusable Workbench Doc creation plan blueprint.
type DocCreationPreset struct {
	ID                        uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID                    uuid.UUID  `gorm:"type:uuid;not null;uniqueIndex:idx_doc_creation_presets_user_name,priority:1;index" json:"user_id"`
	Name                      string     `gorm:"size:255;not null;uniqueIndex:idx_doc_creation_presets_user_name,priority:2" json:"name"`
	Description               string     `gorm:"type:text" json:"description,omitempty"`
	Goal                      string     `gorm:"type:text;not null" json:"goal"`
	OutputLanguage            string     `gorm:"size:16;not null;default:'zh'" json:"output_language"`
	SourceProjectIDs          string     `gorm:"type:jsonb;not null;default:'[]'" json:"source_project_ids"`
	DocumentTemplateVersionID *uuid.UUID `gorm:"type:uuid;index" json:"document_template_version_id,omitempty"`
	ApplyMode                 string     `gorm:"size:32;not null;default:'confirm';index" json:"apply_mode"`
	WebPolicy                 string     `gorm:"size:32;not null;default:'off';index" json:"web_policy"`
	OperationIntent           string     `gorm:"size:64;not null;default:'create';index" json:"operation_intent"`
	PlanJSON                  string     `gorm:"type:jsonb;not null;default:'{}'" json:"plan_json"`
	Tags                      string     `gorm:"type:jsonb;not null;default:'[]'" json:"tags"`
	LastUsedAt                *time.Time `gorm:"index" json:"last_used_at,omitempty"`
	CreatedAt                 time.Time  `json:"created_at"`
	UpdatedAt                 time.Time  `json:"updated_at"`
}

func (DocCreationPreset) TableName() string { return "doc_creation_presets" }
