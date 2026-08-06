package doccreation

import (
	"encoding/json"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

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
