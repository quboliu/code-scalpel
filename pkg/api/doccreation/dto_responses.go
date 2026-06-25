package doccreation

import "encoding/json"

type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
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
