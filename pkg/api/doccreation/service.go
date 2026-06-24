package doccreation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/assets"
)

const (
	// CreationDraftsCollectionSlug is the per-user system collection that keeps
	// Workbench Doc drafts separate from the published document/template pools.
	CreationDraftsCollectionSlug = models.CreationDraftsCollectionSlug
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

var (
	templateUUIDPattern           = regexp.MustCompile(`(?i)\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b`)
	templateCitationMarkerPattern = regexp.MustCompile(`\[\^wd-[0-9]+\]`)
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

type DiagramAssetTagInput struct {
	Tag    string
	Weight float32
}

type CreateDiagramAssetRequest struct {
	Name        string
	Engine      string
	Source      string
	Description string
	Tags        []DiagramAssetTagInput
}

type CreateDiagramAssetVersionRequest struct {
	Title        string
	TemplateBody string
	ContentJSON  json.RawMessage
	IsDefault    bool
}

type DiagramAssetPublisher interface {
	CreateAIGeneratedDiagram(req CreateDiagramAssetRequest, userID uuid.UUID) (*models.DiagramSet, error)
	CreateDiagramVersion(userID, diagramSetID uuid.UUID, req CreateDiagramAssetVersionRequest) (*models.DiagramSetVersion, error)
}

type DocumentDLPScanner interface {
	Redact(ctx context.Context, req DocumentDLPScanRequest) (*DocumentDLPRedactionResult, error)
	ReviewerStatus() string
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

type DocumentDLPScanRequest struct {
	Text  string
	Scope string
	Mode  string
}

type DocumentDLPRedactionResult struct {
	InputHash    string
	RedactedHash string
	RedactedText string
	PolicyJSON   string
	Findings     []DocumentDLPFinding
}

type DocumentDLPFinding struct {
	Type            string
	Detector        string
	Severity        string
	Label           string
	StartOffset     int
	EndOffset       int
	LineNumber      int
	Replacement     string
	RedactedPreview string
	EvidenceHash    string
	Metadata        map[string]any
}

const (
	DocumentDLPSeverityHigh   = "high"
	DocumentDLPSeverityMedium = "medium"
	DocumentDLPSeverityLow    = "low"
)

type diagramReference struct {
	ID              string
	Name            string
	Engine          string
	Source          string
	SourceKind      string
	LatestVersionNo int
}

type proposalDiagramBlock struct {
	Index        int
	Title        string
	Engine       string
	Source       string
	DiagramSetID string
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

// EnsureCreationDraftsCollection returns the user's reserved draft collection.
func (s *Service) EnsureCreationDraftsCollection(userID uuid.UUID) (*models.DocumentCollection, error) {
	return s.ensureCreationDraftsCollection(s.db, userID)
}

func (s *Service) ensureCreationDraftsCollection(db *gorm.DB, userID uuid.UUID) (*models.DocumentCollection, error) {
	var existing models.DocumentCollection
	err := db.Scopes(assets.Scope("").Own(userID).Gorm()).
		Where("slug = ?", CreationDraftsCollectionSlug).
		First(&existing).Error
	if err == nil {
		return &existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	collection := models.DocumentCollection{
		OwnerID:     userID,
		Name:        "创作草稿",
		Slug:        CreationDraftsCollectionSlug,
		Icon:        "✍️",
		Description: "Workbench Doc 创作模式的草稿集合",
	}
	if err := db.Create(&collection).Error; err != nil {
		var retry models.DocumentCollection
		if ferr := db.Scopes(assets.Scope("").Own(userID).Gorm()).
			Where("slug = ?", CreationDraftsCollectionSlug).
			First(&retry).Error; ferr == nil {
			return &retry, nil
		}
		return nil, err
	}
	return &collection, nil
}

// CreateDocument creates a new draft document and its initial revision.
func (s *Service) CreateDocument(userID uuid.UUID, req CreateDocumentRequest) (*models.Document, *models.DocumentRevision, error) {
	var doc models.Document
	var revision models.DocumentRevision

	err := s.db.Transaction(func(tx *gorm.DB) error {
		collection, err := s.ensureCreationDraftsCollection(tx, userID)
		if err != nil {
			return err
		}

		title := strings.TrimSpace(req.Title)
		if title == "" {
			title = "无标题文档"
		}
		markdown := req.Markdown
		content, err := normalizeJSON(req.Content, "{}")
		if err != nil {
			return ErrInvalidRequest
		}

		doc = models.Document{
			CollectionID: collection.ID,
			OwnerID:      userID,
			Visibility:   models.DocumentVisibilityPrivate,
			Title:        truncateString(title, 512),
			Tags:         normalizeTags(req.Tags),
			Content:      content,
			Markdown:     markdown,
			Attachments:  "{}",
			WordCount:    computeWordCount(markdown),
			CreatedBy:    userID,
		}
		if err := tx.Create(&doc).Error; err != nil {
			return err
		}

		revision = models.DocumentRevision{
			DocumentID:       doc.ID,
			MarkdownSnapshot: markdown,
			ContentSnapshot:  content,
			PatchJSON:        "{}",
			SourceProjectIDs: "[]",
			DiagramUsages:    "[]",
			ChangeKind:       models.DocumentRevisionChangeInitial,
			ApplyMode:        models.DocumentApplyModeConfirm,
			Summary:          "创建文档",
			CreatedBy:        userID,
		}
		if err := tx.Create(&revision).Error; err != nil {
			return err
		}
		return tx.Model(&doc).Update("current_revision_id", revision.ID).Error
	})
	if err != nil {
		return nil, nil, err
	}

	doc.CurrentRevisionID = &revision.ID
	// 后台异步生成 AI 摘要（保存不被阻塞，见 ADR 0010）。
	s.maybeRefreshDocumentSummary(&doc)
	return &doc, &revision, nil
}

// ListDocuments lists owned creation drafts plus drafts shared through
// document_collaborators.
func (s *Service) ListDocuments(userID uuid.UUID) ([]models.Document, int64, error) {
	collection, err := s.EnsureCreationDraftsCollection(userID)
	if err != nil {
		return nil, 0, err
	}

	var docs []models.Document
	if err := s.db.Table("documents").
		Select("DISTINCT documents.*").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.is_archived = false AND (documents.collection_id = ? OR dco.user_id IS NOT NULL)", collection.ID).
		Order("is_pinned DESC, updated_at DESC, created_at DESC").
		Find(&docs).Error; err != nil {
		return nil, 0, err
	}
	return docs, int64(len(docs)), nil
}

// GetDocument returns an owned document and its current revision when present.
func (s *Service) GetDocument(userID, documentID uuid.UUID) (*models.Document, *models.DocumentRevision, error) {
	doc, err := s.findReadableDocument(userID, documentID)
	if err != nil {
		return nil, nil, err
	}
	revision, err := s.findCurrentRevision(doc)
	if err != nil {
		return nil, nil, err
	}
	// 预览懒触发：存量文档无摘要时后台补齐（gate 内做哈希/缺失判定，见 ADR 0010）。
	s.maybeRefreshDocumentSummary(doc)
	return doc, revision, nil
}

// UpdateDocument applies a manual edit and creates a revision when the body changed.
func (s *Service) UpdateDocument(userID, documentID uuid.UUID, req UpdateDocumentRequest) (*models.Document, *models.DocumentRevision, error) {
	var doc *models.Document
	var revision *models.DocumentRevision

	err := s.db.Transaction(func(tx *gorm.DB) error {
		found, err := s.findEditableDocumentWithDB(tx, userID, documentID)
		if err != nil {
			return err
		}
		doc = found

		nextTitle := doc.Title
		if req.Title != nil {
			nextTitle = truncateString(strings.TrimSpace(*req.Title), 512)
			if nextTitle == "" {
				return ErrInvalidRequest
			}
		}
		nextMarkdown := doc.Markdown
		bodyChanged := false
		if req.Markdown != nil {
			nextMarkdown = *req.Markdown
			bodyChanged = true
		}
		nextContent := doc.Content
		if req.Content != nil {
			normalized, err := normalizeJSON(*req.Content, "{}")
			if err != nil {
				return ErrInvalidRequest
			}
			nextContent = normalized
			bodyChanged = true
		}

		updates := map[string]any{"title": nextTitle}
		if bodyChanged {
			updates["markdown"] = nextMarkdown
			updates["content"] = nextContent
			updates["word_count"] = computeWordCount(nextMarkdown)
		}
		if err := tx.Model(doc).Updates(updates).Error; err != nil {
			return err
		}

		if bodyChanged {
			summary := "手动编辑"
			if req.Summary != nil && strings.TrimSpace(*req.Summary) != "" {
				summary = strings.TrimSpace(*req.Summary)
			}
			rev := models.DocumentRevision{
				DocumentID:       doc.ID,
				ParentRevisionID: doc.CurrentRevisionID,
				MarkdownSnapshot: nextMarkdown,
				ContentSnapshot:  nextContent,
				PatchJSON:        "{}",
				SourceProjectIDs: "[]",
				DiagramUsages:    "[]",
				ChangeKind:       models.DocumentRevisionChangeManual,
				ApplyMode:        models.DocumentApplyModeConfirm,
				Summary:          summary,
				CreatedBy:        userID,
			}
			if err := tx.Create(&rev).Error; err != nil {
				return err
			}
			if err := tx.Model(doc).Update("current_revision_id", rev.ID).Error; err != nil {
				return err
			}
			revision = &rev
		}

		return tx.First(doc, "id = ?", doc.ID).Error
	})
	if err != nil {
		return nil, nil, err
	}
	if revision == nil {
		revision, err = s.findCurrentRevision(doc)
		if err != nil {
			return nil, nil, err
		}
	}
	// markdown 变化时后台重生成 AI 摘要（gate 内哈希门控，改标题不触发）。
	s.maybeRefreshDocumentSummary(doc)
	return doc, revision, nil
}

// RestoreDraftToRevision restores a draft document content to a historical revision.
func (s *Service) RestoreDraftToRevision(userID, documentID, revisionID uuid.UUID) (*models.Document, *models.DocumentRevision, error) {
	var doc *models.Document
	var restoredRevision *models.DocumentRevision

	err := s.db.Transaction(func(tx *gorm.DB) error {
		revision, targetDoc, err := s.findOwnedRevisionWithDB(tx, userID, revisionID)
		if err != nil {
			return err
		}
		if targetDoc.ID != documentID {
			return ErrRevisionNotFound
		}

		doc = targetDoc
		restoredRevision = &models.DocumentRevision{
			DocumentID:                doc.ID,
			ParentRevisionID:          doc.CurrentRevisionID,
			MarkdownSnapshot:          revision.MarkdownSnapshot,
			ContentSnapshot:           revision.ContentSnapshot,
			PatchJSON:                 "{}",
			ProposalID:                nil,
			DocumentTemplateVersionID: revision.DocumentTemplateVersionID,
			SourceProjectIDs:          revision.SourceProjectIDs,
			DiagramUsages:             revision.DiagramUsages,
			ChangeKind:                models.DocumentRevisionChangeRestore,
			ApplyMode:                 models.DocumentApplyModeConfirm,
			Summary:                   "恢复到历史版本",
			CreatedBy:                 userID,
		}

		if err := tx.Model(doc).Updates(map[string]any{
			"markdown":   revision.MarkdownSnapshot,
			"content":    revision.ContentSnapshot,
			"word_count": computeWordCount(revision.MarkdownSnapshot),
		}).Error; err != nil {
			return err
		}

		if err := tx.Create(restoredRevision).Error; err != nil {
			return err
		}
		if err := tx.Model(doc).Update("current_revision_id", restoredRevision.ID).Error; err != nil {
			return err
		}

		restoredRevision.DocumentID = doc.ID
		return tx.First(doc, "id = ?", doc.ID).Error
	})
	if err != nil {
		return nil, nil, err
	}
	if restoredRevision == nil {
		return nil, nil, ErrRevisionNotFound
	}
	return doc, restoredRevision, nil
}

// ForkDraftFromRevision creates a new draft document from a historical revision.
func (s *Service) ForkDraftFromRevision(userID, documentID, revisionID uuid.UUID, title string) (*models.Document, *models.DocumentRevision, error) {
	var doc models.Document
	var revision *models.DocumentRevision

	err := s.db.Transaction(func(tx *gorm.DB) error {
		sourceRevision, sourceDoc, err := s.findOwnedRevisionWithDB(tx, userID, revisionID)
		if err != nil {
			return err
		}
		if sourceDoc.ID != documentID {
			return ErrRevisionNotFound
		}

		collection, err := s.ensureCreationDraftsCollection(tx, userID)
		if err != nil {
			return err
		}

		cleanTitle := strings.TrimSpace(title)
		if cleanTitle == "" {
			cleanTitle = sourceDoc.Title
		}
		doc = models.Document{
			CollectionID:        collection.ID,
			OwnerID:             userID,
			Visibility:          models.DocumentVisibilityPrivate,
			Title:               truncateString(cleanTitle, 512),
			Tags:                sourceDoc.Tags,
			Content:             sourceRevision.ContentSnapshot,
			Markdown:            sourceRevision.MarkdownSnapshot,
			Attachments:         "{}",
			ForkedFromID:        &sourceDoc.ID,
			ForkedFromVersionID: &sourceRevision.ID,
			WordCount:           computeWordCount(sourceRevision.MarkdownSnapshot),
			CreatedBy:           userID,
		}
		if err := tx.Create(&doc).Error; err != nil {
			return err
		}

		revision = &models.DocumentRevision{
			DocumentID:                doc.ID,
			MarkdownSnapshot:          sourceRevision.MarkdownSnapshot,
			ContentSnapshot:           sourceRevision.ContentSnapshot,
			PatchJSON:                 "{}",
			ProposalID:                nil,
			DocumentTemplateVersionID: sourceRevision.DocumentTemplateVersionID,
			SourceProjectIDs:          sourceRevision.SourceProjectIDs,
			DiagramUsages:             sourceRevision.DiagramUsages,
			ChangeKind:                models.DocumentRevisionChangeInitial,
			ApplyMode:                 models.DocumentApplyModeConfirm,
			Summary:                   "从历史版本创建草稿",
			CreatedBy:                 userID,
		}
		if err := tx.Create(revision).Error; err != nil {
			return err
		}
		if err := tx.Model(&doc).Update("current_revision_id", revision.ID).Error; err != nil {
			return err
		}
		doc.CurrentRevisionID = &revision.ID
		return nil
	})
	if err != nil {
		return nil, nil, err
	}
	return &doc, revision, nil
}

func (s *Service) PublishDraftToSpace(ctx context.Context, userID, documentID uuid.UUID, req PublishDraftRequest) (*models.Document, *models.DocumentRevision, *models.ProjectSpaceItem, *models.ProjectSpaceRevision, error) {
	if s.spacePublisher == nil {
		return nil, nil, nil, nil, ErrSpacePublishUnavailable
	}
	projectID, err := uuid.Parse(strings.TrimSpace(req.ProjectID))
	if err != nil {
		return nil, nil, nil, nil, ErrInvalidRequest
	}

	doc, err := s.findOwnedDocument(userID, documentID)
	if err != nil {
		return nil, nil, nil, nil, err
	}

	var revision *models.DocumentRevision
	if req.RevisionID != nil && strings.TrimSpace(*req.RevisionID) != "" {
		revisionID, err := uuid.Parse(strings.TrimSpace(*req.RevisionID))
		if err != nil {
			return nil, nil, nil, nil, ErrInvalidRequest
		}
		foundRevision, revisionDoc, err := s.findOwnedRevisionWithDB(s.db, userID, revisionID)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if revisionDoc.ID != doc.ID {
			return nil, nil, nil, nil, ErrRevisionNotFound
		}
		revision = foundRevision
	} else {
		revision, err = s.findCurrentRevision(doc)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if revision == nil {
			return nil, nil, nil, nil, ErrRevisionNotFound
		}
	}

	var proposal *models.DocumentChangeProposal
	if req.ProposalID != nil && strings.TrimSpace(*req.ProposalID) != "" {
		proposalID, err := uuid.Parse(strings.TrimSpace(*req.ProposalID))
		if err != nil {
			return nil, nil, nil, nil, ErrInvalidRequest
		}
		proposal, err = s.findOwnedProposal(userID, proposalID)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		if proposal.DocumentID != doc.ID {
			return nil, nil, nil, nil, ErrProposalNotFound
		}
	} else if revision.ProposalID != nil {
		proposal, _ = s.findOwnedProposal(userID, *revision.ProposalID)
	}

	var sourceSessionID *uuid.UUID
	if proposal != nil && proposal.SessionID != nil {
		sourceSessionID = proposal.SessionID
	} else if revision.SessionID != nil {
		sourceSessionID = revision.SessionID
	}

	targetPath := strings.TrimSpace(req.Path)
	if targetPath == "" {
		targetPath = defaultSpacePathForDocument(doc.Title)
	}
	visibility := req.Visibility
	if visibility == "" {
		visibility = models.SpaceVisibilityProject
	}

	metadata := map[string]any{
		"source":               "workbench_doc",
		"document_id":          doc.ID.String(),
		"document_revision_id": revision.ID.String(),
		"published_at":         time.Now().UTC().Format(time.RFC3339),
	}
	if proposal != nil {
		metadata["proposal_id"] = proposal.ID.String()
	}
	if sourceSessionID != nil {
		metadata["agent_session_id"] = sourceSessionID.String()
	}

	item, spaceRevision, err := s.spacePublisher.PublishGeneratedMarkdown(ctx, projectID, userID, PublishGeneratedMarkdownRequest{
		Path:            targetPath,
		Content:         revision.MarkdownSnapshot,
		Visibility:      visibility,
		ChangeSummary:   "从 Workbench Doc 发布：" + doc.Title,
		Overwrite:       req.Overwrite,
		SourceSessionID: sourceSessionID,
		Metadata:        metadata,
	})
	if err != nil {
		return nil, nil, nil, nil, err
	}
	return doc, revision, item, spaceRevision, nil
}

// SaveProposalDiagramAsset persists one fenced diagram block from a proposal
// into the Diagram Sets asset library while preserving proposal provenance.
func (s *Service) SaveProposalDiagramAsset(userID, proposalID uuid.UUID, req SaveProposalDiagramAssetRequest) (*models.DocumentChangeProposal, *models.DiagramSet, *models.DiagramSetVersion, proposalDiagramBlock, error) {
	if s.diagramAssetPublisher == nil {
		return nil, nil, nil, proposalDiagramBlock{}, ErrDiagramAssetUnavailable
	}
	if req.DiagramIndex < 0 {
		return nil, nil, nil, proposalDiagramBlock{}, ErrInvalidRequest
	}

	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return nil, nil, nil, proposalDiagramBlock{}, err
	}
	blocks := extractProposalDiagramBlocks(proposal.PreviewMarkdown)
	if req.DiagramIndex >= len(blocks) {
		return nil, nil, nil, proposalDiagramBlock{}, ErrDiagramBlockNotFound
	}
	block := blocks[req.DiagramIndex]
	name := strings.TrimSpace(req.Name)
	if name == "" {
		name = block.Title
	}
	if name == "" {
		name = "Workbench Doc 图表"
	}
	description := strings.TrimSpace(req.Description)
	if description == "" {
		description = fmt.Sprintf("从 Workbench Doc proposal %s 保存。", proposal.ID.String())
	}
	tags := diagramAssetTags(req.Tags)

	diagram, err := s.diagramAssetPublisher.CreateAIGeneratedDiagram(CreateDiagramAssetRequest{
		Name:        truncateString(name, 255),
		Engine:      block.Engine,
		Source:      block.Source,
		Description: truncateString(description, 2000),
		Tags:        tags,
	}, userID)
	if err != nil {
		return nil, nil, nil, proposalDiagramBlock{}, err
	}

	contentJSON := mustMarshalMap(map[string]any{
		"source":              "workbench_doc",
		"document_id":         proposal.DocumentID.String(),
		"proposal_id":         proposal.ID.String(),
		"source_diagram_set":  block.DiagramSetID,
		"proposal_created_at": proposal.CreatedAt.UTC().Format(time.RFC3339),
	})
	version, err := s.diagramAssetPublisher.CreateDiagramVersion(userID, diagram.ID, CreateDiagramAssetVersionRequest{
		Title:        truncateString(name, 255),
		TemplateBody: block.Source,
		ContentJSON:  json.RawMessage(contentJSON),
		IsDefault:    true,
	})
	if err != nil {
		return nil, nil, nil, proposalDiagramBlock{}, err
	}
	return proposal, diagram, version, block, nil
}

// ListRevisions lists all revisions for an owned document.
func (s *Service) ListRevisions(userID, documentID uuid.UUID) ([]models.DocumentRevision, int64, error) {
	doc, err := s.findOwnedDocument(userID, documentID)
	if err != nil {
		return nil, 0, err
	}

	var revisions []models.DocumentRevision
	if err := s.db.Where("document_id = ?", doc.ID).Order("created_at DESC").Find(&revisions).Error; err != nil {
		return nil, 0, err
	}
	return revisions, int64(len(revisions)), nil
}

// ListProposals lists proposals for an owned document.
func (s *Service) ListProposals(userID, documentID uuid.UUID) ([]models.DocumentChangeProposal, int64, error) {
	doc, err := s.findOwnedDocument(userID, documentID)
	if err != nil {
		return nil, 0, err
	}

	var proposals []models.DocumentChangeProposal
	if err := s.db.Where("document_id = ?", doc.ID).Order("created_at DESC").Find(&proposals).Error; err != nil {
		return nil, 0, err
	}
	return proposals, int64(len(proposals)), nil
}

// GetProposalTrace returns an owned proposal plus the linked agent session,
// legacy ordered steps, and the normalized execution graph. Old sessions that
// only have agent_steps are exposed as synthetic trace events/edges so callers
// can render one graph shape for both historical and new runs.
func (s *Service) GetProposalTrace(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, *models.AgentSession, []models.AgentStep, []models.AgentTraceEvent, []models.AgentTraceEdge, error) {
	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}

	var session *models.AgentSession
	if proposal.SessionID != nil {
		var found models.AgentSession
		err = s.db.Where("id = ? AND user_id = ?", *proposal.SessionID, userID).First(&found).Error
		if err != nil {
			if !errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, nil, nil, nil, nil, err
			}
		} else {
			session = &found
		}
	}

	var steps []models.AgentStep
	if session != nil {
		if err := s.db.Where("session_id = ?", session.ID).Order("step_number ASC").Find(&steps).Error; err != nil {
			return nil, nil, nil, nil, nil, err
		}
	}

	events, edges, err := s.traceGraphForProposal(userID, proposal, session, steps)
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}
	return proposal, session, steps, events, edges, nil
}

func (s *Service) traceGraphForProposal(userID uuid.UUID, proposal *models.DocumentChangeProposal, session *models.AgentSession, steps []models.AgentStep) ([]models.AgentTraceEvent, []models.AgentTraceEdge, error) {
	var events []models.AgentTraceEvent
	eventQuery := s.db.Where("user_id = ? AND proposal_id = ?", userID, proposal.ID)
	if session != nil {
		eventQuery = s.db.Where("user_id = ? AND (proposal_id = ? OR session_id = ?)", userID, proposal.ID, session.ID)
	}
	if err := eventQuery.Order("sequence_no ASC, created_at ASC").Find(&events).Error; err != nil {
		return nil, nil, err
	}
	if len(events) > 0 {
		var edges []models.AgentTraceEdge
		edgeQuery := s.db.Where("user_id = ? AND proposal_id = ?", userID, proposal.ID)
		if session != nil {
			edgeQuery = s.db.Where("user_id = ? AND (proposal_id = ? OR session_id = ?)", userID, proposal.ID, session.ID)
		}
		if err := edgeQuery.Order("created_at ASC").Find(&edges).Error; err != nil {
			return nil, nil, err
		}
		return events, edges, nil
	}
	syntheticEvents := synthesizeTraceGraph(userID, proposal, session, steps)
	return syntheticEvents, synthesizeTraceEdges(userID, proposal, session, syntheticEvents), nil
}

func (s *Service) persistTraceGraphForProposalWithDB(tx *gorm.DB, userID uuid.UUID, proposal *models.DocumentChangeProposal) error {
	if proposal == nil {
		return nil
	}
	var count int64
	if err := tx.Model(&models.AgentTraceEvent{}).Where("proposal_id = ?", proposal.ID).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	var session *models.AgentSession
	var steps []models.AgentStep
	if proposal.SessionID != nil {
		var found models.AgentSession
		err := tx.Where("id = ? AND user_id = ?", *proposal.SessionID, userID).First(&found).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		if err == nil {
			session = &found
			if err := tx.Where("session_id = ?", found.ID).Order("step_number ASC").Find(&steps).Error; err != nil {
				return err
			}
		}
	}
	events := synthesizeTraceGraph(userID, proposal, session, steps)
	edges := synthesizeTraceEdges(userID, proposal, session, events)
	for i := range events {
		if err := tx.Create(&events[i]).Error; err != nil {
			return err
		}
	}
	for i := range edges {
		if err := tx.Create(&edges[i]).Error; err != nil {
			return err
		}
	}
	return nil
}

func synthesizeTraceGraph(userID uuid.UUID, proposal *models.DocumentChangeProposal, session *models.AgentSession, steps []models.AgentStep) []models.AgentTraceEvent {
	sessionID := proposal.SessionID
	if session != nil {
		sessionID = &session.ID
	}
	createdAt := proposal.CreatedAt
	if createdAt.IsZero() {
		createdAt = time.Now().UTC()
	}
	events := []models.AgentTraceEvent{{
		ID:           uuid.New(),
		SessionID:    sessionID,
		UserID:       userID,
		ProposalID:   &proposal.ID,
		DocumentID:   &proposal.DocumentID,
		PlanID:       proposal.PlanID,
		SequenceNo:   1,
		EventType:    "proposal_created",
		Namespace:    "doc",
		Name:         "document_change_proposal",
		Status:       normalizeTraceStatus(proposal.Status, "success"),
		InputJSON:    "{}",
		OutputJSON:   marshalTraceJSON(map[string]any{"operation_type": proposal.OperationType, "summary": proposal.Summary}),
		EvidenceRefs: traceJSONOrDefault(proposal.EvidenceRefs, "[]"),
		MetadataJSON: marshalTraceJSON(map[string]any{"synthetic": true, "source": "document_change_proposals"}),
		CreatedAt:    createdAt,
	}}

	for i := range steps {
		step := steps[i]
		stepCreatedAt := step.CreatedAt
		if stepCreatedAt.IsZero() {
			stepCreatedAt = createdAt
		}
		event := models.AgentTraceEvent{
			ID:           uuid.New(),
			SessionID:    sessionID,
			UserID:       userID,
			ProposalID:   &proposal.ID,
			DocumentID:   &proposal.DocumentID,
			PlanID:       proposal.PlanID,
			SequenceNo:   i + 2,
			EventType:    eventTypeForTraceStep(step),
			Namespace:    namespaceForTraceStep(step),
			Name:         traceStepName(step),
			Status:       normalizeTraceStatus(step.Status, "success"),
			ToolName:     step.ToolName,
			InputJSON:    traceJSONOrWrapped(step.ToolInput, "tool_input"),
			OutputJSON:   traceStepOutputJSON(step),
			EvidenceRefs: "[]",
			MetadataJSON: marshalTraceJSON(map[string]any{
				"synthetic":     true,
				"source":        "agent_steps",
				"step_number":   step.StepNumber,
				"step_type":     step.StepType,
				"prompt_tokens": step.PromptTokens,
				"output_tokens": step.CompletionTokens,
			}),
			DurationMs: step.DurationMs,
			CreatedAt:  stepCreatedAt,
		}
		if !stepCreatedAt.IsZero() {
			startedAt := stepCreatedAt
			completedAt := stepCreatedAt.Add(time.Duration(step.DurationMs) * time.Millisecond)
			event.StartedAt = &startedAt
			if step.DurationMs > 0 {
				event.CompletedAt = &completedAt
			}
		}
		events = append(events, event)
	}
	return events
}

func synthesizeTraceEdges(userID uuid.UUID, proposal *models.DocumentChangeProposal, session *models.AgentSession, events []models.AgentTraceEvent) []models.AgentTraceEdge {
	if len(events) < 2 {
		return []models.AgentTraceEdge{}
	}
	sessionID := proposal.SessionID
	if session != nil {
		sessionID = &session.ID
	}
	edges := make([]models.AgentTraceEdge, 0, len(events)-1)
	for i := 1; i < len(events); i++ {
		edges = append(edges, models.AgentTraceEdge{
			ID:            uuid.New(),
			SessionID:     sessionID,
			UserID:        userID,
			ProposalID:    &proposal.ID,
			SourceEventID: events[i-1].ID,
			TargetEventID: events[i].ID,
			EdgeType:      "control_flow",
			MetadataJSON:  marshalTraceJSON(map[string]any{"synthetic": true}),
			CreatedAt:     events[i].CreatedAt,
		})
	}
	return edges
}

func eventTypeForTraceStep(step models.AgentStep) string {
	if strings.TrimSpace(step.ToolName) != "" {
		return "tool_called"
	}
	stepType := strings.TrimSpace(step.StepType)
	if stepType == "" {
		return "agent_step"
	}
	return "agent_" + stepType
}

func namespaceForTraceStep(step models.AgentStep) string {
	value := strings.ToLower(step.ToolName + " " + step.StepType)
	for _, marker := range []string{"draw", "diagram", "mermaid", "plantuml", "graphviz", "d2"} {
		if strings.Contains(value, marker) {
			return "draw"
		}
	}
	for _, marker := range []string{"web", "search", "snapshot", "http", "url"} {
		if strings.Contains(value, marker) {
			return "web"
		}
	}
	for _, marker := range []string{"dlp", "redact", "sanitize", "privacy"} {
		if strings.Contains(value, marker) {
			return "dlp"
		}
	}
	return "doc"
}

func traceStepName(step models.AgentStep) string {
	if strings.TrimSpace(step.ToolName) != "" {
		return strings.TrimSpace(step.ToolName)
	}
	if strings.TrimSpace(step.StepType) != "" {
		return strings.TrimSpace(step.StepType)
	}
	return "agent_step"
}

func traceStepOutputJSON(step models.AgentStep) string {
	payload := map[string]any{}
	if strings.TrimSpace(step.ToolOutput) != "" {
		payload["tool_output"] = step.ToolOutput
	}
	if strings.TrimSpace(step.Reasoning) != "" {
		payload["reasoning"] = step.Reasoning
	}
	if len(payload) == 0 {
		return "{}"
	}
	return marshalTraceJSON(payload)
}

func normalizeTraceStatus(status, fallback string) string {
	status = strings.TrimSpace(status)
	if status == "" {
		return fallback
	}
	return status
}

func traceJSONOrDefault(value, fallback string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return fallback
	}
	if json.Valid([]byte(value)) {
		return value
	}
	return fallback
}

