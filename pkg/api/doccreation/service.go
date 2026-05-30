package doccreation

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

const (
	// CreationDraftsCollectionSlug is the per-user system collection that keeps
	// Workbench Doc drafts separate from the published document/template pools.
	CreationDraftsCollectionSlug = "creation-drafts"
)

var (
	ErrDocumentNotFound   = errors.New("doc creation document not found")
	ErrPlanNotFound       = errors.New("doc creation plan not found")
	ErrProposalNotFound   = errors.New("doc creation proposal not found")
	ErrRevisionNotFound   = errors.New("doc creation revision not found")
	ErrTemplateNotFound   = errors.New("document template version not found")
	ErrProjectNotFound    = errors.New("source project not found")
	ErrDiagramSetNotFound = errors.New("diagram set not found")
	ErrInvalidRequest     = errors.New("invalid doc creation request")
	ErrProposalConflict   = errors.New("document proposal base revision conflict")
	ErrProposalFinalized  = errors.New("document proposal already finalized")
)

// Service implements the Workbench Doc creation aggregate API.
type Service struct {
	db *gorm.DB
}

// NewService creates a Doc Creation service.
func NewService(db *gorm.DB) *Service {
	return &Service{db: db}
}

// EnsureCreationDraftsCollection returns the user's reserved draft collection.
func (s *Service) EnsureCreationDraftsCollection(userID uuid.UUID) (*models.DocumentCollection, error) {
	return s.ensureCreationDraftsCollection(s.db, userID)
}

