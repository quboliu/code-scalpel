package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/pkg/paradigm"
)

type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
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
