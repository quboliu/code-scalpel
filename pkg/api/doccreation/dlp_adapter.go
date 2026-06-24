package doccreation

import (
	"context"

	"github.com/quboliu/code-scalpel/backend/pkg/dlp"
)

type dlpServiceScanner struct {
	inner *dlp.Service
}

func NewDocumentDLPScanner(inner *dlp.Service) DocumentDLPScanner {
	if inner == nil {
		return nil
	}
	return dlpServiceScanner{inner: inner}
}

func newDefaultDocumentDLPScanner() DocumentDLPScanner {
	return NewDocumentDLPScanner(dlp.NewService())
}

func (s dlpServiceScanner) Redact(ctx context.Context, req DocumentDLPScanRequest) (*DocumentDLPRedactionResult, error) {
	result, err := s.inner.Redact(ctx, dlp.ScanRequest{
		Text:  req.Text,
		Scope: req.Scope,
		Mode:  req.Mode,
	})
	if err != nil {
		return nil, err
	}
	return toDocumentDLPRedactionResult(result), nil
}

func (s dlpServiceScanner) ReviewerStatus() string {
	return s.inner.ReviewerStatus()
}

func toDocumentDLPRedactionResult(result dlp.RedactionResult) *DocumentDLPRedactionResult {
	findings := make([]DocumentDLPFinding, 0, len(result.Scan.Findings))
	for i := range result.Scan.Findings {
		findings = append(findings, toDocumentDLPFinding(result.Scan.Findings[i]))
	}
	return &DocumentDLPRedactionResult{
		InputHash:    result.Scan.InputHash,
		RedactedHash: result.RedactedHash,
		RedactedText: result.RedactedText,
		PolicyJSON:   marshalTraceJSON(result.Scan.Policy),
		Findings:     findings,
	}
}

func toDocumentDLPFinding(finding dlp.Finding) DocumentDLPFinding {
	return DocumentDLPFinding{
		Type:            finding.Type,
		Detector:        finding.Detector,
		Severity:        finding.Severity,
		Label:           finding.Label,
		StartOffset:     finding.StartOffset,
		EndOffset:       finding.EndOffset,
		LineNumber:      finding.LineNumber,
		Replacement:     finding.Replacement,
		RedactedPreview: finding.RedactedPreview,
		EvidenceHash:    finding.EvidenceHash,
		Metadata:        finding.Metadata,
	}
}
