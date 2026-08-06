package doccreation

import (
	"context"
	"strings"
	"testing"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestScanDraftDLPReturnsRedactedPreviewWithoutMutatingDraft(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	markdown := "# Draft\n\napi_key = sk-live-secret\n客户名：Acme Private Bank\n"
	fixture := seedDocCreationProposalFixture(t, db, markdown, "{}", "# Preview")

	run, findings, redacted, err := svc.ScanDraftDLP(context.Background(), fixture.UserID, fixture.DocumentID, DLPScanDraftRequest{})
	if err != nil {
		t.Fatalf("ScanDraftDLP: %v", err)
	}
	if run.Scope != models.DLPScanScopeDraft || run.Mode != models.DLPScanModeScan {
		t.Fatalf("run scope/mode = %s/%s", run.Scope, run.Mode)
	}
	if !strings.Contains(run.MetadataJSON, "semantic_reviewer_status") {
		t.Fatalf("run metadata missing semantic reviewer status: %s", run.MetadataJSON)
	}
	if len(findings) < 2 {
		t.Fatalf("findings len = %d, want at least 2", len(findings))
	}
	for _, raw := range []string{"sk-live-secret", "Acme Private Bank"} {
		if strings.Contains(redacted, raw) {
			t.Fatalf("redacted markdown still contains %q:\n%s", raw, redacted)
		}
		for _, finding := range findings {
			if strings.Contains(finding.RedactedPreview, raw) || strings.Contains(finding.Replacement, raw) {
				t.Fatalf("finding leaks %q: %+v", raw, finding)
			}
		}
	}
	var doc models.Document
	if err := db.First(&doc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load document: %v", err)
	}
	if doc.Markdown != markdown {
		t.Fatalf("scan mutated markdown:\n%s", doc.Markdown)
	}
}

func TestRedactDraftDLPApplyCreatesRevision(t *testing.T) {
	db := newDocCreationTestDB(t)
	svc := NewService(NewGormRepository(db))
	markdown := "# Draft\n\npassword: topsecret123\n"
	fixture := seedDocCreationProposalFixture(t, db, markdown, "{}", "# Preview")

	run, findings, redacted, revision, err := svc.RedactDraftDLP(context.Background(), fixture.UserID, fixture.DocumentID, DLPRedactDraftRequest{Apply: true})
	if err != nil {
		t.Fatalf("RedactDraftDLP: %v", err)
	}
	if run.Mode != models.DLPScanModeRedact || len(findings) == 0 {
		t.Fatalf("unexpected DLP result: run=%+v findings=%+v", run, findings)
	}
	if revision == nil {
		t.Fatalf("expected applied revision")
	}
	if revision.ParentRevisionID == nil || *revision.ParentRevisionID != fixture.BaseRevisionID {
		t.Fatalf("revision parent = %v, want %s", revision.ParentRevisionID, fixture.BaseRevisionID)
	}
	if strings.Contains(redacted, "topsecret123") || strings.Contains(revision.MarkdownSnapshot, "topsecret123") {
		t.Fatalf("redaction did not remove secret: %q", revision.MarkdownSnapshot)
	}
	var doc models.Document
	if err := db.First(&doc, "id = ?", fixture.DocumentID).Error; err != nil {
		t.Fatalf("load document: %v", err)
	}
	if doc.CurrentRevisionID == nil || *doc.CurrentRevisionID != revision.ID {
		t.Fatalf("current_revision_id = %v, want %s", doc.CurrentRevisionID, revision.ID)
	}
}