func traceJSONOrWrapped(value, key string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return "{}"
	}
	if json.Valid([]byte(value)) {
		return value
	}
	return marshalTraceJSON(map[string]any{key: value})
}

func marshalTraceJSON(value any) string {
	out, err := json.Marshal(value)
	if err != nil {
		return "{}"
	}
	return string(out)
}

// CreatePlan stores an editable generation plan. It does not run the agent yet.
func (s *Service) CreatePlan(userID uuid.UUID, req CreatePlanRequest) (*models.DocCreationPlan, error) {
	composerCommand, err := s.applyComposerContextToPlanReq(userID, &req)
	if err != nil {
		return nil, err
	}

	goal := strings.TrimSpace(req.Goal)
	if goal == "" {
		return nil, ErrInvalidRequest
	}

	// / 命令（arm-the-turn）：载入领域命令 skill 的 prompt 拌进 goal。
	// freeform 引擎只把 goal 喂 LLM，故命令配方必须经 goal 注入。
	if composerCommand != nil {
		goal = buildGoalWithCommandPrompt(goal, composerCommand.Prompt)
	}

	targetDocumentID, err := parseOptionalUUID(req.TargetDocumentID)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if targetDocumentID != nil {
		if _, err := s.findOwnedDocument(userID, *targetDocumentID); err != nil {
			return nil, err
		}
	}

	sourceProjectIDs, err := s.validateSourceProjectIDs(userID, req.SourceProjectIDs)
	if err != nil {
		return nil, err
	}

	templateVersionID, err := parseOptionalUUID(req.DocumentTemplateVersionID)
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if templateVersionID != nil {
		if err := s.validateTemplateVersion(userID, *templateVersionID); err != nil {
			return nil, err
		}
	}

	planJSON, err := normalizeJSON(req.PlanJSON, "{}")
	if err != nil {
		return nil, ErrInvalidRequest
	}
	if _, err := s.validateDiagramSetIDsWithDB(s.db, userID, diagramSetIDsFromPlanJSON(planJSON)); err != nil {
		return nil, err
	}
	planJSON, err = s.planJSONWithTemplateRecommendation(userID, goal, templateVersionID, planJSON)
	if err != nil {
		return nil, err
	}

	plan := models.DocCreationPlan{
		UserID:                    userID,
		TargetDocumentID:          targetDocumentID,
		Status:                    models.DocCreationPlanStatusDraft,
		Goal:                      goal,
		OutputLanguage:            normalizeOutputLanguage(req.OutputLanguage),
		SourceProjectIDs:          mustMarshalStrings(sourceProjectIDs),
		DocumentTemplateVersionID: templateVersionID,
		ApplyMode:                 normalizeApplyMode(req.ApplyMode),
		WebPolicy:                 normalizeWebPolicy(req.WebPolicy),
		OperationIntent:           normalizeOperationIntent(req.OperationIntent),
		PlanJSON:                  planJSON,
	}
	if err := s.db.Create(&plan).Error; err != nil {
		return nil, err
	}
	return &plan, nil
}

