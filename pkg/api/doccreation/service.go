package doccreation

import (
	"context"
	"errors"
	"log/slog"

	"github.com/google/uuid"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmextraction"
	"github.com/quboliu/code-scalpel/backend/pkg/paradigmreference"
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
	ErrPlanChangedDuringGeneration    = errors.New("doc creation plan changed during generation")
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

type ParadigmReferenceResolver interface {
	Resolve(ctx context.Context, ownerID uuid.UUID, refs []paradigmreference.Reference) (paradigmreference.Result, error)
}

// Service implements the Workbench Doc creation aggregate API.
type Service struct {
	repo                       Repository
	docAgentRunner             DocAgentRunner
	spacePublisher             SpacePublisher
	diagramAssetPublisher      DiagramAssetPublisher
	dlpScanner                 DocumentDLPScanner
	webSearchAdapter           WebSearchAdapter
	webSnapshotFetcher         WebSnapshotFetcher
	llm                        DocumentCompletionProvider
	llmModel                   string
	composerResolver           ComposerResolver
	paradigmExtractionEnqueuer paradigmextraction.Enqueuer
	paradigmReferenceResolver  ParadigmReferenceResolver
}

// NewService creates a Doc Creation service.
func NewService(repo Repository) *Service {
	return &Service{
		repo:               repo,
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

// WithParadigmExtractionEnqueuer wires the best-effort system-paradigm
// extraction hook used by eligible document body-save paths.
func (s *Service) WithParadigmExtractionEnqueuer(enqueuer paradigmextraction.Enqueuer) *Service {
	s.paradigmExtractionEnqueuer = enqueuer
	return s
}

func (s *Service) WithParadigmReferenceResolver(resolver ParadigmReferenceResolver) *Service {
	s.paradigmReferenceResolver = resolver
	return s
}

func (s *Service) enqueueParadigmExtractionBestEffort(id uuid.UUID, markdown, content string) {
	if s.paradigmExtractionEnqueuer == nil || !paradigmextraction.DocumentContentEligible(markdown, content) {
		return
	}
	if err := s.paradigmExtractionEnqueuer.Enqueue(context.Background(), models.ParadigmAssetKindDocument, id); err != nil {
		slog.Warn("enqueue paradigm extraction failed", "asset_kind", models.ParadigmAssetKindDocument, "asset_id", id, "error", err)
	}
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

// WithComposerResolver wires the shared @-reference/slash-command resolver
// (see ComposerResolver). Production wiring passes composerctx.NewResolver(db).
func (s *Service) WithComposerResolver(resolver ComposerResolver) *Service {
	s.composerResolver = resolver
	return s
}
