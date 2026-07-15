package doccreation

import (
	"testing"

	"github.com/google/uuid"
)

func TestResolvedReferencesFromProposalPatch(t *testing.T) {
	paradigmID := uuid.New()
	references := resolvedReferencesFromProposalPatch(`{"resolved_references":[{"paradigm_id":"` + paradigmID.String() + `","title":"章法","origin":"user","latest_version_no":3}]}`)
	if len(references) != 1 || references[0].ParadigmID != paradigmID || references[0].LatestVersionNo != 3 {
		t.Fatalf("resolved references = %+v", references)
	}
	if empty := resolvedReferencesFromProposalPatch(`{}`); empty == nil || len(empty) != 0 {
		t.Fatalf("empty resolved references = %#v, want non-nil empty slice", empty)
	}
}
