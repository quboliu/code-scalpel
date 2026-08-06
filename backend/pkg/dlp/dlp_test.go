package dlp

import (
	"context"
	"strings"
	"testing"
)

func TestRedactRemovesSecretsWithoutStoringRawValues(t *testing.T) {
	input := "# Launch\n\n" +
		"api_key = sk-live-super-secret\n" +
		"Owner: jane.customer@example.com\n" +
		"客户名：Acme Private Bank\n" +
		"Session: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123\n"

	result, err := NewService().Redact(context.Background(), ScanRequest{Text: input})
	if err != nil {
		t.Fatalf("Redact: %v", err)
	}

	for _, raw := range []string{"sk-live-super-secret", "jane.customer@example.com", "Acme Private Bank", "eyJhbGciOiJIUzI1NiJ9"} {
		if strings.Contains(result.RedactedText, raw) {
			t.Fatalf("redacted text still contains raw sensitive value %q:\n%s", raw, result.RedactedText)
		}
		for _, finding := range result.Scan.Findings {
			if strings.Contains(finding.RedactedPreview, raw) || strings.Contains(finding.Replacement, raw) || strings.Contains(finding.EvidenceHash, raw) {
				t.Fatalf("finding leaks raw sensitive value %q: %+v", raw, finding)
			}
		}
	}
	if len(result.Scan.Findings) < 4 {
		t.Fatalf("findings len = %d, want at least 4", len(result.Scan.Findings))
	}
}

func TestSemanticReviewerReceivesOnlyRedactedText(t *testing.T) {
	reviewer := &captureReviewer{}
	input := "password: topsecret123\n客户名：Acme Private Bank"

	_, err := NewService(WithSemanticReviewer(reviewer)).Scan(context.Background(), ScanRequest{Text: input})
	if err != nil {
		t.Fatalf("Scan: %v", err)
	}
	if strings.Contains(reviewer.redactedText, "topsecret123") || strings.Contains(reviewer.redactedText, "Acme Private Bank") {
		t.Fatalf("reviewer received raw sensitive text: %q", reviewer.redactedText)
	}
}

type captureReviewer struct {
	redactedText string
}

func (c *captureReviewer) Review(_ context.Context, req SemanticReviewRequest) (*SemanticReviewResult, error) {
	c.redactedText = req.RedactedText
	return &SemanticReviewResult{}, nil
}