func (s *Service) ListPresets(userID uuid.UUID) ([]models.DocCreationPreset, int64, error) {
	var presets []models.DocCreationPreset
	if err := s.db.Where("user_id = ?", userID).Order("updated_at DESC").Find(&presets).Error; err != nil {
		return nil, 0, err
	}
	return presets, int64(len(presets)), nil
}

func (s *Service) CreatePreset(userID uuid.UUID, req CreatePresetRequest) (*models.DocCreationPreset, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, ErrInvalidRequest
	}
	var count int64
	if err := s.db.Model(&models.DocCreationPreset{}).Where("user_id = ? AND name = ?", userID, name).Count(&count).Error; err != nil {
		return nil, err
	}
	if count > 0 {
		return nil, ErrInvalidRequest
	}

	preset := models.DocCreationPreset{
		UserID:      userID,
		Name:        name,
		Description: strings.TrimSpace(req.Description),
		Tags:        mustMarshalStrings(cleanStringArray(req.Tags)),
	}
	if req.FromPlanID != nil && strings.TrimSpace(*req.FromPlanID) != "" {
		planID, err := uuid.Parse(strings.TrimSpace(*req.FromPlanID))
		if err != nil {
			return nil, ErrInvalidRequest
		}
		plan, err := s.findOwnedPlan(userID, planID)
		if err != nil {
			return nil, err
		}
		preset.Goal = plan.Goal
		preset.OutputLanguage = plan.OutputLanguage
		preset.SourceProjectIDs = plan.SourceProjectIDs
		preset.DocumentTemplateVersionID = plan.DocumentTemplateVersionID
		preset.ApplyMode = plan.ApplyMode
		preset.WebPolicy = plan.WebPolicy
		preset.OperationIntent = plan.OperationIntent
		preset.PlanJSON = plan.PlanJSON
	} else {
		goal := strings.TrimSpace(req.Goal)
		if goal == "" {
			return nil, ErrInvalidRequest
		}
		sourceProjectIDs, err := s.validateSourceProjectIDs(userID, req.SourceProjectIDs)
		if err != nil {
			return nil, err
		}
		templateVersionID, err := parseOptionalUUID(req.DocumentTemplateVersionID)
		if err != nil {
			return nil, ErrInvalidRequest
		}
		if templateVersionID != nil {
			if err := s.validateTemplateVersion(userID, *templateVersionID); err != nil {
				return nil, err
			}
		}
		planJSON, err := normalizeJSON(req.PlanJSON, "{}")
		if err != nil {
			return nil, ErrInvalidRequest
		}
		if _, err := s.validateDiagramSetIDsWithDB(s.db, userID, diagramSetIDsFromPlanJSON(planJSON)); err != nil {
			return nil, err
		}
		preset.Goal = goal
		preset.OutputLanguage = normalizeOutputLanguage(req.OutputLanguage)
		preset.SourceProjectIDs = mustMarshalStrings(sourceProjectIDs)
		preset.DocumentTemplateVersionID = templateVersionID
		preset.ApplyMode = normalizeApplyMode(req.ApplyMode)
		preset.WebPolicy = normalizeWebPolicy(req.WebPolicy)
		preset.OperationIntent = normalizeOperationIntent(req.OperationIntent)
		preset.PlanJSON = planJSON
	}
	if err := s.db.Create(&preset).Error; err != nil {
		return nil, err
	}
	return &preset, nil
}

func (s *Service) UsePreset(userID, presetID uuid.UUID, req UsePresetRequest) (*models.DocCreationPreset, *models.DocCreationPlan, error) {
	preset, err := s.findOwnedPreset(userID, presetID)
	if err != nil {
		return nil, nil, err
	}
	plan, err := s.CreatePlan(userID, CreatePlanRequest{
		Goal:                      preset.Goal,
		TargetDocumentID:          req.TargetDocumentID,
		OutputLanguage:            preset.OutputLanguage,
		SourceProjectIDs:          storedStringArray(preset.SourceProjectIDs),
		DocumentTemplateVersionID: uuidString(preset.DocumentTemplateVersionID),
		ApplyMode:                 preset.ApplyMode,
		WebPolicy:                 preset.WebPolicy,
		OperationIntent:           preset.OperationIntent,
		PlanJSON:                  json.RawMessage(preset.PlanJSON),
	})
	if err != nil {
		return nil, nil, err
	}
	now := time.Now().UTC()
	if err := s.db.Model(preset).Updates(map[string]any{"last_used_at": now}).Error; err != nil {
		return nil, nil, err
	}
	preset.LastUsedAt = &now
	return preset, plan, nil
}

func (s *Service) DeletePreset(userID, presetID uuid.UUID) error {
	preset, err := s.findOwnedPreset(userID, presetID)
	if err != nil {
		return err
	}
	return s.db.Delete(preset).Error
}

// GetPlan returns one owned plan.
func (s *Service) GetPlan(userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	return s.findOwnedPlan(userID, planID)
}

// UpdatePlan updates mutable plan fields before generation.
func (s *Service) UpdatePlan(userID, planID uuid.UUID, req UpdatePlanRequest) (*models.DocCreationPlan, error) {
	plan, err := s.findOwnedPlan(userID, planID)
	if err != nil {
		return nil, err
	}

	updates := map[string]any{}
	if req.Goal != nil {
		goal := strings.TrimSpace(*req.Goal)
		if goal == "" {
			return nil, ErrInvalidRequest
		}
		updates["goal"] = goal
	}
	if req.TargetDocumentID != nil {
		targetDocumentID, err := parseOptionalUUID(req.TargetDocumentID)
		if err != nil {
			return nil, ErrInvalidRequest
		}
		if targetDocumentID != nil {
			if _, err := s.findOwnedDocument(userID, *targetDocumentID); err != nil {
				return nil, err
			}
		}
		updates["target_document_id"] = targetDocumentID
	}
	if req.OutputLanguage != nil {
		updates["output_language"] = normalizeOutputLanguage(*req.OutputLanguage)
	}
	if req.SourceProjectIDs != nil {
		sourceProjectIDs, err := s.validateSourceProjectIDs(userID, *req.SourceProjectIDs)
		if err != nil {
			return nil, err
		}
		updates["source_project_ids"] = mustMarshalStrings(sourceProjectIDs)
	}
	if req.DocumentTemplateVersionID != nil {
		templateVersionID, err := parseOptionalUUID(req.DocumentTemplateVersionID)
		if err != nil {
			return nil, ErrInvalidRequest
		}
		if templateVersionID != nil {
			if err := s.validateTemplateVersion(userID, *templateVersionID); err != nil {
				return nil, err
			}
		}
		updates["document_template_version_id"] = templateVersionID
	}
	if req.ApplyMode != nil {
		updates["apply_mode"] = normalizeApplyMode(*req.ApplyMode)
	}
	if req.WebPolicy != nil {
		updates["web_policy"] = normalizeWebPolicy(*req.WebPolicy)
	}
	if req.OperationIntent != nil {
		updates["operation_intent"] = normalizeOperationIntent(*req.OperationIntent)
	}
	if req.PlanJSON != nil {
		planJSON, err := normalizeJSON(*req.PlanJSON, "{}")
		if err != nil {
			return nil, ErrInvalidRequest
		}
		if _, err := s.validateDiagramSetIDsWithDB(s.db, userID, diagramSetIDsFromPlanJSON(planJSON)); err != nil {
			return nil, err
		}
		updates["plan_json"] = planJSON
	}

	if len(updates) > 0 {
		if err := s.db.Model(plan).Updates(updates).Error; err != nil {
			return nil, err
		}
		if err := s.db.First(plan, "id = ?", plan.ID).Error; err != nil {
			return nil, err
		}
	}
	refreshedPlanJSON, err := s.planJSONWithTemplateRecommendation(userID, plan.Goal, plan.DocumentTemplateVersionID, plan.PlanJSON)
	if err != nil {
		return nil, err
	}
	if refreshedPlanJSON != plan.PlanJSON {
		if err := s.db.Model(plan).Update("plan_json", refreshedPlanJSON).Error; err != nil {
			return nil, err
		}
		plan.PlanJSON = refreshedPlanJSON
	}
	return plan, nil
}

func (s *Service) planJSONWithTemplateRecommendation(userID uuid.UUID, goal string, templateVersionID *uuid.UUID, raw string) (string, error) {
	payload := map[string]any{}
	if strings.TrimSpace(raw) != "" {
		if err := json.Unmarshal([]byte(raw), &payload); err != nil {
			return "", ErrInvalidRequest
		}
	}
	recommendation, err := s.templateRecommendation(userID, goal, templateVersionID)
	if err != nil {
		return "", err
	}
	if recommendation == nil {
		delete(payload, "template_recommendation")
	} else {
		payload["template_recommendation"] = recommendation
	}
	out, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	return string(out), nil
}

func (s *Service) templateRecommendation(userID uuid.UUID, goal string, templateVersionID *uuid.UUID) (map[string]any, error) {
	if templateVersionID != nil {
		template, err := s.findTemplateVersionWithDB(s.db, userID, *templateVersionID)
		if err != nil {
			return nil, err
		}
		return templateRecommendationPayload(*template, true, "用户已选择该模板；系统将按该模板约束文档结构。"), nil
	}
	templates, _, err := s.ListTemplates(userID, "")
	if err != nil {
		return nil, err
	}
	if len(templates) == 0 {
		return nil, nil
	}
	recommended := bestTemplateRecommendation(goal, templates)
	return templateRecommendationPayload(recommended, false, "未显式选择模板；系统建议先参考该模板，用户仍可保持无模板或改选。"), nil
}

func bestTemplateRecommendation(goal string, templates []templateVersionRecord) templateVersionRecord {
	if len(templates) == 0 {
		return templateVersionRecord{}
	}
	goal = strings.ToLower(goal)
	best := templates[0]
	bestScore := templateRecommendationScore(goal, best)
	for i := 1; i < len(templates); i++ {
		template := templates[i]
		score := templateRecommendationScore(goal, template)
		if score > bestScore {
			best = template
			bestScore = score
		}
	}
	return best
}

func templateRecommendationScore(goal string, template templateVersionRecord) int {
	score := 0
	for _, value := range []string{template.TemplateName, template.TemplateSlug} {
		value = strings.ToLower(strings.TrimSpace(value))
		if value != "" && strings.Contains(goal, value) {
			score += 10
		}
	}
	return score
}

func templateRecommendationPayload(template templateVersionRecord, selected bool, reason string) map[string]any {
	return map[string]any{
		"template_version_id": template.ID.String(),
		"template_id":         template.TemplateID.String(),
		"template_slug":       template.TemplateSlug,
		"template_name":       template.TemplateName,
		"version_no":          template.VersionNo,
		"selected":            selected,
		"reason":              reason,
		"source":              "doc_creation_template_recommender_v1",
	}
}