func (s *Service) ensureCreationDraftsCollection(db *gorm.DB, userID uuid.UUID) (*models.DocumentCollection, error) {
	var existing models.DocumentCollection
	err := db.Where("owner_id = ? AND slug = ?", userID, CreationDraftsCollectionSlug).First(&existing).Error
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
		Visibility:  "private",
	}
	if err := db.Create(&collection).Error; err != nil {
		var retry models.DocumentCollection
		if ferr := db.Where("owner_id = ? AND slug = ?", userID, CreationDraftsCollectionSlug).First(&retry).Error; ferr == nil {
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
	return &doc, &revision, nil
}

// ListDocuments lists documents in the user's creation draft collection.
func (s *Service) ListDocuments(userID uuid.UUID) ([]models.Document, int64, error) {
	collection, err := s.EnsureCreationDraftsCollection(userID)
	if err != nil {
		return nil, 0, err
	}

	var docs []models.Document
	if err := s.db.Where("collection_id = ? AND is_archived = false", collection.ID).
		Order("is_pinned DESC, updated_at DESC, created_at DESC").
		Find(&docs).Error; err != nil {
		return nil, 0, err
	}
	return docs, int64(len(docs)), nil
}

// GetDocument returns an owned document and its current revision when present.
func (s *Service) GetDocument(userID, documentID uuid.UUID) (*models.Document, *models.DocumentRevision, error) {
	doc, err := s.findOwnedDocument(userID, documentID)
	if err != nil {
		return nil, nil, err
	}
	revision, err := s.findCurrentRevision(doc)
	if err != nil {
		return nil, nil, err
	}
	return doc, revision, nil
}

// UpdateDocument applies a manual edit and creates a revision when the body changed.
func (s *Service) UpdateDocument(userID, documentID uuid.UUID, req UpdateDocumentRequest) (*models.Document, *models.DocumentRevision, error) {
	var doc *models.Document
	var revision *models.DocumentRevision

	err := s.db.Transaction(func(tx *gorm.DB) error {
		found, err := s.findOwnedDocumentWithDB(tx, userID, documentID)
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
			SourceProjectIDs:           revision.SourceProjectIDs,
			DiagramUsages:              revision.DiagramUsages,
			ChangeKind:                 models.DocumentRevisionChangeRestore,
			ApplyMode:                  models.DocumentApplyModeConfirm,
			Summary:                    "恢复到历史版本",
			CreatedBy:                  userID,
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
			CollectionID:           collection.ID,
			Title:                  truncateString(cleanTitle, 512),
			Tags:                   sourceDoc.Tags,
			Content:                sourceRevision.ContentSnapshot,
			Markdown:               sourceRevision.MarkdownSnapshot,
			Attachments:            "{}",
			ForkedFromDocumentID:   &sourceDoc.ID,
			ForkedFromRevisionID:   &sourceRevision.ID,
			WordCount:              computeWordCount(sourceRevision.MarkdownSnapshot),
			CreatedBy:              userID,
		}
		if err := tx.Create(&doc).Error; err != nil {
			return err
		}

		revision = &models.DocumentRevision{
			DocumentID:               doc.ID,
			MarkdownSnapshot:         sourceRevision.MarkdownSnapshot,
			ContentSnapshot:          sourceRevision.ContentSnapshot,
			PatchJSON:                "{}",
			ProposalID:               nil,
			DocumentTemplateVersionID: sourceRevision.DocumentTemplateVersionID,
			SourceProjectIDs:         sourceRevision.SourceProjectIDs,
			DiagramUsages:            sourceRevision.DiagramUsages,
			ChangeKind:               models.DocumentRevisionChangeInitial,
			ApplyMode:                models.DocumentApplyModeConfirm,
			Summary:                  "从历史版本创建草稿",
			CreatedBy:                userID,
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

// CreatePlan stores an editable generation plan. It does not run the agent yet.
func (s *Service) CreatePlan(userID uuid.UUID, req CreatePlanRequest) (*models.DocCreationPlan, error) {
	goal := strings.TrimSpace(req.Goal)
	if goal == "" {
		return nil, ErrInvalidRequest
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
	return plan, nil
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

// GeneratePlan creates a deterministic MVP proposal from a confirmed plan.
func (s *Service) GeneratePlan(userID, planID uuid.UUID) (*models.DocCreationPlan, *models.Document, *models.DocumentRevision, *models.DocumentChangeProposal, error) {
	var plan *models.DocCreationPlan
	var doc *models.Document
	var currentRevision *models.DocumentRevision
	var proposal models.DocumentChangeProposal
	var appliedRevision *models.DocumentRevision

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

		diagramSetIDs, err := s.validateDiagramSetIDsWithDB(tx, userID, diagramSetIDsFromPlanJSON(plan.PlanJSON))
		if err != nil {
			return err
		}
		diagramUsages := diagramUsagesForDiagramSetIDs(diagramSetIDs)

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
		preview := renderProposalPreview(plan, doc, operation, template, diagramSetIDs)
		patch := map[string]any{
			"operation_type":     operation,
			"goal":               plan.Goal,
			"plan_id":            plan.ID.String(),
			"source_project_ids": sourceProjectIDs,
			"diagram_set_ids":    diagramSetIDs,
			"diagram_usages":     diagramUsages,
			"generated_by":       "doc_creation_mvp",
			"generated_at":       time.Now().UTC().Format(time.RFC3339),
		}
		if template != nil {
			patch["document_template_version_id"] = template.ID.String()
			patch["document_template_id"] = template.TemplateID.String()
			patch["document_template_slug"] = template.TemplateSlug
			patch["document_template_name"] = template.TemplateName
			patch["document_template_version_no"] = template.VersionNo
		}
		patchJSON := mustMarshalMap(patch)

		var baseRevisionID *uuid.UUID
		if currentRevision != nil {
			baseRevisionID = &currentRevision.ID
		}
		proposal = models.DocumentChangeProposal{
			DocumentID:      doc.ID,
			BaseRevisionID:  baseRevisionID,
			PlanID:          &plan.ID,
			Status:          models.DocumentProposalStatusPending,
			OperationType:   operation,
			PatchJSON:       patchJSON,
			PreviewMarkdown: preview,
			Summary:         proposalSummary(plan, operation),
			EvidenceRefs:    generationEvidenceRefs(sourceProjectIDs, template, diagramSetIDs),
			CreatedBy:       userID,
		}
		if err := tx.Create(&proposal).Error; err != nil {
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
		return proposal, nil, doc, err
	}
	return proposal, revision, doc, nil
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

	nextMarkdown := foundProposal.PreviewMarkdown
	if strings.TrimSpace(nextMarkdown) == "" {
		return nil, nil, nil, ErrInvalidRequest
	}
	nextContent := doc.Content
	revision := models.DocumentRevision{
		DocumentID:               doc.ID,
		ParentRevisionID:         doc.CurrentRevisionID,
		MarkdownSnapshot:         nextMarkdown,
		ContentSnapshot:          nextContent,
		PatchJSON:                foundProposal.PatchJSON,
		ProposalID:               &foundProposal.ID,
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
func (s *Service) ListTemplates(userID uuid.UUID) ([]templateVersionRecord, int64, error) {
	var records []templateVersionRecord
	err := s.db.Table("document_template_versions v").
		Select(`v.id, v.template_id, t.slug AS template_slug, t.name AS template_name,
			v.version_no, v.body_markdown, v.variables_schema, v.diagram_slots,
			v.sample_context, v.status, v.created_at, v.updated_at`).
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.status = ? AND t.status = ?", models.DocumentTemplateStatusActive, models.DocumentTemplateStatusActive).
		Where("t.visibility = ? OR t.owner_id = ?", models.DocumentTemplateVisibilitySystem, userID).
		Order("t.category ASC, t.name ASC, v.version_no DESC").
		Scan(&records).Error
	if err != nil {
		return nil, 0, err
	}
	return records, int64(len(records)), nil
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

func (s *Service) findOwnedDocument(userID, documentID uuid.UUID) (*models.Document, error) {
	return s.findOwnedDocumentWithDB(s.db, userID, documentID)
}

func (s *Service) findOwnedDocumentWithDB(db *gorm.DB, userID, documentID uuid.UUID) (*models.Document, error) {
	var doc models.Document
	err := db.Joins("JOIN document_collections dc ON dc.id = documents.collection_id").
		Where("documents.id = ? AND dc.owner_id = ?", documentID, userID).
		First(&doc).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrDocumentNotFound
		}
		return nil, err
	}
	return &doc, nil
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

func (s *Service) findOwnedProposal(userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	return s.findOwnedProposalWithDB(s.db, userID, proposalID)
}

func (s *Service) findOwnedProposalWithDB(db *gorm.DB, userID, proposalID uuid.UUID) (*models.DocumentChangeProposal, error) {
	var proposal models.DocumentChangeProposal
	err := db.Joins("JOIN documents d ON d.id = document_change_proposals.document_id").
		Joins("JOIN document_collections dc ON dc.id = d.collection_id").
		Where("document_change_proposals.id = ? AND dc.owner_id = ?", proposalID, userID).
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
			Where("id = ? AND (owner_id = ? OR visibility = ?)", projectID, userID, models.VisibilityPublic).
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
			v.version_no, v.body_markdown, v.variables_schema, v.diagram_slots,
			v.sample_context, v.status, v.created_at, v.updated_at`).
		Joins("JOIN document_templates t ON t.id = v.template_id").
		Where("v.id = ? AND v.status = ? AND t.status = ?", templateVersionID, models.DocumentTemplateStatusActive, models.DocumentTemplateStatusActive).
		Where("t.visibility = ? OR t.owner_id = ?", models.DocumentTemplateVisibilitySystem, userID).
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
			Where("id = ? AND (source_kind = ? OR owner_id = ?)", diagramSetID, models.DiagramSourceBuiltin, userID).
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
	validated, err := s.validateDiagramSetIDsWithDB(db, userID, diagramSetIDs)
	if err != nil {
		return "", err
	}
	return mustMarshalValue(diagramUsagesForDiagramSetIDs(validated), "[]"), nil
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
	default:
		return models.DocumentProposalOpReplaceDocument
	}
}

func renderProposalPreview(plan *models.DocCreationPlan, doc *models.Document, operation string, template *templateVersionRecord, diagramSetIDs []string) string {
	goal := strings.TrimSpace(plan.Goal)
	if goal == "" {
		goal = "未命名创作目标"
	}
	title := strings.TrimSpace(doc.Title)
	if title == "" {
		title = titleFromGoal(goal)
	}
	sourceScope := renderSourceScope(plan, template, diagramSetIDs)

	stub := "这是 Doc Creation MVP 生成的可审查草稿占位。后续 agent 接入后，这里会替换为带来源证据、推理过程与结构化 patch 的正式内容。"
	templateBody := renderTemplateMarkdown(template, title, goal, len(storedStringArray(plan.SourceProjectIDs)), len(diagramSetIDs))
	switch operation {
	case models.DocumentProposalOpAppendSection:
		base := strings.TrimSpace(doc.Markdown)
		if base == "" {
			base = "# " + title
		}
		sectionBody := stub
		if templateBody != "" {
			sectionBody = templateBody
		}
		return base + "\n\n## " + goal + "\n\n" + sectionBody + sourceScope
	case models.DocumentProposalOpReplaceSection:
		base := strings.TrimSpace(doc.Markdown)
		if base == "" {
			base = "# " + title
		}
		sectionBody := stub
		if templateBody != "" {
			sectionBody = templateBody
		}
		return base + "\n\n## 替换建议：" + goal + "\n\n" + sectionBody + sourceScope
	default:
		if templateBody != "" {
			return templateBody + "\n\n" +
				"## 生成上下文\n\n- 创作目标：" + goal + sourceScope
		}
		return "# " + title + "\n\n" +
			"## 创作目标\n\n" + goal + "\n\n" +
			"## 草稿正文\n\n" + stub + "\n\n" +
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

func renderSourceScope(plan *models.DocCreationPlan, template *templateVersionRecord, diagramSetIDs []string) string {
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
	if len(diagramSetIDs) > 0 {
		lines = append(lines, fmt.Sprintf("- 已选择 %d 个图表模板作为图表格式参考。", len(diagramSetIDs)))
	}
	if len(lines) == 0 {
		return ""
	}
	return "\n\n## 来源范围\n\n" + strings.Join(lines, "\n")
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

func diagramUsagesForDiagramSetIDs(diagramSetIDs []string) []map[string]string {
	diagramSetIDs = cleanStringArray(diagramSetIDs)
	if len(diagramSetIDs) == 0 {
		return []map[string]string{}
	}
	usages := make([]map[string]string, 0, len(diagramSetIDs))
	for _, diagramSetID := range diagramSetIDs {
		usages = append(usages, map[string]string{
			"diagram_set_id": diagramSetID,
			"role":           "template_reference",
		})
	}
	return usages
}

func sourceEvidenceRefs(sourceProjectIDs []string) string {
	return generationEvidenceRefs(sourceProjectIDs, nil, nil)
}

func generationEvidenceRefs(sourceProjectIDs []string, template *templateVersionRecord, diagramSetIDs []string) string {
	sourceProjectIDs = cleanStringArray(sourceProjectIDs)
	diagramSetIDs = cleanStringArray(diagramSetIDs)
	refs := make([]map[string]string, 0, len(sourceProjectIDs)+len(diagramSetIDs)+1)
	for _, projectID := range sourceProjectIDs {
		refs = append(refs, map[string]string{
			"type":       "project",
			"project_id": projectID,
		})
	}
	if template != nil {
		refs = append(refs, map[string]string{
			"type":                "document_template",
			"template_id":         template.TemplateID.String(),
			"template_version_id": template.ID.String(),
			"template_slug":       template.TemplateSlug,
			"template_name":       template.TemplateName,
		})
	}
	for _, diagramSetID := range diagramSetIDs {
		refs = append(refs, map[string]string{
			"type":           "diagram_set",
			"diagram_set_id": diagramSetID,
		})
	}
	b, err := json.Marshal(refs)
	if err != nil {
		return "[]"
	}
	return string(b)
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
