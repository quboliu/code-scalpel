package doccreation

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

type DocumentDLPScanner interface {
	Redact(ctx context.Context, req DocumentDLPScanRequest) (*DocumentDLPRedactionResult, error)
	ReviewerStatus() string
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
			ParentRevisionID: currentRevisionIDSnapshot(doc),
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