// ConfirmPlan marks the plan as user-approved for generation.
func (s *Service) ConfirmPlan(userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	plan, err := s.findOwnedPlan(userID, planID)
	if err != nil {
		return nil, err
	}
	if err := s.db.Model(plan).Update("status", models.DocCreationPlanStatusConfirmed).Error; err != nil {
		return nil, err
	}
	plan.Status = models.DocCreationPlanStatusConfirmed
	return plan, nil
}

func (s *Service) prepareDocAgentRequest(userID, planID uuid.UUID) (*DocAgentRequest, error) {
	plan, err := s.findOwnedPlan(userID, planID)
	if err != nil {
		return nil, err
	}
	sourceProjectIDs, err := s.validateSourceProjectIDs(userID, storedStringArray(plan.SourceProjectIDs))
	if err != nil {
		return nil, err
	}
	diagramSetIDs, err := s.validateDiagramSetIDsWithDB(s.db, userID, diagramSetIDsFromPlanJSON(plan.PlanJSON))
	if err != nil {
		return nil, err
	}

	var doc *models.Document
	var currentRevision *models.DocumentRevision
	if plan.TargetDocumentID != nil {
		doc, err = s.findOwnedDocument(userID, *plan.TargetDocumentID)
		if err != nil {
			return nil, err
		}
		currentRevision, err = s.findCurrentRevision(doc)
		if err != nil {
			return nil, err
		}
	} else {
		doc = &models.Document{
			Title:    titleFromGoal(plan.Goal),
			Markdown: "",
			Content:  "{}",
		}
	}

	var template *templateVersionRecord
	if plan.DocumentTemplateVersionID != nil {
		template, err = s.findTemplateVersionWithDB(s.db, userID, *plan.DocumentTemplateVersionID)
		if err != nil {
			return nil, err
		}
	} else if doc != nil && doc.BoundTemplateVersionID != nil {
		template, err = s.findTemplateVersionWithDB(s.db, userID, *doc.BoundTemplateVersionID)
		if err != nil {
			return nil, err
		}
	}

	return &DocAgentRequest{
		UserID:           userID,
		Plan:             plan,
		Document:         doc,
		CurrentRevision:  currentRevision,
		OperationType:    operationTypeForIntent(plan.OperationIntent),
		SourceProjectIDs: sourceProjectIDs,
		Template:         template,
		DiagramSetIDs:    diagramSetIDs,
	}, nil
}

// GeneratePlan creates a proposal from a confirmed plan. When a real Doc Agent
// runner is configured, the proposal preview comes from the agent session
// result and is linked via session_id. Without a runner, the rule-based
// fallback remains explicit and session-less for local smoke environments.
func (s *Service) GeneratePlan(ctx context.Context, userID, planID uuid.UUID) (*models.DocCreationPlan, *models.Document, *models.DocumentRevision, *models.DocumentChangeProposal, error) {
	var plan *models.DocCreationPlan
	var doc *models.Document
	var currentRevision *models.DocumentRevision
	var proposal models.DocumentChangeProposal
	var appliedRevision *models.DocumentRevision
	var agentResult *DocAgentResult

	if s.docAgentRunner != nil {
		req, err := s.prepareDocAgentRequest(userID, planID)
		if err != nil {
			return nil, nil, nil, nil, err
		}
		agentResult, err = s.docAgentRunner.RunDocCreation(ctx, *req)
		if err != nil {
			return nil, nil, nil, nil, err
		}
	}

	err := s.db.Transaction(func(tx *gorm.DB) error {
		foundPlan, err := s.findOwnedPlanWithDB(tx, userID, planID)
		if err != nil {
			return err
		}
		plan = foundPlan

		sourceProjectIDs, err := s.validateSourceProjectIDsWithDB(tx, userID, storedStringArray(plan.SourceProjectIDs))
		if err != nil {
			return err
		}
		plan.SourceProjectIDs = mustMarshalStrings(sourceProjectIDs)

		var template *templateVersionRecord
		if plan.DocumentTemplateVersionID != nil {
			template, err = s.findTemplateVersionWithDB(tx, userID, *plan.DocumentTemplateVersionID)
			if err != nil {
				return err
			}
		}

		diagramRefs, err := s.findDiagramReferencesWithDB(tx, userID, diagramSetIDsFromPlanJSON(plan.PlanJSON))
		if err != nil {
			return err
		}
		diagramSetIDs := diagramReferenceIDs(diagramRefs)
		diagramUsages := diagramUsagesForDiagramReferences(diagramRefs)

		if plan.TargetDocumentID == nil {
			created, initialRevision, err := s.createDocumentInTx(tx, userID, CreateDocumentRequest{
				Title: titleFromGoal(plan.Goal),
			})
			if err != nil {
				return err
			}
			doc = created
			currentRevision = initialRevision
			if err := tx.Model(plan).Updates(map[string]any{
				"target_document_id": doc.ID,
				"status":             models.DocCreationPlanStatusExecuted,
			}).Error; err != nil {
				return err
			}
			plan.TargetDocumentID = &doc.ID
			plan.Status = models.DocCreationPlanStatusExecuted
		} else {
			doc, err = s.findOwnedDocumentWithDB(tx, userID, *plan.TargetDocumentID)
			if err != nil {
				return err
			}
			currentRevision, err = s.findCurrentRevisionWithDB(tx, doc)
			if err != nil {
				return err
			}
			if err := tx.Model(plan).Update("status", models.DocCreationPlanStatusExecuted).Error; err != nil {
				return err
			}
			plan.Status = models.DocCreationPlanStatusExecuted
		}

		operation := operationTypeForIntent(plan.OperationIntent)
		preview := renderProposalPreview(plan, doc, operation, template, diagramRefs)
		var sessionID *uuid.UUID
		generatedBy := "doc_creation_rule_based"
		if agentResult != nil && agentResult.SessionID != uuid.Nil {
			sid := agentResult.SessionID
			sessionID = &sid
			generatedBy = "doc_creation_agent"
			if agentPreview := strings.TrimSpace(agentResult.PreviewMarkdown); agentPreview != "" {
				if operation != models.DocumentProposalOpReplaceRange {
					agentPreview = stripDocAgentConversationalPreamble(agentPreview)
				}
				preview = agentPreview
			}
		}
		evidenceRefs := generationEvidenceRefs(sourceProjectIDs, template, diagramSetIDs)
		// replace_range：preview 是"选区替换片段"，跳过整文后处理（否则会把图表块/
		// 引用脚注塞进一句话的替换里，splice 后污染选区）（codex 复审 P1）。
		if operation != models.DocumentProposalOpReplaceRange {
			preview = ensureDiagramBlocksInMarkdown(preview, diagramRefs)
			preview = ensureCitationFootnotesInMarkdown(preview, evidenceRefs)
		}
		patch := map[string]any{
			"operation_type":     operation,
			"goal":               plan.Goal,
			"plan_id":            plan.ID.String(),
			"source_project_ids": sourceProjectIDs,
			"diagram_set_ids":    diagramSetIDs,
			"diagram_usages":     diagramUsages,
			"namespace_chain":    proposalNamespaceChain(diagramSetIDs),
			"generated_by":       generatedBy,
			"generated_at":       time.Now().UTC().Format(time.RFC3339),
		}
		if sessionID != nil {
			patch["agent_session_id"] = sessionID.String()
			patch["agent_skill_slug"] = docCreationAgentSkillSlug
		}
		if template != nil {
			patch["document_template_version_id"] = template.ID.String()
			patch["document_template_id"] = template.TemplateID.String()
			patch["document_template_slug"] = template.TemplateSlug
			patch["document_template_name"] = template.TemplateName
			patch["document_template_version_no"] = template.VersionNo
		}
		proposalStatus := models.DocumentProposalStatusPending
		markdownPatch, patchedPreview, patchErr := buildMarkdownPatchForProposal(plan, doc, operation, preview, template, diagramRefs)
		patch["markdown_patch"] = markdownPatch
		if patchErr != nil {
			if !errors.Is(patchErr, ErrProposalConflict) {
				return patchErr
			}
			proposalStatus = models.DocumentProposalStatusConflicted
			patch["patch_status"] = models.DocumentProposalStatusConflicted
			patch["conflict_reason"] = "target section not found"
		} else {
			preview = patchedPreview
			patch["patch_status"] = "ready"
		}
		patchJSON := mustMarshalMap(patch)

		var baseRevisionID *uuid.UUID
		if currentRevision != nil {
			baseRevisionID = &currentRevision.ID
		}
		proposal = models.DocumentChangeProposal{
			DocumentID:      doc.ID,
			BaseRevisionID:  baseRevisionID,
			SessionID:       sessionID,
			PlanID:          &plan.ID,
			Status:          proposalStatus,
			OperationType:   operation,
			PatchJSON:       patchJSON,
			PreviewMarkdown: preview,
			Summary:         proposalSummary(plan, operation),
			EvidenceRefs:    evidenceRefs,
			CreatedBy:       userID,
		}
		if err := tx.Create(&proposal).Error; err != nil {
			return err
		}
		if err := s.persistTraceGraphForProposalWithDB(tx, userID, &proposal); err != nil {
			return err
		}

		if plan.ApplyMode == models.DocumentApplyModeAuto {
			appliedProposal, applied, appliedDoc, err := s.applyPendingProposalWithTx(
				tx,
				userID,
				proposal.ID,
				models.DocumentApplyModeAuto,
				models.DocumentRevisionChangeAgentAutoApply,
			)
			if err != nil {
				return err
			}
			proposal = *appliedProposal
			doc = appliedDoc
			appliedRevision = applied
		}

		return nil
	})
	if err != nil {
		return nil, nil, nil, nil, err
	}
	if appliedRevision != nil {
		currentRevision = appliedRevision
	}
	return plan, doc, currentRevision, &proposal, nil
}

// ApplyProposal accepts a pending proposal and writes the next document revision.
func (s *Service) ApplyProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, *models.DocumentRevision, *models.Document, error) {
	var proposal *models.DocumentChangeProposal
	var revision *models.DocumentRevision
	var doc *models.Document

	err := s.db.Transaction(func(tx *gorm.DB) error {
		foundProposal, appliedRevision, appliedDoc, err := s.applyPendingProposalWithTx(
			tx,
			userID,
			proposalID,
			models.DocumentApplyModeConfirm,
			models.DocumentRevisionChangeAgentSuggestion,
		)
		if err != nil {
			return err
		}
		proposal = foundProposal
		revision = appliedRevision
		doc = appliedDoc
		return nil
	})
	if err != nil {
		if errors.Is(err, ErrProposalConflict) {
			if markErr := s.markOwnedProposalConflicted(userID, proposalID); markErr != nil {
				return proposal, nil, doc, markErr
			}
		}
		return proposal, nil, doc, err
	}
	return proposal, revision, doc, nil
}

func (s *Service) markOwnedProposalConflicted(userID, proposalID uuid.UUID) error {
	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return err
	}
	if proposal.Status == models.DocumentProposalStatusConflicted {
		return nil
	}
	return s.db.Model(proposal).Update("status", models.DocumentProposalStatusConflicted).Error
}

func (s *Service) applyPendingProposalWithTx(
	tx *gorm.DB,
	userID, proposalID uuid.UUID,
	applyMode, changeKind string,
) (*models.DocumentChangeProposal, *models.DocumentRevision, *models.Document, error) {
	foundProposal, err := s.findOwnedProposalWithDB(tx, userID, proposalID)
	if err != nil {
		return nil, nil, nil, err
	}
	if foundProposal.Status != models.DocumentProposalStatusPending {
		return nil, nil, nil, ErrProposalFinalized
	}

	doc, err := s.findOwnedDocumentWithDB(tx, userID, foundProposal.DocumentID)
	if err != nil {
		return nil, nil, nil, err
	}
	if !sameUUIDPointer(foundProposal.BaseRevisionID, doc.CurrentRevisionID) {
		if uErr := tx.Model(foundProposal).Update("status", models.DocumentProposalStatusConflicted).Error; uErr != nil {
			return nil, nil, nil, uErr
		}
		foundProposal.Status = models.DocumentProposalStatusConflicted
		return nil, nil, nil, ErrProposalConflict
	}

	sourceProjectIDs, err := s.sourceProjectIDsForProposalWithDB(tx, userID, foundProposal)
	if err != nil {
		return nil, nil, nil, err
	}
	templateVersionID, err := s.templateVersionIDForProposalWithDB(tx, userID, foundProposal)
	if err != nil {
		return nil, nil, nil, err
	}
	diagramUsages, err := s.diagramUsagesForProposalWithDB(tx, userID, foundProposal)
	if err != nil {
		return nil, nil, nil, err
	}

	nextMarkdown, err := applyProposalMarkdownPatch(doc.Markdown, foundProposal.PatchJSON, foundProposal.PreviewMarkdown)
	if err != nil {
		if errors.Is(err, ErrProposalConflict) {
			if uErr := tx.Model(foundProposal).Update("status", models.DocumentProposalStatusConflicted).Error; uErr != nil {
				return nil, nil, nil, uErr
			}
			foundProposal.Status = models.DocumentProposalStatusConflicted
		}
		return nil, nil, nil, err
	}
	if strings.TrimSpace(nextMarkdown) == "" {
		return nil, nil, nil, ErrInvalidRequest
	}
	nextContent := doc.Content
	revision := models.DocumentRevision{
		DocumentID:                doc.ID,
		ParentRevisionID:          doc.CurrentRevisionID,
		MarkdownSnapshot:          nextMarkdown,
		ContentSnapshot:           nextContent,
		PatchJSON:                 foundProposal.PatchJSON,
		SessionID:                 foundProposal.SessionID,
		ProposalID:                &foundProposal.ID,
		DocumentTemplateVersionID: templateVersionID,
		SourceProjectIDs:          mustMarshalStrings(sourceProjectIDs),
		DiagramUsages:             diagramUsages,
		ChangeKind:                changeKind,
		ApplyMode:                 applyMode,
		Summary:                   foundProposal.Summary,
		CreatedBy:                 userID,
	}
	if err := tx.Create(&revision).Error; err != nil {
		return nil, nil, nil, err
	}
	if err := tx.Model(doc).Updates(map[string]any{
		"markdown":            nextMarkdown,
		"content":             nextContent,
		"word_count":          computeWordCount(nextMarkdown),
		"current_revision_id": revision.ID,
	}).Error; err != nil {
		return nil, nil, nil, err
	}
	if err := tx.Model(foundProposal).Updates(map[string]any{
		"status":              models.DocumentProposalStatusApplied,
		"applied_revision_id": revision.ID,
	}).Error; err != nil {
		return nil, nil, nil, err
	}
	foundProposal.Status = models.DocumentProposalStatusApplied
	foundProposal.AppliedRevisionID = &revision.ID
	if err := tx.First(doc, "id = ?", doc.ID).Error; err != nil {
		return nil, nil, nil, err
	}
	return foundProposal, &revision, doc, nil
}

