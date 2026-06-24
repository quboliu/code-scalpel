package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

var (
	ErrDocumentNotFound               = errors.New("doc creation document not found")
	ErrForbidden                      = errors.New("doc creation forbidden")
	ErrPlanNotFound                   = errors.New("doc creation plan not found")
	ErrPresetNotFound                 = errors.New("doc creation preset not found")
	ErrProposalNotFound               = errors.New("doc creation proposal not found")
	ErrRevisionNotFound               = errors.New("doc creation revision not found")
	ErrTemplateNotFound               = errors.New("document template version not found")
	ErrDocumentTemplateNotFound       = errors.New("document template not found")
	ErrDocumentTemplatePublishMissing = errors.New("document template has no version to publish")
	ErrProjectNotFound                = errors.New("source project not found")
	ErrDiagramSetNotFound             = errors.New("diagram set not found")
	ErrInvalidRequest                 = errors.New("invalid doc creation request")
	ErrProposalConflict               = errors.New("document proposal base revision conflict")
	ErrProposalFinalized              = errors.New("document proposal already finalized")
	ErrSpacePublishUnavailable        = errors.New("space publisher unavailable")
	ErrSpacePublishConflict           = errors.New("space publish target conflict")
	ErrDiagramAssetUnavailable        = errors.New("diagram asset publisher unavailable")
	ErrDiagramBlockNotFound           = errors.New("diagram block not found")
	ErrWebSnapshotNotFound            = errors.New("web snapshot not found")
	ErrParadigmDistillLLMUnavailable  = errors.New("paradigm distiller llm unavailable")
	ErrParadigmDistillLLMFailed       = errors.New("paradigm distiller llm failed")
	ErrParadigmDistillInvalidOutput   = errors.New("paradigm distiller returned invalid output")
)

type SpacePublisher interface {
	PublishGeneratedMarkdown(ctx context.Context, projectID, userID uuid.UUID, req PublishGeneratedMarkdownRequest) (*models.ProjectSpaceItem, *models.ProjectSpaceRevision, error)
}

type PublishGeneratedMarkdownRequest struct {
	Path            string
	Content         string
	Visibility      string
	ChangeSummary   string
	Overwrite       bool
	SourceSessionID *uuid.UUID
	Metadata        map[string]any
}

type DocumentCompletionProvider interface {
	Available() bool
	Complete(ctx context.Context, req DocumentCompletionRequest) (*DocumentCompletionResult, error)
}

type DocumentCompletionRequest struct {
	Model        string
	SystemPrompt string
	UserPrompt   string
}

type DocumentCompletionResult struct {
	Model   string
	Content string
}

// Service implements the Workbench Doc creation aggregate API.
type Service struct {
	db                    *gorm.DB
	docAgentRunner        DocAgentRunner
	spacePublisher        SpacePublisher
	diagramAssetPublisher DiagramAssetPublisher
	dlpScanner            DocumentDLPScanner
	webSearchAdapter      WebSearchAdapter
	webSnapshotFetcher    WebSnapshotFetcher
	llm                   DocumentCompletionProvider
	llmModel              string
}

// NewService creates a Doc Creation service.
func NewService(db *gorm.DB) *Service {
	return &Service{
		db:                 db,
		dlpScanner:         newDefaultDocumentDLPScanner(),
		webSearchAdapter:   NewDuckDuckGoWebSearchAdapter(nil),
		webSnapshotFetcher: NewGuardedWebSnapshotFetcher(nil),
	}
}

// WithDocAgentRunner wires the real Workbench Doc agent runtime. When it is
// nil, GeneratePlan keeps the transparent rule-based fallback and does not
// attach a fake session_id.
func (s *Service) WithDocAgentRunner(runner DocAgentRunner) *Service {
	s.docAgentRunner = runner
	return s
}

func (s *Service) WithSpacePublisher(publisher SpacePublisher) *Service {
	s.spacePublisher = publisher
	return s
}

func (s *Service) WithDiagramAssetPublisher(publisher DiagramAssetPublisher) *Service {
	s.diagramAssetPublisher = publisher
	return s
}

func (s *Service) WithDLPScanner(scanner DocumentDLPScanner) *Service {
	if scanner != nil {
		s.dlpScanner = scanner
	}
	return s
}

func (s *Service) WithLLM(provider DocumentCompletionProvider, model string) *Service {
	s.llm = provider
	s.llmModel = model
	return s
}

func (s *Service) WithWebSearchAdapter(adapter WebSearchAdapter) *Service {
	if adapter != nil {
		s.webSearchAdapter = adapter
	}
	return s
}

func (s *Service) WithWebSnapshotFetcher(fetcher WebSnapshotFetcher) *Service {
	if fetcher != nil {
		s.webSnapshotFetcher = fetcher
	}
	return s
}

func parseOptionalUUID(value *string) (*uuid.UUID, error) {
	if value == nil {
		return nil, nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil, nil
	}
	parsed, err := uuid.Parse(trimmed)
	if err != nil {
		return nil, err
	}
	return &parsed, nil
}

func normalizeJSON(raw json.RawMessage, fallback string) (string, error) {
	if len(raw) == 0 {
		return fallback, nil
	}
	if !json.Valid(raw) {
		return "", fmt.Errorf("invalid JSON")
	}
	return string(raw), nil
}

