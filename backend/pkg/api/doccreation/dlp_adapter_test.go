package doccreation

import (
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/dlp"
)

func TestToDocumentDLPRedactionResultPreservesFields(t *testing.T) {
	result := dlp.RedactionResult{
		Scan: dlp.ScanResult{
			InputHash: "input-hash",
			Policy: dlp.Policy{
				EnableSemanticContext: true,
				IncludeEmails:         true,
				IncludeUUIDs:          false,
			},
			Findings: []dlp.Finding{{
				Type:            dlp.FindingAPIKey,
				Detector:        "credential_assignment",
				Severity:        dlp.SeverityHigh,
				Label:           "API_KEY",
				StartOffset:     3,
				EndOffset:       12,
				LineNumber:      2,
				Replacement:     "{{redacted:api_key}}",
				RedactedPreview: "api_key = {{redacted:api_key}}",
				EvidenceHash:    "evidence-hash",
				Metadata:        map[string]any{"source": "test"},
			}},
		},
		RedactedText: "redacted body",
		RedactedHash: "redacted-hash",
	}

	got := toDocumentDLPRedactionResult(result)
	if got.InputHash != "input-hash" || got.RedactedHash != "redacted-hash" || got.RedactedText != "redacted body" {
		t.Fatalf("redaction fields = %+v", got)
	}
	if !strings.Contains(got.PolicyJSON, `"include_emails":true`) || !strings.Contains(got.PolicyJSON, `"include_uuids":false`) {
		t.Fatalf("policy json = %s", got.PolicyJSON)
	}
	if len(got.Findings) != 1 {
		t.Fatalf("findings len = %d, want 1", len(got.Findings))
	}
	finding := got.Findings[0]
	if finding.Type != dlp.FindingAPIKey || finding.Severity != dlp.SeverityHigh || finding.Label != "API_KEY" {
		t.Fatalf("finding identity fields = %+v", finding)
	}
	if finding.StartOffset != 3 || finding.EndOffset != 12 || finding.LineNumber != 2 {
		t.Fatalf("finding location fields = %+v", finding)
	}
	if finding.Replacement != "{{redacted:api_key}}" || finding.RedactedPreview != "api_key = {{redacted:api_key}}" || finding.EvidenceHash != "evidence-hash" {
		t.Fatalf("finding redaction fields = %+v", finding)
	}
	if finding.Metadata["source"] != "test" {
		t.Fatalf("finding metadata = %+v", finding.Metadata)
	}
}

func TestDLPSeverityCountsUsesDocumentFindings(t *testing.T) {
	high, medium, low := dlpSeverityCounts([]DocumentDLPFinding{
		{Severity: DocumentDLPSeverityHigh},
		{Severity: DocumentDLPSeverityMedium},
		{Severity: DocumentDLPSeverityMedium},
		{Severity: DocumentDLPSeverityLow},
		{Severity: "unknown"},
	})
	if high != 1 || medium != 2 || low != 1 {
		t.Fatalf("severity counts = %d/%d/%d, want 1/2/1", high, medium, low)
	}
}