// RejectProposal marks a pending proposal as rejected.
func (s *Service) RejectProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	proposal, err := s.findOwnedProposal(userID, proposalID)
	if err != nil {
		return nil, err
	}
	if proposal.Status != models.DocumentProposalStatusPending {
		return nil, ErrProposalFinalized
	}
	if err := s.db.Model(proposal).Update("status", models.DocumentProposalStatusRejected).Error; err != nil {
		return nil, err
	}
	proposal.Status = models.DocumentProposalStatusRejected
	return proposal, nil
}

// ListTemplates returns active template versions visible to the user.
// ListTemplates 列出对 userID 可见的写作范式版本（system + 自有）。
// q 可选：非空时按范式名称模糊搜索（@writing_paradigm 候选浮层用，ADR 0015 §A.3）。
func (s *Service) ListTemplates(userID uuid.UUID, q string) ([]templateVersionRecord, int64, error) {
	var records []templateVersionRecord
	query := s.db.Table("document_template_versions v").
		Select(`v.id, v.template_id, t.slug AS template_slug, t.name AS template_name,
			v.version_no, v.body_markdown, v.schema_version, v.paradigm_json,
			v.variables_schema, v.diagram_slots,
			v.sample_context, v.status, v.created_at, v.updated_at`).
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.status = ? AND t.status = ?", models.DocumentTemplateStatusActive, models.DocumentTemplateStatusActive).
		Scopes(assets.ScopeFor(assets.ScopeColumns{Table: "t", PublicValue: models.DocumentTemplateVisibilityPublic}).Visible(userID).PublishedPointerEquals("v.id").Gorm())
	if q = strings.TrimSpace(q); q != "" {
		query = query.Where("LOWER(t.name) LIKE ?", "%"+strings.ToLower(q)+"%")
	}
	err := query.
		Order("t.category ASC, t.name ASC, v.version_no DESC").
		Scan(&records).Error
	if err != nil {
		return nil, 0, err
	}
	return records, int64(len(records)), nil
}

func (s *Service) CreateTemplateFromDraft(ctx context.Context, userID, documentID uuid.UUID, req CreateTemplateFromDraftRequest) (*models.DocumentTemplate, templateVersionRecord, bool, []string, *models.DLPScanRun, []models.DLPFinding, error) {
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, templateVersionRecord{}, false, nil, nil, nil, ErrInvalidRequest
	}
	var template models.DocumentTemplate
	var version models.DocumentTemplateVersion
	var removedMarkers []string
	var dlpRun *models.DLPScanRun
	var dlpFindings []models.DLPFinding
	err := s.db.Transaction(func(tx *gorm.DB) error {
		doc, err := s.findOwnedDocumentWithDB(tx, userID, documentID)
		if err != nil {
			return err
		}
		markdown := strings.TrimSpace(doc.Markdown)
		var sourceRevisionID *uuid.UUID
		if req.RevisionID != nil && strings.TrimSpace(*req.RevisionID) != "" {
			revisionID, err := uuid.Parse(strings.TrimSpace(*req.RevisionID))
			if err != nil {
				return ErrInvalidRequest
			}
			revision, revisionDoc, err := s.findOwnedRevisionWithDB(tx, userID, revisionID)
			if err != nil {
				return err
			}
			if revisionDoc.ID != doc.ID {
				return ErrRevisionNotFound
			}
			markdown = strings.TrimSpace(revision.MarkdownSnapshot)
			sourceRevisionID = &revision.ID
		} else if doc.CurrentRevisionID != nil {
			revision, err := s.findCurrentRevisionWithDB(tx, doc)
			if err != nil {
				return err
			}
			if revision != nil {
				markdown = strings.TrimSpace(revision.MarkdownSnapshot)
				sourceRevisionID = &revision.ID
			}
		}
		body, markers := generalizeTemplateMarkdown(doc.Title, markdown, req.Sanitize)
		if strings.TrimSpace(body) == "" {
			return ErrInvalidRequest
		}
		removedMarkers = markers
		if req.Sanitize {
			run, findings, redacted, err := s.runAndPersistDLP(ctx, tx, userID, &doc.ID, sourceRevisionID, nil, nil, models.DLPScanScopeTemplateCreate, models.DLPScanModeRedact, body, map[string]any{
				"template_name": name,
				"template_slug": strings.TrimSpace(req.Slug),
			})
			if err != nil {
				return err
			}
			body = redacted
			dlpRun = run
			dlpFindings = findings
			for i := range findings {
				finding := findings[i]
				removedMarkers = appendUniqueString(removedMarkers, "dlp_"+finding.FindingType)
			}
		}
		baseSlug := slugifyTemplateSlug(firstNonEmpty(req.Slug, name))
		slug, err := s.uniqueTemplateSlugWithDB(tx, baseSlug)
		if err != nil {
			return err
		}
		templateID := uuid.New()
		versionID := uuid.New()
		template = models.DocumentTemplate{
			ID:          templateID,
			Slug:        slug,
			Name:        truncateString(name, 255),
			Description: strings.TrimSpace(req.Description),
			Category:    "workbench-doc",
			Tags:        normalizeTags(append([]string{"workbench-doc", "generated-template"}, req.Tags...)),
			Visibility:  models.DocumentTemplateVisibilityPrivate,
			OwnerID:     userID,
			Status:      models.DocumentTemplateStatusActive,
		}
		if err := tx.Create(&template).Error; err != nil {
			return err
		}
		version = models.DocumentTemplateVersion{
			ID:              versionID,
			TemplateID:      templateID,
			VersionNo:       1,
			BodyMarkdown:    body,
			VariablesSchema: `{"title":{"type":"string"},"goal":{"type":"string"}}`,
			DiagramSlots:    "[]",
			SampleContext: mustMarshalMap(map[string]any{
				"source":      "workbench_doc",
				"document_id": doc.ID.String(),
				"sanitized":   req.Sanitize,
			}),
			Status:    models.DocumentTemplateStatusActive,
			CreatedBy: &userID,
		}
		if err := tx.Create(&version).Error; err != nil {
			return err
		}
		if err := tx.Model(&template).Update("default_version_id", version.ID).Error; err != nil {
			return err
		}
		template.DefaultVersionID = &version.ID
		return nil
	})
	if err != nil {
		return nil, templateVersionRecord{}, false, nil, nil, nil, err
	}
	record := templateVersionRecord{
		ID:              version.ID,
		TemplateID:      version.TemplateID,
		TemplateSlug:    template.Slug,
		TemplateName:    template.Name,
		VersionNo:       version.VersionNo,
		BodyMarkdown:    version.BodyMarkdown,
		SchemaVersion:   version.SchemaVersion,
		ParadigmJSON:    version.ParadigmJSON,
		VariablesSchema: version.VariablesSchema,
		DiagramSlots:    version.DiagramSlots,
		SampleContext:   version.SampleContext,
		Status:          version.Status,
		CreatedAt:       version.CreatedAt,
		UpdatedAt:       version.UpdatedAt,
	}
	return &template, record, req.Sanitize, removedMarkers, dlpRun, dlpFindings, nil
}

func (s *Service) ScanDraftDLP(ctx context.Context, userID, documentID uuid.UUID, req DLPScanDraftRequest) (*models.DLPScanRun, []models.DLPFinding, string, error) {
	var run *models.DLPScanRun
	var findings []models.DLPFinding
	var redactedMarkdown string
	err := s.db.Transaction(func(tx *gorm.DB) error {
		doc, revision, markdown, err := s.draftMarkdownForDLPWithDB(tx, userID, documentID, req.RevisionID, false)
		if err != nil {
			return err
		}
		var revisionID *uuid.UUID
		if revision != nil {
			revisionID = &revision.ID
		}
		run, findings, redactedMarkdown, err = s.runAndPersistDLP(ctx, tx, userID, &doc.ID, revisionID, nil, nil, models.DLPScanScopeDraft, models.DLPScanModeScan, markdown, map[string]any{
			"request_mode": strings.TrimSpace(req.Mode),
		})
		return err
	})
	if err != nil {
		return nil, nil, "", err
	}
	return run, findings, redactedMarkdown, nil
}

func (s *Service) RedactDraftDLP(ctx context.Context, userID, documentID uuid.UUID, req DLPRedactDraftRequest) (*models.DLPScanRun, []models.DLPFinding, string, *models.DocumentRevision, error) {
	var run *models.DLPScanRun
	var findings []models.DLPFinding
	var redactedMarkdown string
	var appliedRevision *models.DocumentRevision
	err := s.db.Transaction(func(tx *gorm.DB) error {
		doc, revision, markdown, err := s.draftMarkdownForDLPWithDB(tx, userID, documentID, req.RevisionID, true)
		if err != nil {
			return err
		}
		var revisionID *uuid.UUID
		if revision != nil {
			revisionID = &revision.ID
		}
		run, findings, redactedMarkdown, err = s.runAndPersistDLP(ctx, tx, userID, &doc.ID, revisionID, nil, nil, models.DLPScanScopeDraft, models.DLPScanModeRedact, markdown, map[string]any{
			"request_mode": strings.TrimSpace(req.Mode),
			"apply":        req.Apply,
		})
		if err != nil {
			return err
		}
		if !req.Apply {
			return nil
		}
		summary := strings.TrimSpace(req.Summary)
		if summary == "" {
			summary = "DLP 脱敏"
		}
		nextRevision := models.DocumentRevision{
			DocumentID:       doc.ID,
			ParentRevisionID: doc.CurrentRevisionID,
			MarkdownSnapshot: redactedMarkdown,
			ContentSnapshot:  doc.Content,
			PatchJSON: marshalTraceJSON(map[string]any{
				"source":      "dlp_redaction",
				"scan_run_id": run.ID.String(),
			}),
			SourceProjectIDs: "[]",
			DiagramUsages:    "[]",
			ChangeKind:       models.DocumentRevisionChangeManual,
			ApplyMode:        models.DocumentApplyModeConfirm,
			Summary:          summary,
			CreatedBy:        userID,
		}
		if err := tx.Create(&nextRevision).Error; err != nil {
			return err
		}
		if err := tx.Model(doc).Updates(map[string]any{
			"markdown":            redactedMarkdown,
			"word_count":          computeWordCount(redactedMarkdown),
			"current_revision_id": nextRevision.ID,
		}).Error; err != nil {
			return err
		}
		appliedRevision = &nextRevision
		return nil
	})
	if err != nil {
		return nil, nil, "", nil, err
	}
	return run, findings, redactedMarkdown, appliedRevision, nil
}

func (s *Service) draftMarkdownForDLPWithDB(tx *gorm.DB, userID, documentID uuid.UUID, revisionID *string, requireEditable bool) (*models.Document, *models.DocumentRevision, string, error) {
	var doc *models.Document
	var err error
	if requireEditable {
		doc, err = s.findEditableDocumentWithDB(tx, userID, documentID)
	} else {
		doc, err = s.findReadableDocumentWithDB(tx, userID, documentID)
	}
	if err != nil {
		return nil, nil, "", err
	}

	if revisionID != nil && strings.TrimSpace(*revisionID) != "" {
		parsedRevisionID, err := uuid.Parse(strings.TrimSpace(*revisionID))
		if err != nil {
			return nil, nil, "", ErrInvalidRequest
		}
		var revision models.DocumentRevision
		err = tx.Where("id = ? AND document_id = ?", parsedRevisionID, doc.ID).First(&revision).Error
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, nil, "", ErrRevisionNotFound
			}
			return nil, nil, "", err
		}
		return doc, &revision, strings.TrimSpace(revision.MarkdownSnapshot), nil
	}

	revision, err := s.findCurrentRevisionWithDB(tx, doc)
	if err != nil {
		return nil, nil, "", err
	}
	if revision != nil {
		return doc, revision, strings.TrimSpace(revision.MarkdownSnapshot), nil
	}
	return doc, nil, strings.TrimSpace(doc.Markdown), nil
}

func (s *Service) runAndPersistDLP(
	ctx context.Context,
	tx *gorm.DB,
	userID uuid.UUID,
	documentID, revisionID, proposalID, planID *uuid.UUID,
	scope, mode, markdown string,
	metadata map[string]any,
) (*models.DLPScanRun, []models.DLPFinding, string, error) {
	if s.dlpScanner == nil {
		s.dlpScanner = newDefaultDocumentDLPScanner()
	}
	if metadata == nil {
		metadata = map[string]any{}
	}
	metadata["semantic_reviewer_status"] = s.dlpScanner.ReviewerStatus()
	result, err := s.dlpScanner.Redact(ctx, DocumentDLPScanRequest{
		Text:  markdown,
		Scope: scope,
		Mode:  mode,
	})
	if err != nil {
		return nil, nil, "", err
	}
	high, medium, low := dlpSeverityCounts(result.Findings)
	run := models.DLPScanRun{
		ID:            uuid.New(),
		UserID:        userID,
		DocumentID:    documentID,
		RevisionID:    revisionID,
		ProposalID:    proposalID,
		PlanID:        planID,
		Scope:         scope,
		Mode:          mode,
		Status:        models.DLPScanStatusCompleted,
		InputHash:     result.InputHash,
		RedactedHash:  result.RedactedHash,
		FindingsCount: len(result.Findings),
		HighCount:     high,
		MediumCount:   medium,
		LowCount:      low,
		PolicyJSON:    result.PolicyJSON,
		MetadataJSON:  marshalTraceJSON(metadata),
	}
	if err := tx.Create(&run).Error; err != nil {
		return nil, nil, "", err
	}
	findings := make([]models.DLPFinding, 0, len(result.Findings))
	for i := range result.Findings {
		finding := result.Findings[i]
		record := models.DLPFinding{
			ID:              uuid.New(),
			ScanRunID:       run.ID,
			UserID:          userID,
			FindingType:     finding.Type,
			Detector:        finding.Detector,
			Severity:        finding.Severity,
			Label:           finding.Label,
			StartOffset:     finding.StartOffset,
			EndOffset:       finding.EndOffset,
			LineNumber:      finding.LineNumber,
			Replacement:     finding.Replacement,
			RedactedPreview: finding.RedactedPreview,
			EvidenceHash:    finding.EvidenceHash,
			MetadataJSON:    marshalTraceJSON(finding.Metadata),
		}
		if err := tx.Create(&record).Error; err != nil {
			return nil, nil, "", err
		}
		findings = append(findings, record)
	}
	return &run, findings, result.RedactedText, nil
}

func dlpSeverityCounts(findings []DocumentDLPFinding) (int, int, int) {
	high, medium, low := 0, 0, 0
	for i := range findings {
		finding := findings[i]
		switch finding.Severity {
		case DocumentDLPSeverityHigh:
			high++
		case DocumentDLPSeverityMedium:
			medium++
		case DocumentDLPSeverityLow:
			low++
		}
	}
	return high, medium, low
}