func normalizeTags(tags []string) string {
	if len(tags) == 0 {
		return "[]"
	}
	cleaned := make([]string, 0, len(tags))
	seen := make(map[string]struct{}, len(tags))
	for _, tag := range tags {
		tag = strings.TrimSpace(tag)
		if tag == "" {
			continue
		}
		if _, ok := seen[tag]; ok {
			continue
		}
		seen[tag] = struct{}{}
		cleaned = append(cleaned, tag)
	}
	return mustMarshalStrings(cleaned)
}

func computeWordCount(markdown string) int {
	return len(strings.Fields(markdown))
}

func normalizeOutputLanguage(value string) string {
	value = strings.TrimSpace(strings.ToLower(value))
	if value == "" {
		return "zh"
	}
	if len(value) > 16 {
		return value[:16]
	}
	return value
}

func normalizeApplyMode(value string) string {
	switch strings.TrimSpace(value) {
	case models.DocumentApplyModeAuto:
		return models.DocumentApplyModeAuto
	default:
		return models.DocumentApplyModeConfirm
	}
}

func normalizeWebPolicy(value string) string {
	switch strings.TrimSpace(value) {
	case models.DocCreationWebPolicyAsk:
		return models.DocCreationWebPolicyAsk
	case models.DocCreationWebPolicyAuto:
		return models.DocCreationWebPolicyAuto
	default:
		return models.DocCreationWebPolicyOff
	}
}

func normalizeOperationIntent(value string) string {
	switch strings.TrimSpace(value) {
	case "rewrite_document":
		return "rewrite_document"
	case "append_section":
		return "append_section"
	case "replace_section":
		return "replace_section"
	case "replace_range":
		return "replace_range"
	default:
		return "create"
	}
}

func operationTypeForIntent(intent string) string {
	switch intent {
	case "append_section":
		return models.DocumentProposalOpAppendSection
	case "replace_section":
		return models.DocumentProposalOpReplaceSection
	case "replace_range":
		return models.DocumentProposalOpReplaceRange
	default:
		return models.DocumentProposalOpReplaceDocument
	}
}

func truncateString(value string, max int) string {
	if len([]rune(value)) <= max {
		return value
	}
	runes := []rune(value)
	return string(runes[:max])
}

func mustMarshalStrings(values []string) string {
	if len(values) == 0 {
		return "[]"
	}
	b, err := json.Marshal(values)
	if err != nil {
		return "[]"
	}
	return string(b)
}

func storedStringArray(raw string) []string {
	var values []string
	if err := json.Unmarshal([]byte(raw), &values); err != nil {
		return []string{}
	}
	return cleanStringArray(values)
}

func sourceProjectIDsFromPatch(raw string) []string {
	var payload struct {
		SourceProjectIDs []string `json:"source_project_ids"`
	}
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return []string{}
	}
	return cleanStringArray(payload.SourceProjectIDs)
}

func diagramSetIDsFromPlanJSON(raw string) []string {
	var payload struct {
		DiagramSetIDs []string `json:"diagram_set_ids"`
	}
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return []string{}
	}
	return cleanStringArray(payload.DiagramSetIDs)
}

func diagramSetIDsFromPatch(raw string) []string {
	var payload struct {
		DiagramSetIDs []string `json:"diagram_set_ids"`
	}
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return []string{}
	}
	return cleanStringArray(payload.DiagramSetIDs)
}

func templateVersionIDFromPatch(raw string) (*uuid.UUID, error) {
	var payload struct {
		DocumentTemplateVersionID string `json:"document_template_version_id"`
	}
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return nil, nil
	}
	if strings.TrimSpace(payload.DocumentTemplateVersionID) == "" {
		return nil, nil
	}
	templateVersionID, err := uuid.Parse(strings.TrimSpace(payload.DocumentTemplateVersionID))
	if err != nil {
		return nil, ErrInvalidRequest
	}
	return &templateVersionID, nil
}

func diagramReferenceIDs(diagramRefs []diagramReference) []string {
	if len(diagramRefs) == 0 {
		return []string{}
	}
	out := make([]string, 0, len(diagramRefs))
	for _, ref := range diagramRefs {
		if strings.TrimSpace(ref.ID) != "" {
			out = append(out, ref.ID)
		}
	}
	return out
}

func diagramUsagesForDiagramReferences(diagramRefs []diagramReference) []map[string]any {
	if len(diagramRefs) == 0 {
		return []map[string]any{}
	}
	usages := make([]map[string]any, 0, len(diagramRefs))
	for _, ref := range diagramRefs {
		usages = append(usages, map[string]any{
			"diagram_set_id":    ref.ID,
			"role":              "template_reference",
			"name":              ref.Name,
			"engine":            ref.Engine,
			"source_kind":       ref.SourceKind,
			"latest_version_no": ref.LatestVersionNo,
		})
	}
	return usages
}

func cleanStringArray(values []string) []string {
	if len(values) == 0 {
		return []string{}
	}
	out := make([]string, 0, len(values))
	seen := make(map[string]struct{}, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		out = append(out, value)
	}
	return out
}

func mustMarshalMap(value map[string]any) string {
	b, err := json.Marshal(value)
	if err != nil {
		return "{}"
	}
	return string(b)
}

func mustMarshalValue(value any, fallback string) string {
	b, err := json.Marshal(value)
	if err != nil {
		return fallback
	}
	return string(b)
}

func sameUUIDPointer(left, right *uuid.UUID) bool {
	if left == nil || right == nil {
		return left == nil && right == nil
	}
	return *left == *right
}