func (s *Service) createDocumentInTx(tx *gorm.DB, userID uuid.UUID, req CreateDocumentRequest) (*models.Document, *models.DocumentRevision, error) {
	collection, err := s.ensureCreationDraftsCollection(tx, userID)
	if err != nil {
		return nil, nil, err
	}

	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = "无标题文档"
	}
	content, err := normalizeJSON(req.Content, "{}")
	if err != nil {
		return nil, nil, ErrInvalidRequest
	}
	doc := models.Document{
		CollectionID: collection.ID,
		OwnerID:      userID,
		Visibility:   models.DocumentVisibilityPrivate,
		Title:        truncateString(title, 512),
		Tags:         normalizeTags(req.Tags),
		Content:      content,
		Markdown:     req.Markdown,
		Attachments:  "{}",
		WordCount:    computeWordCount(req.Markdown),
		CreatedBy:    userID,
	}
	if err := tx.Create(&doc).Error; err != nil {
		return nil, nil, err
	}
	revision := models.DocumentRevision{
		DocumentID:       doc.ID,
		MarkdownSnapshot: doc.Markdown,
		ContentSnapshot:  doc.Content,
		PatchJSON:        "{}",
		SourceProjectIDs: "[]",
		DiagramUsages:    "[]",
		ChangeKind:       models.DocumentRevisionChangeInitial,
		ApplyMode:        models.DocumentApplyModeConfirm,
		Summary:          "创建文档",
		CreatedBy:        userID,
	}
	if err := tx.Create(&revision).Error; err != nil {
		return nil, nil, err
	}
	if err := tx.Model(&doc).Update("current_revision_id", revision.ID).Error; err != nil {
		return nil, nil, err
	}
	doc.CurrentRevisionID = &revision.ID
	return &doc, &revision, nil
}

func (s *Service) uniqueTemplateSlugWithDB(db *gorm.DB, baseSlug string) (string, error) {
	baseSlug = slugifyTemplateSlug(baseSlug)
	for index := 0; index < 100; index++ {
		candidate := baseSlug
		if index > 0 {
			candidate = fmt.Sprintf("%s-%d", baseSlug, index+1)
		}
		var count int64
		if err := db.Model(&models.DocumentTemplate{}).Where("slug = ?", candidate).Count(&count).Error; err != nil {
			return "", err
		}
		if count == 0 {
			return candidate, nil
		}
	}
	return "", ErrInvalidRequest
}

func generalizeTemplateMarkdown(documentTitle, markdown string, sanitize bool) (string, []string) {
	body := strings.TrimSpace(markdown)
	if body == "" {
		body = "# " + strings.TrimSpace(documentTitle)
	}
	body = replaceFirstH1WithTemplateTitle(body)
	removedMarkers := []string{}
	if sanitize {
		body, removedMarkers = sanitizeWorkbenchTemplateMarkdown(body)
	}
	return strings.TrimSpace(body), removedMarkers
}

func replaceFirstH1WithTemplateTitle(markdown string) string {
	lines := strings.Split(strings.TrimSpace(markdown), "\n")
	for i, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "# ") {
			lines[i] = "# {{ title }}"
			return strings.Join(lines, "\n")
		}
	}
	return "# {{ title }}\n\n" + strings.TrimSpace(markdown)
}

func sanitizeWorkbenchTemplateMarkdown(markdown string) (string, []string) {
	lines := strings.Split(markdown, "\n")
	out := make([]string, 0, len(lines))
	removed := []string{}
	skippingCitationSection := false
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "## ") && trimmed != "## 引用与证据" {
			skippingCitationSection = false
		}
		if trimmed == "## 引用与证据" {
			skippingCitationSection = true
			removed = appendUniqueString(removed, "citation_section")
			continue
		}
		if skippingCitationSection {
			continue
		}
		if strings.Contains(trimmed, "workbench-doc-diagram:") {
			removed = appendUniqueString(removed, "diagram_marker")
			continue
		}
		if strings.HasPrefix(trimmed, "[^wd-") && strings.Contains(trimmed, "]:") {
			removed = appendUniqueString(removed, "citation_footnote")
			continue
		}
		cleaned := templateCitationMarkerPattern.ReplaceAllString(line, "")
		if cleaned != line {
			removed = appendUniqueString(removed, "citation_marker")
		}
		uuidCleaned := templateUUIDPattern.ReplaceAllString(cleaned, "{{ project_or_asset_id }}")
		if uuidCleaned != cleaned {
			removed = appendUniqueString(removed, "uuid")
		}
		out = append(out, strings.TrimRight(uuidCleaned, " "))
	}
	return strings.TrimSpace(strings.Join(out, "\n")), removed
}

func slugifyTemplateSlug(value string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	var b strings.Builder
	lastDash := false
	for _, r := range value {
		switch {
		case r >= 'a' && r <= 'z':
			b.WriteRune(r)
			lastDash = false
		case r >= '0' && r <= '9':
			b.WriteRune(r)
			lastDash = false
		case !lastDash:
			b.WriteRune('-')
			lastDash = true
		}
	}
	slug := strings.Trim(b.String(), "-")
	if slug == "" {
		slug = "workbench-doc-template"
	}
	if len(slug) > 120 {
		slug = strings.Trim(slug[:120], "-")
	}
	if slug == "" {
		return "workbench-doc-template"
	}
	return slug
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return value
		}
	}
	return ""
}

func appendUniqueString(values []string, value string) []string {
	for _, existing := range values {
		if existing == value {
			return values
		}
	}
	return append(values, value)
}

func (s *Service) findOwnedDocument(userID, documentID uuid.UUID) (*models.Document, error) {
	return s.findOwnedDocumentWithDB(s.db, userID, documentID)
}

func (s *Service) findOwnedDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := db.Where("id = ?", documentID).
		Scopes(assets.Scope("").Own(userID).Gorm()).
		First(&doc).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return &doc, nil
}

func (s *Service) findReadableDocument(userID, documentID uuid.UUID) (*models.Document, error) {
	return s.findReadableDocumentWithDB(s.db, userID, documentID)
}

func (s *Service) findReadableDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := db.Table("documents").
		Select("documents.*").
		Joins("LEFT JOIN document_collaborators dco ON dco.document_id = documents.id AND dco.user_id = ?", userID).
		Where("documents.id = ? AND (documents.owner_id = ? OR dco.user_id IS NOT NULL)", documentID, userID).
		First(&doc).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return &doc, nil
}

func (s *Service) findEditableDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	if doc, err := s.findOwnedDocumentWithDB(db, userID, documentID); err == nil {
		return doc, nil
	} else if !errors.Is(err, ErrDocumentNotFound) {
		return nil, err
	}

	var role string
	err := db.Model(&models.DocumentCollaborator{}).
		Select("role").
		Where("document_id = ? AND user_id = ?", documentID, userID).
		Scan(&role).Error
	if err != nil {
		return nil, err
	}
	if role != models.DocumentCollaboratorEditor && role != models.DocumentCollaboratorOwner {
		return nil, ErrForbidden
	}
	return s.findReadableDocumentWithDB(db, userID, documentID)
}

func (s *Service) ListCollaborators(userID, documentID uuid.UUID) ([]models.DocumentCollaborator, error) {
	if _, err := s.findReadableDocument(userID, documentID); err != nil {
		return nil, err
	}
	var collaborators []models.DocumentCollaborator
	if err := s.db.Where("document_id = ?", documentID).Order("created_at ASC").Find(&collaborators).Error; err != nil {
		return nil, err
	}
	return collaborators, nil
}

func (s *Service) AddCollaborator(userID, documentID uuid.UUID, req UpsertCollaboratorRequest) (*models.DocumentCollaborator, error) {
	if _, err := s.findOwnedDocument(userID, documentID); err != nil {
		return nil, err
	}
	collaboratorUserID, err := uuid.Parse(strings.TrimSpace(req.UserID))
	if err != nil || collaboratorUserID == userID {
		return nil, ErrInvalidRequest
	}
	var user models.User
	if err := s.db.First(&user, "id = ?", collaboratorUserID).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidRequest
		}
		return nil, err
	}
	role := normalizeCollaboratorRole(req.Role)
	collaborator := models.DocumentCollaborator{
		DocumentID: documentID,
		UserID:     collaboratorUserID,
		Role:       role,
	}
	err = s.db.Where("document_id = ? AND user_id = ?", documentID, collaboratorUserID).
		Assign(models.DocumentCollaborator{Role: role}).
		FirstOrCreate(&collaborator).Error
	if err != nil {
		return nil, err
	}
	return &collaborator, nil
}

func (s *Service) RemoveCollaborator(userID, documentID, collaboratorUserID uuid.UUID) error {
	if _, err := s.findOwnedDocument(userID, documentID); err != nil {
		return err
	}
	return s.db.Where("document_id = ? AND user_id = ?", documentID, collaboratorUserID).Delete(&models.DocumentCollaborator{}).Error
}

func (s *Service) findCurrentRevision(doc *models.Document) (*models.DocumentRevision, error) {
	return s.findCurrentRevisionWithDB(s.db, doc)
}

func (s *Service) findCurrentRevisionWithDB(db *gorm.DB, doc *models.Document) (*models.DocumentRevision, error) {
	if doc == nil || doc.CurrentRevisionID == nil {
		return nil, nil
	}
	var revision models.DocumentRevision
	err := db.Where("id = ? AND document_id = ?", *doc.CurrentRevisionID, doc.ID).First(&revision).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &revision, nil
}

func (s *Service) findOwnedPlan(userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	return s.findOwnedPlanWithDB(s.db, userID, planID)
}

func (s *Service) findOwnedPlanWithDB(db *gorm.DB, userID, planID uuid.UUID) (*models.DocCreationPlan, error) {
	var plan models.DocCreationPlan
	err := db.Where("id = ? AND user_id = ?", planID, userID).First(&plan).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPlanNotFound
		}
		return nil, err
	}
	return &plan, nil
}

func (s *Service) findOwnedPreset(userID, presetID uuid.UUID) (*models.DocCreationPreset, error) {
	var preset models.DocCreationPreset
	err := s.db.Where("id = ? AND user_id = ?", presetID, userID).First(&preset).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrPresetNotFound
		}
		return nil, err
	}
	return &preset, nil
}

func (s *Service) findOwnedProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	return s.findOwnedProposalWithDB(s.db, userID, proposalID)
}

func (s *Service) findOwnedProposalWithDB(db *gorm.DB, userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	var proposal models.DocumentChangeProposal
	err := db.Joins("JOIN documents d ON d.id = document_change_proposals.document_id").
		Where("document_change_proposals.id = ? AND d.owner_id = ?", proposalID, userID).
		First(&proposal).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProposalNotFound
		}
		return nil, err
	}
	return &proposal, nil
}

func (s *Service) findOwnedRevisionWithDB(db *gorm.DB, userID, revisionID uuid.UUID) (*models.DocumentRevision, *models.Document, error) {
	var revision models.DocumentRevision
	err := db.First(&revision, "id = ?", revisionID).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrRevisionNotFound
		}
		return nil, nil, err
	}

	document, err := s.findOwnedDocumentWithDB(db, userID, revision.DocumentID)
	if err != nil {
		return nil, nil, err
	}
	return &revision, document, nil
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

func (s *Service) sourceProjectIDsForProposalWithDB(db *gorm.DB, userID uuid.UUID, proposal *models.DocumentChangeProposal) ([]string, error) {
	if proposal == nil {
		return []string{}, nil
	}

	sourceProjectIDs := sourceProjectIDsFromPatch(proposal.PatchJSON)
	if len(sourceProjectIDs) == 0 && proposal.PlanID != nil {
		var plan models.DocCreationPlan
		err := db.Where("id = ? AND user_id = ?", *proposal.PlanID, userID).First(&plan).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
		if err == nil {
			sourceProjectIDs = storedStringArray(plan.SourceProjectIDs)
		}
	}
	if len(sourceProjectIDs) == 0 {
		return []string{}, nil
	}
	return s.validateSourceProjectIDsWithDB(db, userID, sourceProjectIDs)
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

func (s *Service) templateVersionIDForProposalWithDB(db *gorm.DB, userID uuid.UUID, proposal *models.DocumentChangeProposal) (*uuid.UUID, error) {
	if proposal == nil {
		return nil, nil
	}

	templateVersionID, err := templateVersionIDFromPatch(proposal.PatchJSON)
	if err != nil {
		return nil, err
	}
	if templateVersionID != nil {
		found, err := s.findTemplateVersionWithDB(db, userID, *templateVersionID)
		if err != nil {
			return nil, err
		}
		id := found.ID
		return &id, nil
	}
	if proposal.PlanID == nil {
		return nil, nil
	}

	var plan models.DocCreationPlan
	err = db.Where("id = ? AND user_id = ?", *proposal.PlanID, userID).First(&plan).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	if plan.DocumentTemplateVersionID == nil {
		return nil, nil
	}
	found, err := s.findTemplateVersionWithDB(db, userID, *plan.DocumentTemplateVersionID)
	if err != nil {
		return nil, err
	}
	id := found.ID
	return &id, nil
}

func (s *Service) diagramUsagesForProposalWithDB(db *gorm.DB, userID uuid.UUID, proposal *models.DocumentChangeProposal) (string, error) {
	if proposal == nil {
		return "[]", nil
	}

	diagramSetIDs := diagramSetIDsFromPatch(proposal.PatchJSON)
	if len(diagramSetIDs) == 0 && proposal.PlanID != nil {
		var plan models.DocCreationPlan
		err := db.Where("id = ? AND user_id = ?", *proposal.PlanID, userID).First(&plan).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return "", err
		}
		if err == nil {
			diagramSetIDs = diagramSetIDsFromPlanJSON(plan.PlanJSON)
		}
	}
	if len(diagramSetIDs) == 0 {
		return "[]", nil
	}
	diagramRefs, err := s.findDiagramReferencesWithDB(db, userID, diagramSetIDs)
	if err != nil {
		return "", err
	}
	return mustMarshalValue(diagramUsagesForDiagramReferences(diagramRefs), "[]"), nil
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

func normalizeCollaboratorRole(value string) string {
	switch strings.TrimSpace(value) {
	case models.DocumentCollaboratorViewer:
		return models.DocumentCollaboratorViewer
	case models.DocumentCollaboratorCommenter:
		return models.DocumentCollaboratorCommenter
	case models.DocumentCollaboratorOwner:
		return models.DocumentCollaboratorOwner
	default:
		return models.DocumentCollaboratorEditor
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

const (
	markdownPatchFormatV1 = "markdown_ast_v1"
	docCreationRuleStub   = "这是 Doc Creation MVP 生成的可审查草稿占位。后续 agent 接入后，这里会替换为带来源证据、推理过程与结构化 patch 的正式内容。"
)

type markdownPatchDocument struct {
	Format     string                   `json:"format"`
	Operations []markdownPatchOperation `json:"operations"`
}

type markdownPatchOperation struct {
	Op       string       `json:"op"`
	Heading  string       `json:"heading,omitempty"`
	Markdown string       `json:"markdown"`
	Anchor   *rangeAnchor `json:"anchor,omitempty"`
}

// rangeAnchor 用 text-context 锚定选区（不存前端 offset，避开 UTF-16/byte 坑）。
type rangeAnchor struct {
	SelectedText string `json:"selected_text"`
	Prefix       string `json:"prefix,omitempty"`
	Suffix       string `json:"suffix,omitempty"`
}

// planSelectionAnchor 从 plan_json.selection_anchor 解析。
type planSelectionAnchor struct {
	SelectionAnchor *struct {
		SelectedText string `json:"selected_text"`
		Prefix       string `json:"prefix"`
		Suffix       string `json:"suffix"`
	} `json:"selection_anchor"`
}

// resolveTextAnchor 在 markdown 上用 selected_text + prefix/suffix 唯一定位选区 byte range。
// 返回 [start,end)；0 个或多个匹配均报冲突（不猜）。
func resolveTextAnchor(markdown string, a rangeAnchor) (int, int, error) {
	sel := a.SelectedText
	if sel == "" {
		return 0, 0, ErrProposalConflict
	}
	var matches [][2]int
	from := 0
	for {
		i := strings.Index(markdown[from:], sel)
		if i < 0 {
			break
		}
		start := from + i
		end := start + len(sel)
		prefixOK := a.Prefix == "" || strings.HasSuffix(markdown[:start], a.Prefix)
		suffixOK := a.Suffix == "" || strings.HasPrefix(markdown[end:], a.Suffix)
		if prefixOK && suffixOK {
			matches = append(matches, [2]int{start, end})
		}
		from = start + 1
	}
	if len(matches) != 1 {
		return 0, 0, ErrProposalConflict // 0=unresolved / >1=ambiguous，均交用户重选
	}
	return matches[0][0], matches[0][1], nil
}

func spliceText(markdown string, start, end int, replacement string) string {
	if start < 0 || end > len(markdown) || start > end {
		return markdown
	}
	return markdown[:start] + replacement + markdown[end:]
}

// rangeReplacementOverreach 兜底：agent 输出疑似整篇/把上下文带了出来 → 视为越界。
// 注意：prefix/suffix 可能是 "\n" 之类短/空白串，多行替换必然包含它们；只有当
// 上下文是"足够长的非空白片段"且被整段包含时才判越界，否则会误杀正常多行替换。
func rangeReplacementOverreach(replacement string, a rangeAnchor) bool {
	if isSubstantialContext(a.Prefix) && strings.Contains(replacement, a.Prefix) {
		return true
	}
	if isSubstantialContext(a.Suffix) && strings.Contains(replacement, a.Suffix) {
		return true
	}
	return len(replacement) > len(a.SelectedText)*30+512
}

// isSubstantialContext：非空白内容 ≥ 12 字符才算"实质上下文"，避免 "\n"/短前缀误判。
func isSubstantialContext(s string) bool {
	return len([]rune(strings.TrimSpace(s))) >= 12
}

func parsePlanSelectionAnchor(planJSON string) *rangeAnchor {
	raw := strings.TrimSpace(planJSON)
	if raw == "" {
		return nil
	}
	var p planSelectionAnchor
	if err := json.Unmarshal([]byte(raw), &p); err != nil || p.SelectionAnchor == nil {
		return nil
	}
	if strings.TrimSpace(p.SelectionAnchor.SelectedText) == "" {
		return nil
	}
	return &rangeAnchor{
		SelectedText: p.SelectionAnchor.SelectedText,
		Prefix:       p.SelectionAnchor.Prefix,
		Suffix:       p.SelectionAnchor.Suffix,
	}
}

func buildMarkdownPatchForProposal(
	plan *models.DocCreationPlan,
	doc *models.Document,
	operation string,
	preview string,
	template *templateVersionRecord,
	diagramRefs []diagramReference,
) (markdownPatchDocument, string, error) {
	baseMarkdown := ""
	if doc != nil {
		baseMarkdown = doc.Markdown
	}
	goal := strings.TrimSpace(plan.Goal)
	if goal == "" {
		goal = "修改建议"
	}

	var op markdownPatchOperation
	switch operation {
	case models.DocumentProposalOpAppendSection:
		sectionMarkdown := appendSectionMarkdownFromPreview(baseMarkdown, preview)
		if sectionMarkdown == "" {
			sectionMarkdown = ensureSectionMarkdown(goal, preview)
		}
		op = markdownPatchOperation{
			Op:       models.DocumentProposalOpAppendSection,
			Heading:  goal,
			Markdown: sectionMarkdown,
		}
	case models.DocumentProposalOpReplaceSection:
		sectionMarkdown := extractMarkdownSectionByHeading(preview, goal)
		if sectionMarkdown == "" {
			sectionMarkdown = renderProposalSectionMarkdown(plan, template, diagramRefs)
		}
		op = markdownPatchOperation{
			Op:       models.DocumentProposalOpReplaceSection,
			Heading:  goal,
			Markdown: sectionMarkdown,
		}
	case models.DocumentProposalOpReplaceRange:
		// agent 输出当作"选区替换片段"；范围由 plan_json.selection_anchor 锚定（后端拥有）
		anchor := parsePlanSelectionAnchor(plan.PlanJSON)
		replacement := strings.TrimSpace(preview)
		op = markdownPatchOperation{
			Op:       models.DocumentProposalOpReplaceRange,
			Markdown: replacement,
			Anchor:   anchor,
		}
		// 越界兜底：无锚点 / agent 输出疑似整篇或包裹前后文 → 冲突，交用户重选
		if anchor == nil || rangeReplacementOverreach(replacement, *anchor) {
			patch := markdownPatchDocument{Format: markdownPatchFormatV1, Operations: []markdownPatchOperation{op}}
			return patch, preview, ErrProposalConflict
		}
	default:
		op = markdownPatchOperation{
			Op:       models.DocumentProposalOpReplaceDocument,
			Markdown: strings.TrimSpace(preview),
		}
	}

	patch := markdownPatchDocument{
		Format:     markdownPatchFormatV1,
		Operations: []markdownPatchOperation{op},
	}
	nextMarkdown, err := applyMarkdownPatchDocument(baseMarkdown, patch)
	if err != nil {
		return patch, preview, err
	}
	return patch, nextMarkdown, nil
}

func applyProposalMarkdownPatch(baseMarkdown, patchJSON, previewMarkdown string) (string, error) {
	patch, ok, err := markdownPatchFromPatchJSON(patchJSON)
	if err != nil {
		return "", err
	}
	if !ok {
		return previewMarkdown, nil
	}
	return applyMarkdownPatchDocument(baseMarkdown, *patch)
}

func stripDocAgentConversationalPreamble(markdown string) string {
	trimmed := strings.TrimSpace(markdown)
	if trimmed == "" || !hasDocAgentConversationalPreamble(trimmed) {
		return trimmed
	}

	lines := splitMarkdownLines(trimmed)
	for i, line := range lines {
		if _, _, ok := parseATXHeading(line); ok {
			return strings.TrimSpace(strings.Join(lines[i:], "\n"))
		}
	}
	return trimmed
}

func hasDocAgentConversationalPreamble(markdown string) bool {
	trimmed := strings.TrimSpace(markdown)
	if trimmed == "" || strings.HasPrefix(trimmed, "#") {
		return false
	}
	first := trimmed
	if idx := strings.Index(first, "\n\n"); idx >= 0 {
		first = first[:idx]
	}
	first = truncateString(first, 600)
	lower := strings.ToLower(first)
	for _, prefix := range []string{
		"好的", "好，", "好,", "当然", "没问题", "遵照您的指示", "以下是", "下面是",
		"sure", "certainly", "here is", "here's", "i will", "i'll",
	} {
		if strings.HasPrefix(lower, strings.ToLower(prefix)) {
			return true
		}
	}
	return strings.Contains(first, "我将") &&
		(strings.Contains(first, "遵照") || strings.Contains(first, "根据您") || strings.Contains(first, "作为"))
}

func markdownPatchFromPatchJSON(raw string) (*markdownPatchDocument, bool, error) {
	var payload struct {
		MarkdownPatch *markdownPatchDocument `json:"markdown_patch"`
	}
	if err := json.Unmarshal([]byte(raw), &payload); err != nil {
		return nil, false, ErrInvalidRequest
	}
	if payload.MarkdownPatch == nil {
		return nil, false, nil
	}
	if payload.MarkdownPatch.Format != markdownPatchFormatV1 || len(payload.MarkdownPatch.Operations) == 0 {
		return nil, false, nil
	}
	return payload.MarkdownPatch, true, nil
}

func applyMarkdownPatchDocument(baseMarkdown string, patch markdownPatchDocument) (string, error) {
	// replace_range（byte-preserving，codex 复审 P0）：在原始 base 上 splice，
	// 不做全局 TrimSpace（否则会改动选区外字节/首尾空白），只 trim 替换片段。
	if len(patch.Operations) == 1 && patch.Operations[0].Op == models.DocumentProposalOpReplaceRange {
		op := patch.Operations[0]
		if op.Anchor == nil {
			return "", ErrProposalConflict
		}
		start, end, err := resolveTextAnchor(baseMarkdown, *op.Anchor)
		if err != nil {
			return "", err
		}
		return spliceText(baseMarkdown, start, end, strings.TrimSpace(op.Markdown)), nil
	}
	next := strings.TrimSpace(baseMarkdown)
	for _, op := range patch.Operations {
		markdown := strings.TrimSpace(op.Markdown)
		switch op.Op {
		case models.DocumentProposalOpReplaceDocument:
			next = markdown
		case models.DocumentProposalOpAppendSection:
			if next == "" {
				next = markdown
			} else if markdown != "" {
				next = strings.TrimRight(next, "\n") + "\n\n" + markdown
			}
		case models.DocumentProposalOpReplaceSection:
			replaced, ok := replaceMarkdownSection(next, op.Heading, markdown)
			if !ok {
				return "", ErrProposalConflict
			}
			next = replaced
		case models.DocumentProposalOpReplaceRange:
			if op.Anchor == nil {
				return "", ErrProposalConflict
			}
			// 在当前 markdown 上重解析锚点（base 一致才会唯一匹配）；splice 选区
			start, end, err := resolveTextAnchor(next, *op.Anchor)
			if err != nil {
				return "", err
			}
			next = spliceText(next, start, end, markdown)
		default:
			return "", ErrInvalidRequest
		}
	}
	return next, nil
}

func appendSectionMarkdownFromPreview(baseMarkdown, preview string) string {
	base := strings.TrimSpace(baseMarkdown)
	full := strings.TrimSpace(preview)
	if base == "" || full == "" || !strings.HasPrefix(full, base) {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(full, base))
}

func ensureSectionMarkdown(heading, markdown string) string {
	markdown = strings.TrimSpace(markdown)
	if markdown == "" {
		return "## " + heading
	}
	if strings.HasPrefix(markdown, "#") {
		return markdown
	}
	return "## " + heading + "\n\n" + markdown
}

func renderProposalSectionMarkdown(plan *models.DocCreationPlan, template *templateVersionRecord, diagramRefs []diagramReference) string {
	goal := strings.TrimSpace(plan.Goal)
	if goal == "" {
		goal = "修改建议"
	}
	title := titleFromGoal(goal)
	sourceScope := renderSourceScope(plan, template, diagramRefs)
	sectionBody := docCreationRuleStub
	if templateBody := renderTemplateMarkdown(template, title, goal, len(storedStringArray(plan.SourceProjectIDs)), len(diagramRefs)); templateBody != "" {
		sectionBody = templateBody
	}
	return "## " + goal + "\n\n" + sectionBody + renderDiagramBlocksMarkdown(diagramRefs) + sourceScope
}

func extractMarkdownSectionByHeading(markdown, heading string) string {
	lines := splitMarkdownLines(markdown)
	start, end, ok := findMarkdownSectionLines(lines, heading)
	if !ok {
		return ""
	}
	return strings.TrimSpace(strings.Join(lines[start:end], "\n"))
}

func replaceMarkdownSection(markdown, heading, replacement string) (string, bool) {
	lines := splitMarkdownLines(markdown)
	start, end, ok := findMarkdownSectionLines(lines, heading)
	if !ok {
		return "", false
	}
	next := make([]string, 0, len(lines)-(end-start)+len(splitMarkdownLines(replacement)))
	next = append(next, lines[:start]...)
	next = append(next, splitMarkdownLines(strings.TrimSpace(replacement))...)
	next = append(next, lines[end:]...)
	return strings.TrimSpace(strings.Join(next, "\n")), true
}

func findMarkdownSectionLines(lines []string, heading string) (int, int, bool) {
	heading = normalizeMarkdownHeadingText(heading)
	if heading == "" {
		return 0, 0, false
	}
	for i, line := range lines {
		level, title, ok := parseATXHeading(line)
		if !ok || normalizeMarkdownHeadingText(title) != heading {
			continue
		}
		end := len(lines)
		for j := i + 1; j < len(lines); j++ {
			nextLevel, _, nextOK := parseATXHeading(lines[j])
			if nextOK && nextLevel <= level {
				end = j
				break
			}
		}
		return i, end, true
	}
	return 0, 0, false
}

func splitMarkdownLines(markdown string) []string {
	markdown = strings.ReplaceAll(markdown, "\r\n", "\n")
	markdown = strings.ReplaceAll(markdown, "\r", "\n")
	if markdown == "" {
		return []string{}
	}
	return strings.Split(markdown, "\n")
}

func parseATXHeading(line string) (int, string, bool) {
	trimmed := strings.TrimSpace(line)
	if trimmed == "" || trimmed[0] != '#' {
		return 0, "", false
	}
	level := 0
	for level < len(trimmed) && level < 6 && trimmed[level] == '#' {
		level++
	}
	if level == 0 || level >= len(trimmed) || (trimmed[level] != ' ' && trimmed[level] != '\t') {
		return 0, "", false
	}
	title := strings.TrimSpace(trimmed[level:])
	title = strings.TrimSpace(strings.TrimRight(title, "#"))
	return level, title, title != ""
}

func normalizeMarkdownHeadingText(value string) string {
	return strings.Join(strings.Fields(strings.TrimSpace(value)), " ")
}

func defaultSpacePathForDocument(title string) string {
	title = strings.ToLower(strings.TrimSpace(title))
	var b strings.Builder
	lastDash := false
	for _, r := range title {
		switch {
		case r >= 'a' && r <= 'z':
			b.WriteRune(r)
			lastDash = false
		case r >= '0' && r <= '9':
			b.WriteRune(r)
			lastDash = false
		case !lastDash:
			b.WriteRune('-')
			lastDash = true
		}
	}
	slug := strings.Trim(b.String(), "-")
	if slug == "" {
		slug = "workbench-doc"
	}
	return "docs/" + slug + ".md"
}

func renderProposalPreview(plan *models.DocCreationPlan, doc *models.Document, operation string, template *templateVersionRecord, diagramRefs []diagramReference) string {
	goal := strings.TrimSpace(plan.Goal)
	if goal == "" {
		goal = "未命名创作目标"
	}
	title := strings.TrimSpace(doc.Title)
	if title == "" {
		title = titleFromGoal(goal)
	}
	sourceScope := renderSourceScope(plan, template, diagramRefs)

	templateBody := renderTemplateMarkdown(template, title, goal, len(storedStringArray(plan.SourceProjectIDs)), len(diagramRefs))
	switch operation {
	case models.DocumentProposalOpAppendSection:
		base := strings.TrimSpace(doc.Markdown)
		if base == "" {
			base = "# " + title
		}
		return base + "\n\n" + renderProposalSectionMarkdown(plan, template, diagramRefs)
	case models.DocumentProposalOpReplaceSection:
		base := strings.TrimSpace(doc.Markdown)
		if base == "" {
			base = "# " + title
		}
		sectionMarkdown := renderProposalSectionMarkdown(plan, template, diagramRefs)
		if replaced, ok := replaceMarkdownSection(base, goal, sectionMarkdown); ok {
			return replaced
		}
		return base + "\n\n" + sectionMarkdown
	default:
		if templateBody != "" {
			return templateBody + renderDiagramBlocksMarkdown(diagramRefs) + "\n\n" +
				"## 生成上下文\n\n- 创作目标：" + goal + sourceScope
		}
		return "# " + title + "\n\n" +
			"## 创作目标\n\n" + goal + "\n\n" +
			"## 草稿正文\n\n" + docCreationRuleStub + "\n\n" +
			strings.TrimSpace(renderDiagramBlocksMarkdown(diagramRefs)) + "\n\n" +
			"## 证据与过程\n\n- MVP 阶段尚未接入联网搜索或代码检索；本建议只基于用户 prompt 与当前计划生成。" +
			sourceScope
	}
}

func renderTemplateMarkdown(template *templateVersionRecord, title, goal string, sourceProjectCount, diagramTemplateCount int) string {
	if template == nil {
		return ""
	}
	body := strings.TrimSpace(template.BodyMarkdown)
	if body == "" {
		return ""
	}
	replacements := map[string]string{
		"title":                  title,
		"goal":                   goal,
		"source_project_count":   fmt.Sprintf("%d", sourceProjectCount),
		"diagram_template_count": fmt.Sprintf("%d", diagramTemplateCount),
	}
	for key, value := range replacements {
		body = strings.ReplaceAll(body, "{{"+key+"}}", value)
		body = strings.ReplaceAll(body, "{{ "+key+" }}", value)
	}
	if !strings.HasPrefix(body, "#") {
		body = "# " + title + "\n\n" + body
	}
	return body
}

func renderSourceScope(plan *models.DocCreationPlan, template *templateVersionRecord, diagramRefs []diagramReference) string {
	lines := []string{}
	sourceProjectIDs := storedStringArray(plan.SourceProjectIDs)
	if len(sourceProjectIDs) > 0 {
		lines = append(lines, fmt.Sprintf("- 已选择 %d 个项目作为生成来源。", len(sourceProjectIDs)))
	}
	if template != nil {
		templateName := strings.TrimSpace(template.TemplateName)
		if templateName == "" {
			templateName = template.TemplateSlug
		}
		lines = append(lines, fmt.Sprintf("- 文档模板：%s v%d。", templateName, template.VersionNo))
	}
	if len(diagramRefs) > 0 {
		lines = append(lines, fmt.Sprintf("- 已选择 %d 个图表模板作为图表格式参考。", len(diagramRefs)))
	}
	if len(lines) == 0 {
		return ""
	}
	return "\n\n## 来源范围\n\n" + strings.Join(lines, "\n")
}

func ensureDiagramBlocksInMarkdown(markdown string, diagramRefs []diagramReference) string {
	if len(diagramRefs) == 0 {
		return markdown
	}
	if strings.Contains(markdown, "workbench-doc-diagram:") {
		return markdown
	}
	return strings.TrimSpace(markdown) + renderDiagramBlocksMarkdown(diagramRefs)
}

func renderDiagramBlocksMarkdown(diagramRefs []diagramReference) string {
	if len(diagramRefs) == 0 {
		return ""
	}
	sections := make([]string, 0, len(diagramRefs)+1)
	sections = append(sections, "## 图表草案")
	for index, ref := range diagramRefs {
		title := strings.TrimSpace(ref.Name)
		if title == "" {
			title = fmt.Sprintf("图表 %d", index+1)
		}
		engine := markdownDiagramEngine(ref.Engine)
		source := strings.TrimSpace(ref.Source)
		sections = append(sections, fmt.Sprintf("### %s\n\n<!-- workbench-doc-diagram: %s -->\n```%s\n%s\n```\n\n> 来源图表模板：%s", title, ref.ID, engine, source, ref.ID))
	}
	return "\n\n" + strings.Join(sections, "\n\n")
}

func markdownDiagramEngine(engine string) string {
	engine = strings.ToLower(strings.TrimSpace(engine))
	if allowedDiagramEngine(engine) {
		return engine
	}
	return "mermaid"
}

func extractProposalDiagramBlocks(markdown string) []proposalDiagramBlock {
	lines := splitMarkdownLines(markdown)
	blocks := make([]proposalDiagramBlock, 0)
	currentTitle := ""
	pendingDiagramSetID := ""
	for index := 0; index < len(lines); index++ {
		trimmed := strings.TrimSpace(lines[index])
		if heading, ok := markdownHeadingTitle(trimmed); ok {
			currentTitle = heading
			continue
		}
		if strings.HasPrefix(trimmed, "<!-- workbench-doc-diagram:") {
			pendingDiagramSetID = strings.TrimSpace(strings.TrimSuffix(strings.TrimPrefix(trimmed, "<!-- workbench-doc-diagram:"), "-->"))
			continue
		}
		if !strings.HasPrefix(trimmed, "```") {
			continue
		}
		engine := strings.TrimSpace(strings.TrimPrefix(trimmed, "```"))
		if fields := strings.Fields(engine); len(fields) > 0 {
			engine = fields[0]
		}
		engine = strings.ToLower(engine)
		if !allowedDiagramEngine(engine) {
			continue
		}
		start := index + 1
		end := start
		for end < len(lines) && !strings.HasPrefix(strings.TrimSpace(lines[end]), "```") {
			end++
		}
		if end >= len(lines) {
			break
		}
		source := strings.TrimSpace(strings.Join(lines[start:end], "\n"))
		if source != "" {
			blocks = append(blocks, proposalDiagramBlock{
				Index:        len(blocks),
				Title:        currentTitle,
				Engine:       engine,
				Source:       source,
				DiagramSetID: pendingDiagramSetID,
			})
		}
		pendingDiagramSetID = ""
		index = end
	}
	return blocks
}

func markdownHeadingTitle(line string) (string, bool) {
	if !strings.HasPrefix(line, "#") {
		return "", false
	}
	trimmed := strings.TrimLeft(line, "#")
	if len(trimmed) == len(line) || !strings.HasPrefix(trimmed, " ") {
		return "", false
	}
	title := strings.TrimSpace(trimmed)
	return title, title != ""
}

func allowedDiagramEngine(engine string) bool {
	switch strings.ToLower(strings.TrimSpace(engine)) {
	case "mermaid", "plantuml", "graphviz", "d2", "markmap", "excalidraw", "drawio":
		return true
	default:
		return false
	}
}

func proposalSummary(plan *models.DocCreationPlan, operation string) string {
	switch operation {
	case models.DocumentProposalOpAppendSection:
		return "追加章节：" + plan.Goal
	case models.DocumentProposalOpReplaceSection:
		return "替换章节：" + plan.Goal
	default:
		return "生成文档草稿：" + plan.Goal
	}
}

func titleFromGoal(goal string) string {
	goal = strings.TrimSpace(goal)
	if goal == "" {
		return "无标题文档"
	}
	goal = strings.ReplaceAll(goal, "\n", " ")
	return truncateString(goal, 60)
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

func diagramAssetTags(raw []string) []DiagramAssetTagInput {
	values := append([]string{"workbench-doc", "ai-generated"}, raw...)
	seen := make(map[string]struct{}, len(values))
	tags := make([]DiagramAssetTagInput, 0, len(values))
	for _, value := range values {
		tag := strings.TrimSpace(value)
		if tag == "" {
			continue
		}
		if _, ok := seen[tag]; ok {
			continue
		}
		seen[tag] = struct{}{}
		tags = append(tags, DiagramAssetTagInput{Tag: tag, Weight: 1})
	}
	return tags
}

func sourceEvidenceRefs(sourceProjectIDs []string) string {
	return generationEvidenceRefs(sourceProjectIDs, nil, nil)
}

func generationEvidenceRefs(sourceProjectIDs []string, template *templateVersionRecord, diagramSetIDs []string) string {
	sourceProjectIDs = cleanStringArray(sourceProjectIDs)
	diagramSetIDs = cleanStringArray(diagramSetIDs)
	refs := make([]map[string]string, 0, len(sourceProjectIDs)+len(diagramSetIDs)+1)
	for _, projectID := range sourceProjectIDs {
		citationID := nextEvidenceCitationID(len(refs))
		refs = append(refs, map[string]string{
			"id":          projectID,
			"type":        "project",
			"project_id":  projectID,
			"citation_id": citationID,
			"label":       "项目 " + shortEvidenceID(projectID),
			"title":       "项目来源 " + projectID,
			"summary":     "用户在 Workbench Doc 创作计划中选择的项目来源。",
			"reference":   "source_project_ids",
		})
	}
	if template != nil {
		citationID := nextEvidenceCitationID(len(refs))
		refs = append(refs, map[string]string{
			"id":                  template.ID.String(),
			"type":                "document_template",
			"template_id":         template.TemplateID.String(),
			"template_version_id": template.ID.String(),
			"template_slug":       template.TemplateSlug,
			"template_name":       template.TemplateName,
			"citation_id":         citationID,
			"label":               evidenceTemplateLabel(template),
			"title":               evidenceTemplateLabel(template) + " v" + fmt.Sprintf("%d", template.VersionNo),
			"summary":             "生成时锁定使用的文档模板版本。",
			"reference":           "document_template_version_id",
		})
	}
	for _, diagramSetID := range diagramSetIDs {
		citationID := nextEvidenceCitationID(len(refs))
		refs = append(refs, map[string]string{
			"id":             diagramSetID,
			"type":           "diagram_set",
			"diagram_set_id": diagramSetID,
			"citation_id":    citationID,
			"label":          "图表 " + shortEvidenceID(diagramSetID),
			"title":          "图表来源 " + diagramSetID,
			"summary":        "生成时引用的图表模板或图表资产。",
			"reference":      "diagram_set_ids",
		})
	}
	b, err := json.Marshal(refs)
	if err != nil {
		return "[]"
	}
	return string(b)
}

func ensureCitationFootnotesInMarkdown(markdown, rawEvidenceRefs string) string {
	refs := citationEvidenceRefs(rawEvidenceRefs)
	if len(refs) == 0 {
		return markdown
	}
	base := strings.TrimSpace(markdown)
	if base == "" {
		base = "# Workbench Doc"
	}
	allFootnotesPresent := true
	for _, ref := range refs {
		if !strings.Contains(base, "[^"+ref["citation_id"]+"]:") {
			allFootnotesPresent = false
			break
		}
	}
	if allFootnotesPresent {
		return markdown
	}

	inlineRefs := make([]string, 0, len(refs))
	footnotes := make([]string, 0, len(refs))
	for _, ref := range refs {
		citationID := ref["citation_id"]
		label := strings.TrimSpace(ref["label"])
		if label == "" {
			label = ref["type"]
		}
		inlineRefs = append(inlineRefs, fmt.Sprintf("%s [^%s]", label, citationID))
		footnotes = append(footnotes, fmt.Sprintf("[^%s]: %s", citationID, evidenceFootnoteText(ref)))
	}

	return base + "\n\n## 引用与证据\n\n" +
		"本文生成时使用以下系统证据：" + strings.Join(inlineRefs, "；") + "。\n\n" +
		strings.Join(footnotes, "\n")
}

func citationEvidenceRefs(raw string) []map[string]string {
	var refs []map[string]string
	if err := json.Unmarshal([]byte(raw), &refs); err != nil {
		return nil
	}
	out := make([]map[string]string, 0, len(refs))
	for index, ref := range refs {
		if strings.TrimSpace(ref["type"]) == "" {
			continue
		}
		if strings.TrimSpace(ref["citation_id"]) == "" {
			ref["citation_id"] = nextEvidenceCitationID(index)
		}
		if strings.TrimSpace(ref["id"]) == "" {
			ref["id"] = evidenceFallbackID(ref, index)
		}
		if strings.TrimSpace(ref["label"]) == "" {
			ref["label"] = evidenceFallbackLabel(ref)
		}
		if strings.TrimSpace(ref["title"]) == "" {
			ref["title"] = ref["label"]
		}
		out = append(out, ref)
	}
	return out
}

func evidenceFootnoteText(ref map[string]string) string {
	title := strings.TrimSpace(ref["title"])
	if title == "" {
		title = evidenceFallbackLabel(ref)
	}
	summary := strings.TrimSpace(ref["summary"])
	reference := strings.TrimSpace(ref["reference"])
	parts := []string{title}
	if summary != "" {
		parts = append(parts, summary)
	}
	if reference != "" {
		parts = append(parts, "来源字段："+reference)
	}
	return strings.Join(parts, "；")
}

func nextEvidenceCitationID(index int) string {
	return fmt.Sprintf("wd-%d", index+1)
}

func evidenceFallbackID(ref map[string]string, index int) string {
	for _, key := range []string{"project_id", "template_version_id", "template_id", "diagram_set_id"} {
		if value := strings.TrimSpace(ref[key]); value != "" {
			return value
		}
	}
	return fmt.Sprintf("ref-%d", index+1)
}

func evidenceFallbackLabel(ref map[string]string) string {
	switch ref["type"] {
	case "project":
		return "项目 " + shortEvidenceID(ref["project_id"])
	case "document_template":
		if name := strings.TrimSpace(ref["template_name"]); name != "" {
			return name
		}
		if slug := strings.TrimSpace(ref["template_slug"]); slug != "" {
			return slug
		}
		return "文档模板 " + shortEvidenceID(ref["template_version_id"])
	case "diagram_set":
		return "图表 " + shortEvidenceID(ref["diagram_set_id"])
	default:
		return ref["type"] + " " + shortEvidenceID(evidenceFallbackID(ref, 0))
	}
}

func evidenceTemplateLabel(template *templateVersionRecord) string {
	if template == nil {
		return "文档模板"
	}
	if name := strings.TrimSpace(template.TemplateName); name != "" {
		return name
	}
	if slug := strings.TrimSpace(template.TemplateSlug); slug != "" {
		return slug
	}
	return "文档模板 " + shortEvidenceID(template.ID.String())
}

func proposalNamespaceChain(diagramSetIDs []string) []string {
	chain := []string{"doc"}
	if len(cleanStringArray(diagramSetIDs)) > 0 {
		chain = append(chain, "draw")
	}
	return chain
}

func shortEvidenceID(value string) string {
	value = strings.TrimSpace(value)
	if len(value) <= 8 {
		return value
	}
	return value[:8]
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
